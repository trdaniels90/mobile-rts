RED HORIZON DIAGNOSTICS (private, for your own PC only)
=======================================================

This folder is the diagnostics build of Red Horizon with every picture it needs. It runs on this PC only: nothing is
published, nothing is installed, and no other computer can reach it.

STARTING IT
1. Unzip the whole folder first (right-click the zip > Extract All). Do not run it from inside the zip.
2. Double-click "Start Red Horizon Diagnostics.bat".
   If Windows shows "Windows protected your PC", click "More info" and then "Run anyway".
3. A black window opens and says where the game is running (http://localhost:<number>/). Your browser opens the game
   by itself. Keep the black window open while you test; close it when you are done.
   Use Chrome or Microsoft Edge: they report memory. If the game opened in another browser, copy the address from the
   black window into Chrome or Edge.

SETTING THE SCREEN (one setting per run)
Windows: Settings > System > Display > "Display resolution" and "Scale". Runs wanted, in this order of priority:
   EXTENDED benchmark:  3840x2160 at 125%,  2560x1440 at 100%,  1920x1080 at 150%
   QUICK benchmark:     3840x2160 at 150%,  2560x1440 at 125%,  1920x1080 at 100%
(Use the resolutions your monitor has; each report says the resolution, scale and window size it really ran at.)
After changing them, reload the game page (F5), then press F11 so the browser fills the screen.
Keep the browser zoom at 100% (Ctrl+0).

RUNNING THE BENCHMARKS
- Click the red DIAG button (top right corner).
- Quick: "Start PC HUD benchmark", about 4 minutes.
- Extended: "Start extended benchmark", about 26 minutes. It measures the PC, then reloads the page by itself a few times
  (a cold load, then the same battles with HUD 4 and with HUD 3). Do not touch the mouse or keys while it runs
  ("Cancel benchmark" sits in the bottom right corner if you must stop it). The results open on screen at the end.
- Click test (20 s, optional): "Click test" starts a battle; click and drag-select units for 20 seconds. This is the only
  real measurement of how fast a click shows on screen (the benchmarks can only estimate it).

KEEPING THE RESULTS
- "Copy report" copies the text: paste it to Claude.
- "Download JSON" and "Download CSV" save the full results to your Downloads folder (the CSV opens in Excel).
- The last extended result stays in the DIAG panel after a reload (buttons there too).

IMPORTANT
- If the report starts with "SOFTWARE RENDERING", the browser is not using your graphics card (for example, hardware
  acceleration is off, or it ran through Remote Desktop). Those numbers do not count. In Chrome or Edge: Settings >
  System > "Use graphics acceleration when available" must be on; check chrome://gpu or edge://gpu.
- Close other heavy programs (games, video, downloads) while it runs, and keep the laptop on mains power if it is one.
- The frame rate cannot go above your monitor's refresh rate in a browser; the report names the refresh rate it found.

IF IT DOES NOT START
- If the black window shows an error, the launcher tries Python instead (if Python is installed).
- Without either: install Python from the Microsoft Store, then double-click the .bat again.
- To start the Python fallback yourself: open a Command Prompt in this folder (type cmd in the Explorer address bar and press
  Enter) and run:   py -3 launcher\serve.py
  It prints the address (http://127.0.0.1:<number>/) and opens the browser.

CHECKING THE DOWNLOAD (optional)
The zip's exact size in bytes and its SHA-256 checksum are given with it. To check, in PowerShell:
   Get-FileHash .\RedHorizon-Diagnostics.zip -Algorithm SHA256
   (Get-Item .\RedHorizon-Diagnostics.zip).Length
