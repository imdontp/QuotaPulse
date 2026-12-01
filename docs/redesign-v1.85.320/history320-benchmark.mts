import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';
import { performance } from 'node:perf_hooks';

const bundleRoot = process.env.QUOTAPULSE_BENCH_BUNDLE;
assert.ok(bundleRoot);
const bundle = resolve(bundleRoot);
const webRoot = resolve(bundle, 'packages/web/dist');
const artifact = (file: string) => resolve(bundle, file);
const sha = (file: string) => createHash('sha256').update(readFileSync(file)).digest('hex');
const importBundle = (file: string) => import(pathToFileURL(artifact(file)).href);
const daemonPath = 'packages/daemon/dist/api/server.js';
const { buildServer } = await importBundle(daemonPath);
const { openDb } = await importBundle('packages/daemon/dist/db/index.js');
const { Scheduler } = await importBundle('packages/daemon/dist/ingest/scheduler.js');
const token = 'synthetic-history-performance';
const packaged = existsSync(artifact('review-manifest.json'));
const report = { checkpoint: packaged ? JSON.parse(readFileSync(artifact('review-manifest.json'), 'utf8')).checkpoint : 'local-production-candidate',
  indexSha256: sha(resolve(webRoot, 'index.html')), daemonSha256: sha(artifact(daemonPath)), node: process.version,
  browser: '', scope: 'Windows, compiled web and daemon, synthetic in-memory SQLite, two dataset sizes, 5 HTTP and 3 Chromium samples per size', results: [] as unknown[] };
const out = resolve('tmp/history320', packaged ? 'baseline' : 'candidate');
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', headless: true });
report.browser = browser.version();
try {
  for (const count of [20_000, 200_000]) {
    const db = openDb(':memory:');
    const from = Date.now() - 90 * 86_400_000;
    const step = Math.floor(89 * 86_400_000 / count);
    const totalTokens = count * 1000;
    const app = buildServer(db, new Scheduler(db, []), { token, port: 0, webRoot });
    try {
      db.exec("INSERT INTO source(id,harness,profile,root_path,display_name,detected_at,enabled) VALUES(1,'codex','synthetic','/synthetic/nonexistent','Benchmark fixture',0,0)");
      const session = db.prepare('INSERT INTO session(id,source_id,native_session_id,project,last_seen_at) VALUES(?,1,?,?,?)');
      const insert = db.prepare("INSERT INTO usage_event(source_id,session_id,dedup_key,ts,model,provider,input_tokens,output_tokens,total_tokens,call_count,effort) VALUES(1,?,?,?,?,?,700,300,1000,1,?)");
      db.transaction(() => {
        for (let id=1; id<=500; id++) session.run(id, 'synthetic-'+id, 'Project '+id%20, from+step*count);
        for (let i=0; i<count; i++) insert.run(i%500+1, 'fixture-'+i, from+step*i, 'model-'+i%7, i%2?'openai':'anthropic', i%3===0?'high':'medium');
      })();
      assert.equal(db.prepare('SELECT COUNT(*) n FROM usage_event').get().n,count);
      await app.listen({host:'127.0.0.1',port:0});
      const address = app.server.address();
      assert.ok(address && typeof address !== 'string');
      const origin = 'http://127.0.0.1:'+address.port;
      const urls = ['/api/usage?range=all&bucket=auto','/api/usage-events?from=0&to='+Date.now()+'&limit=50&offset=0','/api/history-summary?from=0&to='+Date.now()+'&timeline=observed'];
      if (!packaged) urls.push('/api/usage?range=all&bucket=auto&range_only=1');
      const http = [];
      for (let run=0; run<=5; run++) for (const route of urls) {
        const start=performance.now();
        const response=await fetch(origin+route,{headers:{'x-quotapulse-token':token}});
        const text=await response.text(),elapsed=performance.now()-start;
        assert.equal(response.status,200);
        const body=JSON.parse(text);
        if(route.startsWith('/api/usage-events')){assert.equal(body.total,count);assert.equal(body.rows.length,50);}
        if(route.startsWith('/api/history-summary')) {
          assert.equal(body.timeline.reduce((sum:number,b:{tokens:number})=>sum+b.tokens,0),totalTokens);
          assert.equal(body.effort.reduce((sum:number,b:{records:number})=>sum+b.records,0),count);
        }
        const rangeOnly=route.includes('range_only=1');
        if(rangeOnly)assert.deepEqual(Object.keys(body),['range']);
        if(run>0)http.push({run,endpoint:route.split('?')[0],rangeOnly,ms:elapsed,bytes:Buffer.byteLength(text)});
      }
      const viewport={width:1672,height:941};
      const cold=[];
      for(let run=1;run<=3;run++){
        const context=await browser.newContext({viewport,reducedMotion:'reduce'});
        try{
          const page=await context.newPage();
          const appErrors:string[]=[];
          page.on('pageerror',error=>appErrors.push(error.message));
          await page.addInitScript(({auth})=>{
            Object.assign(window,{__QUOTAPULSE_TOKEN__:auth});
            localStorage.setItem('quotapulse-theme','dark');
            localStorage.setItem('quotapulse-prefs',JSON.stringify({lang:'en',currency:'USD',rate:1}));
          },{auth:token});
          await page.route('**/*', route=>new URL(route.request().url()).origin===origin ? route.continue() : route.abort());
          const start=performance.now(), recorded=[];
          page.on('requestfinished', req=>{
            const path=new URL(req.url()).pathname;
            if(['/api/usage','/api/usage-events','/api/history-summary'].includes(path))recorded.push({path,rangeOnly:new URL(req.url()).searchParams.get('range_only')==='1',endMs:performance.now()-start});
          });
          await page.goto(origin+'/#history?range=all',{waitUntil:'domcontentloaded'});
          await page.locator('[data-history-detail-rail] .qp-history-detail-identities').waitFor();
          const readyMs=performance.now()-start;
          const rows=await page.locator('.qp-history-table tbody tr[data-history-record]').count();
          assert.equal(rows,50);
          assert.deepEqual(appErrors,[]);
          assert.ok(recorded.some(req=>req.path==='/api/history-summary'));
          assert.equal(recorded.find(req=>req.path==='/api/usage')?.rangeOnly,!packaged);
          cold.push({run,readyMs,rows,completedRequests:recorded});
        }finally{await context.close();}
      }
      report.results.push({count,totalTokens,http,cold});
      console.log(count,'records verified');
    }finally{await app.close();db.close();}
  }
  writeFileSync(resolve(out,'performance.json'),JSON.stringify(report,null,2)+'\n');
}finally{await browser.close();}
