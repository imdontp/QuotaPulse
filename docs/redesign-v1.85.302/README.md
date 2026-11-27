# Windows dashboard restore

Review301 restored the native window while Chromium still reported the page hidden. The same timeout reproduced with the resize action removed during minimize. On Review301, calling BrowserWindow.show() for the restored window changed Chromium visibility from hidden to visible and allowed the Activity canvas to resume.

On Windows the restore handler now reasserts show after 300 ms when the dashboard remains visible, focused and restored. The existing visibility bridge and Chromium background throttling remain in effect. The guard limits the reassertion to the foreground dashboard.

The tray build and web visibility regression passed. The original native Activity verifier passed using the compiled source and the production tray-open path. A second run used the same assertions with the restore action routed directly to BrowserWindow.restore(). Both runs recovered the latest 1700-token synthetic bucket, settled without replay, and stopped painting when hidden, minimized or removed by navigation. See [compact receipts](verification.json). These checks used the source build; the Review301 ZIP predates the fix.
