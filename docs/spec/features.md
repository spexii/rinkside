# Features

An inventory of what the source app does, by area. Use it as a checklist for the rewrite.

## Roles and permissions

Everything is denied unless allowed (`RequestPolicy`).

| Who | Can |
|---|---|
| Not logged in | See the front page and the info pages (about, rules, schedule explanation). **Nothing else.** |
| `user` | Read: tournaments (list, view, games, game page, standings, ranking, formats), players (list, view), stats (stats, trophies, ranking) |
| `moderator` | Everything a user can, plus run tournaments (below), add and edit players, edit the ranking points table, edit their own user account |
| `admin` | Everything, including deleting players, teams and users, re-opening and deleting tournaments, and managing teams and users |

Moderator actions: add and edit a tournament, manage its players, add, edit, delete and re-open games, game
images and video, create the schedule, the lottery, the middle groups and the playoffs, close the tournament.

**Change:** make public read access a setting. A public site is what most organizers will expect. The source's
members-only site is a choice of that group.

## Tournaments

- List of tournaments, a tournament page (name, place, dates, info, winner, players by division with their teams,
  images and videos, the lottery order if drawn).
- Create and edit with the format form (the form adapts to the chosen format). Delete (admin) cascades.
- Players page: add several players at once, remove, assign team and division, randomize divisions,
  disqualify and reinstate, check the player limit and the division sizes.
- Games page, a single game page and standings page. The standings show division tables, middle groups and the
  playoff bracket, with the tie-break notes.
- Create schedule (preview, re-roll, save), create middle groups, create playoffs (next round).
- Lottery page for the team pick order.
- Close page with the proposed final table, compensation players, trophies, and notes per row. Re-open.
- A formats page that explains each format with the first round pairing.
- Upcoming tournaments on the front page (the ones starting in the near future).

## Games

- Add, edit, delete and re-open (a closed game is final, open games can be edited).
- Game form: players and teams with their divisions, scores, points, how it was decided, the stats of both
  sides (shots, hits, faceoffs, penalty minutes, power plays), the played date, a note.
- A regular season game needs both players from the same division. A playoff game has no division.
- No games can be added to a closed tournament.
- Game page with the images, the stats and videos.

## Players

- List (with small pictures), profile page, add, edit, delete (blocked when used).
- The profile shows ranking, number of official tournaments, playoff appearances, all-time tournament results,
  trophies, and stats for official and unofficial tournaments.
- Profile picture: upload, crop (square) and rotate in the browser, resized to at most 256 px, with a 96 px
  thumbnail.

## Teams

- Admin list, add, edit, delete (blocked when used), logo upload with crop, shown in lists and game pages.
  The initials rename the logo file.

## Stats and rankings

- Stats table of all players over official tournaments (sortable, columns in [rules.md](rules.md#stats)).
  Filters for disqualified players.
- All-time ranking with the change since the previous tournament.
- Trophies page.
- Editing the ranking points table (moderators).

## Images and videos

- Game images in two categories (`stats` and `pose`) shown in a stored order, reorderable.
- JPEG and PNG only, checked by their content (not the extension or MIME type of the upload), always re-encoded
  so metadata is dropped and the EXIF orientation applied, thumbnails made. Crop and rotate in the browser
  (Cropper.js). Limit 20 MB per file.
- Videos by URL, YouTube id or Vimeo id.
- Images are stored in a directory per tournament on a mounted volume, not in git.

## Stats photo reader

Optional. A moderator uploads a photo of the video game's end-of-game stats screen, and the app asks a Claude
vision model to read the values (score, shots, hits, faceoffs, penalty minutes, power play), then fills the
game form **for a person to check and save**. Nothing is saved automatically, and values the model cannot read
come back empty, never guessed. It is off unless an API key is set. The away side is on the left of the screen
and the home side on the right.

**Change:** make the reader pluggable (any vision model) and clearly optional.

## Info pages

Static pages: about the group and its history, the rules (see [rules.md](rules.md)), and a long explanation of
how the home and away games are assigned. In Rinkside these should be configurable text, with the rules page
generated from the actual settings of the install.

## Site

- Navigation with breadcrumbs, a "management" button that looks the same on every page, a role-based menu.
- Login and logout, user accounts (admin manages them).
- Finnish UI, strings written in Finnish in the code. Dates as dd.mm.yyyy.
- Errors for requests over the upload limit.

## Operations

- Docker: an app container and a MySQL container, behind a reverse proxy.
- The database structure is changed by hand-run SQL files (`config/schema/`), not by migrations on start.
  **Change:** use real migrations.
- Console commands to make team logos and player thumbnails from older files.
- CI runs the tests.
- Backups of the database and the media directory are manual.
