# Coming soon: the RA2 preview on the community site

The community site's home page (`community/index.html` on `main`) shows a "Coming soon" slideshow read straight from this
folder on the `claude/ra2` branch (raw.githubusercontent.com, so it updates within about 5 minutes of a push, with no
site release). Owner, 2026-12-03: "a coming soon slide show ... with our RA2 concept art, models and maps that constantly
get worked on".

- `slides.json`: `{ updated, slides: [{ src, title, caption }] }`, shown in this order. `src` is a file in this folder:
  `.jpg`/`.png` pictures only: no videos (owner, 2026-12-03: "Remove the videos from the RA2 coming soon slide show").
- Pictures: at most 1600 px wide, JPEG quality about 82 (about 50-250 KB). Crop review sheets to the model or the battle:
  no sheet text, file paths or measurements.
- Add a slide when the owner approves a new piece (a concept, a gate, a map), and bump `updated`. Remove a slide that the
  work has replaced. Only original work: no EA or Westwood material, no reference pictures from other games.
