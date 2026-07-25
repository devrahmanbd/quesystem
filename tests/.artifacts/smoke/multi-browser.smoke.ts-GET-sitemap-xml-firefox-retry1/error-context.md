# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: multi-browser.smoke.ts >> GET /sitemap.xml
- Location: tests/smoke/multi-browser.smoke.ts:16:3

# Error details

```
Error: browserType.launch: Failed to launch the browser process.
Browser logs:

<launching> /firefox-1532/firefox/firefox -no-remote -headless -profile /tmp/playwright_firefoxdev_profile-NhB6th -juggler-pipe -silent
<launched> pid=6536
[pid=6536][err] XPCOMGlueLoad error for file /firefox-1532/firefox/libmozgtk.so:
[pid=6536][err] libgtk-3.so.0: cannot open shared object file: No such file or directory
[pid=6536][err] Couldn't load XPCOM.
[pid=6536] <process did exit: exitCode=255, signal=null>
[pid=6536] starting temporary directories cleanup
Call log:
  - <launching> /firefox-1532/firefox/firefox -no-remote -headless -profile /tmp/playwright_firefoxdev_profile-NhB6th -juggler-pipe -silent
  - <launched> pid=6536
  - [pid=6536][err] XPCOMGlueLoad error for file /firefox-1532/firefox/libmozgtk.so:
  - [pid=6536][err] libgtk-3.so.0: cannot open shared object file: No such file or directory
  - [pid=6536][err] Couldn't load XPCOM.
  - [pid=6536] <process did exit: exitCode=255, signal=null>
  - [pid=6536] starting temporary directories cleanup
  - [pid=6536] <gracefully close start>
  - [pid=6536] <kill>
  - [pid=6536] <skipped force kill spawnedProcess.killed=false processClosed=true>
  - [pid=6536] finished temporary directories cleanup
  - [pid=6536] <gracefully close end>

```