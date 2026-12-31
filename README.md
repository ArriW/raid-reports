# Friend Zone raid reports

Pages built from our World of Warcraft combat logs. Each report is one self-contained HTML file in its own folder.

Live site: https://arriw.github.io/raid-reports/

Game art and icons on these pages belong to Blizzard Entertainment and are used as fan content; each page carries the credit line in its footer.

The combat logs behind a report are attached to its release, one zip per raid night. `tools/slice_combat_log.py` is what cut them out of the full logs: it keeps one instance, stops when the raid leaves, and drops every line that involves a player from outside the raid.
