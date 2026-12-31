# Friend Zone

The guild's site: https://arriw.github.io/raid-reports/

| Page | Folder | Where it comes from |
|---|---|---|
| Front page | `index.html` | Built from `tools/home.html` |
| The Barrow Deeps death ledger | `barrow-deeps-death-ledger/` | Written here, from our combat logs |
| Log viewer | `viewer/` | Built by `node tools/build_viewer.mjs` from the workspace's `logviewer/` and the zipped nights in `_logs/` |
| Roster | `roster/` | Built on the owner's machine from the combat logs and the death ledger; only the guild's own raid nights are listed |
| Raid decks | `raid-decks/` | Copied from the workspace's `raid-decks/` |
| Loot charter | `loot-charter/` | Copied from the workspace's `guild/charter/` |

`python tools/build_site.py` copies the decks and the charter in again and puts the same navigation bar on every page. Run it after any of those pages change (and after `build_viewer.mjs`), then commit and push. It reads the names to keep off the site from `_src/private.json`, which stays on the owner's machine.

The combat logs behind a report are attached to its release, one zip per raid night. `tools/slice_combat_log.py` is what cut them out of the full logs: it keeps one instance, stops when the raid leaves, and drops every line that involves a player from outside the raid.

Game art and icons on these pages belong to Blizzard Entertainment and are used as fan content; each page carries the credit line in its footer.
