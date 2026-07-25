# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: multi-browser.smoke.ts >> GET /api/public/healthz
- Location: tests/smoke/multi-browser.smoke.ts:16:3

# Error details

```
Error: browserType.launch: Failed to launch the browser process.
Browser logs:

<launching> /firefox-1532/firefox/firefox -no-remote -headless -profile /tmp/playwright_firefoxdev_profile-B4YjTn -juggler-pipe -silent
<launched> pid=7050
[pid=7050][err] XPCOMGlueLoad error for file /firefox-1532/firefox/libmozgtk.so:
[pid=7050][err] libgtk-3.so.0: cannot open shared object file: No such file or directory
[pid=7050][err] Couldn't load XPCOM.
[pid=7050] <process did exit: exitCode=255, signal=null>
[pid=7050] starting temporary directories cleanup
Call log:
  - <launching> /firefox-1532/firefox/firefox -no-remote -headless -profile /tmp/playwright_firefoxdev_profile-B4YjTn -juggler-pipe -silent
  - <launched> pid=7050
  - [pid=7050][err] XPCOMGlueLoad error for file /firefox-1532/firefox/libmozgtk.so:
  - [pid=7050][err] libgtk-3.so.0: cannot open shared object file: No such file or directory
  - [pid=7050][err] Couldn't load XPCOM.
  - [pid=7050] <process did exit: exitCode=255, signal=null>
  - [pid=7050] starting temporary directories cleanup
  - [pid=7050] <gracefully close start>
  - [pid=7050] <kill>
  - [pid=7050] <skipped force kill spawnedProcess.killed=false processClosed=true>
  - [pid=7050] finished temporary directories cleanup
  - [pid=7050] <gracefully close end>

```