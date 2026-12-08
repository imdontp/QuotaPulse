$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$fixture = Join-Path $root ('tmp\review-stop-' + [guid]::NewGuid().ToString('N'))
$fixtureScripts = Join-Path $fixture 'scripts'
$data = Join-Path $fixture 'review-data'
New-Item -ItemType Directory -Path $fixtureScripts,$data | Out-Null
Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'stop-review.ps1'),(Join-Path $PSScriptRoot 'review-profile.ps1') -Destination $fixtureScripts

$entry = Join-Path $fixtureScripts 'task-entry.cjs'
$created = [DateTime]::UtcNow
$ownedPid = 60001
$state = @{ daemon = @{ pid = $ownedPid; created = $created.ToString('O') } }
$state | ConvertTo-Json | Set-Content -LiteralPath (Join-Path $data 'review-processes.json')
$probe = [pscustomobject]@{ StopCalls = 0; Polls = 0; Waits = 0 }

function Get-CimInstance([string]$ClassName,[string]$Filter,[string]$ErrorAction) {
  if ($ClassName -ne 'Win32_Process') { throw 'Unexpected process class' }
  if ($Filter) {
    if ($Filter -ne "ProcessId=$ownedPid") { throw 'Unexpected PID lookup' }
    return [pscustomobject]@{ Name = 'node.exe'; ProcessId = $ownedPid; CreationDate = $created; CommandLine = "node $entry --role daemon $data" }
  }
  $probe.Polls++
  if ($probe.Polls -eq 1) {
    return [pscustomobject]@{ Name = 'node.exe'; ProcessId = $ownedPid; CreationDate = $created; CommandLine = $null }
  }
  return [pscustomobject]@{ Name = 'node.exe'; ProcessId = $ownedPid; CreationDate = $created.AddSeconds(1); CommandLine = $null }
}

function Stop-Process([int]$Id,[switch]$Force) {
  if ($Id -ne $ownedPid -or -not $Force) { throw 'Unexpected stop target' }
  $probe.StopCalls++
}

function Start-Sleep([int]$Milliseconds) {
  if ($Milliseconds -ne 200) { throw 'Unexpected poll interval' }
  $probe.Waits++
  if ($probe.Waits -gt 2) { throw 'Stop treated the recycled PID as owned' }
}

& (Join-Path $fixtureScripts 'stop-review.ps1')
if ($probe.StopCalls -ne 1 -or $probe.Polls -ne 2 -or $probe.Waits -ne 1) {
  throw "Expected a wait for the original PID and creation time. Stops=$($probe.StopCalls) snapshots=$($probe.Polls) waits=$($probe.Waits)"
}
Write-Host 'PASS review stop waits for the original process identity and ignores a recycled PID.'
