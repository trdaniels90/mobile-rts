# Evidence (3D prototype)

These were captured in a cloud container: headless Chromium with **SwiftShader software WebGL** on 4 CPU cores and no GPU.
**Nothing here was measured on a device.** "phone" means Playwright's **iPhone 13 emulation** (390×664 CSS px, DPR 3, touch),
not an iPhone. The iPhone Safari 30 fps target is **unverified**.

| File | What |
|---|---|
| `stage-desktop.mp4`, `desktop-*.jpg` | `node r3d/tools/stage.js out desktop 18 video`, 1280×720. Two tanks leave the west bluff by its ramp, cross the bridge and fight a computer tank and riflemen on the far bank. The fight shows turret tracking, recoil, muzzle flashes, tracers, impacts, dust and contact shadows. |
| `stage-phone.mp4`, `phone-*.jpg` | The same scene in iPhone 13 **emulation**, at phone quality (scale 0.8 → pixel ratio 1.6, 1024 shadows) |
| `skirmish-lobby.jpg`, `skirmish-t12m.jpg`, `skirmish-end.jpg` | `node r3d/tools/loop.js out 12`. Skirmish → Start through the menus, the computer on both sides, 12 minutes, then a forced end and the debrief |
| `skirmish-30min-run-t21m.jpg` | Minute 21 of an earlier 30-minute run (no winner: the two computers stalemated) |

**Speed.** The battle runs at true speed in the videos: Playwright's clock is paused and moved 1/30 s per frame. For the
same reason, the "fps" in the stats box is the fake clock's rate, not a real frame rate. The real numbers are the cost:

| Scene | Draw calls | Triangles (incl. shadow pass) | Software-GL time per frame step |
|---|---|---|---|
| Staged fight, desktop 1280×720 | 139 | 511k | 401 ms (median) |
| Staged fight, iPhone 13 emulation | 87 | 493k | 96 ms (median) |
| Skirmish minute 12, 131 units/structures, desktop | 253 | 899k | — |
