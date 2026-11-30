# Handoff: pre-rendered vehicles (updated 2026-11-30)

Read first: CLAUDE.md, then `docs/vehicle-art-template.md` (the locked standard: binding), then "Offline 3D vehicles:
Blender pilot" in `docs/NOTES.md` (history and measurements). Work on `claude/ra2` (RA2 build only).

## Where things stand
- The Allied Medium Tank (Revision 7) is approved, produced (32 facings, layered), integrated (src/rhveh.js,
  vehicles/mtank/) and in the RA2 build, with HD as the only mode, the adaptive frame and the hybrid filter
  (template section 3). It is the master reference; its regression baseline is `tools/blender/reference/mtank/`.
- Next vehicle: the Soviet Heavy Tank, **not started**; wait for the owner. Follow the template's 12 steps, with its
  approvals; before production check the Limitations (one turret and gun; build-menu picture for the Allies only; team
  colour rendered in royal blue).
- Not released to testers; the normal game's branch (`claude/cross-platform-game-k2d9lb`) has none of this.
- Older notes on revisions 2-6 and the approval rounds are in NOTES and the commit history.
