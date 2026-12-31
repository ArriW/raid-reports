# Friend Zone

The guild's site: https://arriw.github.io/raid-reports/

| Page | Folder | Where it comes from |
|---|---|---|
| Front page | `index.html` | Built from `tools/home.html` |
| The Barrow Deeps death ledger | `barrow-deeps-death-ledger/` | Written here, from our combat logs |
| Raid decks | `raid-decks/` | Copied from the workspace's `raid-decks/` |
| Loot charter | `loot-charter/` | Copied from the workspace's `guild/charter/` |

`python tools/build_site.py` copies the decks and the charter in again and puts the same navigation bar on every page. Run it after any of those pages change, then commit and push.

The combat logs behind a report are attached to its release, one zip per raid night. `tools/slice_combat_log.py` is what cut them out of the full logs: it keeps one instance, stops when the raid leaves, and drops every line that involves a player from outside the raid.

Game art and icons on these pages belong to Blizzard Entertainment and are used as fan content; each page carries the credit line in its footer.
