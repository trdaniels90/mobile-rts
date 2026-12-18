# Faction insignia for the studio portraits

Drop a picture here to paint it on the portrait models' insignia slots (see `../models/insignia.py`):

- `<faction>-<slot>.png` for one place, e.g. `rebels-door.png` (the Skirmisher's doors) or `rebels-sign.png` (the Vehicle Works sign);
- `<faction>.png` for every place.

RGBA, transparent around the mark. With no picture a slot stays bare paint. The Rebels have none for now (owner, Phase 2.3:
the jackal was temporary; do not design a replacement here). The HUD emblem is separate and replaced on its own: `art/insignia/<faction>.png` (`hud/INSIGNIA.md`), baked by `tools/bake-hud.js`.
