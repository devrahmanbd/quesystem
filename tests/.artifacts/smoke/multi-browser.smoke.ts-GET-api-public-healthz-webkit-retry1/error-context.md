# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: multi-browser.smoke.ts >> GET /api/public/healthz
- Location: tests/smoke/multi-browser.smoke.ts:16:3

# Error details

```
Error: browserType.launch: Target page, context or browser has been closed
Browser logs:

<launching> /webkit-2311/pw_run.sh --inspector-pipe --headless --no-startup-window
<launched> pid=6555
[pid=6555][err] /webkit-2311/minibrowser-wpe/bin/MiniBrowser: error while loading shared libraries: libatk-1.0.so.0: cannot open shared object file: No such file or directory
Call log:
  - <launching> /webkit-2311/pw_run.sh --inspector-pipe --headless --no-startup-window
  - <launched> pid=6555
  - [pid=6555][err] /webkit-2311/minibrowser-wpe/bin/MiniBrowser: error while loading shared libraries: libatk-1.0.so.0: cannot open shared object file: No such file or directory
  - [pid=6555] <gracefully close start>
  - [pid=6555] <kill>
  - [pid=6555] <will force kill>
  - [pid=6555] <process did exit: exitCode=127, signal=null>
  - [pid=6555] starting temporary directories cleanup
  - [pid=6555] finished temporary directories cleanup
  - [pid=6555] <gracefully close end>

```