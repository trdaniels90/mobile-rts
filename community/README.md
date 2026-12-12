# Red Horizon community site (`community/`)

Static pages, no build step, like the game. The browser game stays at the site root (`/`, `index.html`); the community
site is the folder `community/`, so it is served at `/community/` next to it (GitHub Pages: `/mobile-rts/community/`).
Every link is relative, so the same files work on GitHub Pages, Cloudflare Pages or any static host.

| Page | What it shows | Data | Connected? |
|---|---|---|---|
| `index.html` | Home: play, downloads, the latest update | `../src/version.js` | Yes |
| `gallery.html` | Battle screenshots, player screenshots (with an upload form), map previews | `shots/*.jpg`, `list_gallery_shots` and bucket `gallery`, `../maps/*.png` | Yes |
| `updates.html` | Every release note, filter by month | `RELEASES` in `../src/version.js` (the game's What's New) | Yes |
| `windows.html`, `mac.html` | Newest installer, earlier versions, install steps | GitHub Releases API (made by `.github/workflows/desktop.yml`) | Yes |
| `leaderboard.html` | Skirmish and online co-op boards, with the map each win was on | Supabase `get_leaderboard` (`supabase/schema.sql`), as in the game; `map` is `stats.map` (null for old games, shown as –) | Yes |
| `replays.html` | Saved replays, played in the game in a window on the page | Supabase table `replays` (read), the game's `?replay=<id>` link (src/ui.js) | Yes |
| `stats.html` | Everyone's totals: battles, play time, kills, ore, maps, sides, difficulties, modes, top public commanders | `community_stats` (`supabase/community.sql`) | Yes |
| `players.html`, `player.html?name=` | Commanders on the board; shared service records | `get_leaderboard`; `list_public_profiles`, `public_profile` | Yes |
| `bugs.html` | Tester bug board with screenshots | `list_bug_reports`, `submit_bug_report`, bucket `bug-screenshots` | Yes |

Shared code: `assets/site.js` (header, footer, Supabase and GitHub helpers) and `assets/site.css`.

## What still needs connecting

### Public profiles and the bug board: `supabase/community.sql`
Applied to the live project on 2026-12-02. If a function is ever missing (`PGRST202`) the pages show an empty state that
says so instead of failing. The script:
- adds `profiles.public` (on by default, owner 2026-12-02, since the game asks for no personal information; a player can hide
  theirs from their own player page),
  `set_profile_public`, `public_profile(name)` and `list_public_profiles`. Shared: name, join date, totals. Never email or device ids.
- creates `bug_reports` (read through `list_bug_reports`, written only through `submit_bug_report`: signed in, with a commander
  name, at most 10 a day, up to 4 screenshots that must sit in the sender's own folder of the bucket).
- creates the public storage bucket `bug-screenshots` (images only, 1 MB each; the bug board shrinks screenshots to about 400 KB JPEG before upload) with an insert policy for the uploader's own folder.
- The owner triages in the Supabase dashboard: `update public.bug_reports set status = 'fixed', reply = '...' where id = ...`.

Tested against a local Postgres 16 with stubbed `auth` and `storage` schemas before it was applied.

### Sign-in
No new sign-in. The site reuses the game's own (src/profile.js keeps it in `localStorage` as `ps-auth` and
`ps-profile-name`). It works because the site is on the same origin as the game: a tester signs in from Profile on the game's
main menu, then the bug board and their player page know them. On a different origin (for example a separate Cloudflare
project domain) they would need to sign in there; the site would then need its own email-code form (the calls are in
`src/profile.js`).

### Player screenshots in the gallery
`gallery_shots`, the public bucket `gallery` and their functions (end of `supabase/community.sql`, applied 2026-12-02). A
signed-in player with a commander name shares a screenshot from the gallery page: it is shrunk on the page like the bug board's
(`RH.shrink`), uploaded into their own folder, and waits for the owner (`status` pending; at most 5 a day). The owner, signed in
(`is_owner()`, the same user id as `OWNER_UID` in src/profile.js), sees the waiting ones with Approve and Reject; the owner's own
shots show at once. A sender sees theirs marked "Waiting for approval" and can remove their own.

The battle shots in `shots/` are real battles between two Normal computers, photographed in the game with the sidebar cropped
off (2026-12-02). To take more: start `__ps.diagStart(map, seed)` in a page, fast-forward with `__ps.update`, centre the camera
with `EditorHooks.w2s` and `EditorHooks.panBy`, and crop the screenshot to the game canvas.

## Hosting

- **GitHub Pages (today):** serves `main`, so the site appears at https://trdaniels90.github.io/mobile-rts/community/ once
  this folder reaches `main`. Nothing to configure.
- **Cloudflare Pages:** the Pages project `red-horizon` is connected to this repository in the Cloudflare dashboard (Git
  integration, so there are no Cloudflare files in the repo). It builds every branch with no build step and posts a preview
  on each PR, for example `https://<branch>.red-horizon-6fk.pages.dev/` (game) and `.../community/` (this site). It drops
  `.html` from addresses with a redirect (`/community/windows.html` goes to `/community/windows`); relative links work either way.
  The Supabase REST API allows any origin, so no CORS change is needed. Each host is its own origin, so a player signed in
  on GitHub Pages is not signed in on Cloudflare (see Sign-in above).
- **playredhorizon.com (2026-12-12):** the owner's domain, a custom domain of the Cloudflare Pages project (it serves
  `main`, like GitHub Pages). A plain visit to `/` there opens this site (a script at the top of `index.html`); the game is
  at `/?play`, which is where every Play link here points (`GAME` in `assets/site.js`). Any other query or hash and the
  installed app still open the game at `/`. The game's Community button and the gallery link (`src/share.js`) use this domain.
- The game's service worker (`sw.js`) covers the whole site but only caches what is fetched (network first), so community
  pages are never served stale and the game's offline cache does not grow.

## Links without .html, and the game's service worker

Pages link to each other without `.html` (`gallery`, `player?name=...`): Cloudflare Pages redirects `gallery.html` to
`gallery`, and the game's service worker (`sw.js`, which covers the whole site) used to answer that redirect with an error
page ("page cannot be reached"). GitHub Pages and Cloudflare both serve `gallery` as `gallery.html`. Since 2026-12-02 `sw.js`
also leaves `community/` alone and follows redirected page loads.

## Testing

`python3 -m http.server` does not serve `gallery` as `gallery.html`; use a server that does (Cloudflare-like clean URLs), then
open `/community/`. Every page must load with no console errors, also after the game at `/` has installed its service worker.
