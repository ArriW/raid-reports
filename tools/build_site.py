"""Bring the guild's pages into this site and give every page the same navigation.

    python tools/build_site.py

Run it from anywhere; it works from this repository's folder and the workspace
folder above it. It is safe to run again.

What it does:
1. Copies the raid decks from ../raid-decks into raid-decks/.
2. Copies the loot charter from ../guild/charter into loot-charter/.
3. Puts the navigation bar at the top of every page of the site, this
   repository's own pages included.

The copies are changed in two ways only: a name in the decks becomes a character's name, and the charter's two placeholders are filled in.
The build stops if a private detail is still in any page afterwards.
"""
import io, json, os, re, shutil, sys

SITE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
WORK = os.path.dirname(SITE)

PAGES = [("home", "", "Friend Zone"),
         ("ledger", "barrow-deeps-death-ledger/", "Death ledger"),
         ("viewer", "viewer/", "Log viewer"),
         ("roster", "roster/", "Roster"),
         ("decks", "raid-decks/", "Raid decks"),
         ("charter", "loot-charter/", "Loot charter")]

NAV_CSS = """.fzn{all:initial;display:flex;flex-wrap:wrap;align-items:center;gap:2px 4px;padding:7px 14px;background:#150b0c;border-bottom:1px solid #b89a5e;font:15px/1.3 "Marcellus",Georgia,"Times New Roman",serif;position:relative;z-index:50;flex:0 0 100%;box-sizing:border-box}
.fzn a{color:#ecdcc0;text-decoration:none;padding:5px 10px;border-radius:4px;font:inherit;letter-spacing:.02em}
.fzn a:hover,.fzn a:focus-visible{background:#2b1d16;color:#f1c14e;outline:none}
.fzn a.fzn-home{color:#f1c14e;margin-right:8px}
.fzn a[aria-current]{color:#150b0c;background:#b89a5e}
@media print{.fzn{display:none}}"""

def nav(current, depth, extra=""):
    up = "../" * depth
    links = []
    for key, path, label in PAGES:
        if key == "viewer" and not HAS_VIEWER: continue
        cls = ' class="fzn-home"' if key == "home" else ""
        cur = ' aria-current="page"' if key == current else ""
        text = "&lt;Friend Zone&gt;" if key == "home" else label
        links.append('<a%s%s href="%s">%s</a>' % (cls, cur, (up + path) or "./", text))
    return ('<!-- fznav:start --><style>%s</style><nav class="fzn" aria-label="Friend Zone pages">%s</nav><!-- fznav:end -->'
            % (NAV_CSS + extra, "".join(links)))

def with_nav(html, current, depth, extra=""):
    html = re.sub(r"\n?<!-- fznav:start -->[\s\S]*?<!-- fznav:end -->\n?", "", html)
    m = re.search(r"<body[^>]*>", html)
    if not m: sys.exit("no <body> in a page meant for navigation (%s)" % current)
    return html[:m.end()] + "\n" + nav(current, depth, extra) + "\n" + html[m.end():]

def read(p): return io.open(p, encoding="utf-8").read()
def write(p, s):
    os.makedirs(os.path.dirname(p), exist_ok=True)
    io.open(p, "w", encoding="utf-8", newline="").write(s)

# Names to keep off the site live in _src/private.json, which is not part of this repository:
# {"swap": {"text in a page": "what the site shows instead"}, "never": ["a word that must not appear"]}
try: LOCAL = json.load(io.open(os.path.join(SITE, "_src", "private.json"), encoding="utf-8"))
except OSError: sys.exit("_src/private.json is missing; without it the pages cannot be checked for private details")
PRIVATE = re.compile("|".join([re.escape(w) for w in LOCAL["never"] + [os.path.basename(os.path.expanduser("~"))]]
                              + [r"[A-Z]:\\\\?Users", "/Users/", "AppData", r"gmail\.com", r"discord\.gg", "webhook"]), re.I)

def check(path, html):
    m = PRIVATE.search(html)
    if m: sys.exit("private detail %r in %s" % (html[max(0, m.start() - 40):m.end() + 20], path))

def decks():
    src, dst = os.path.join(WORK, "raid-decks"), os.path.join(SITE, "raid-decks")
    names = sorted(f for f in os.listdir(src) if f.endswith(".html"))
    for f in names:
        html = read(os.path.join(src, f))
        for old, new in LOCAL["swap"].items(): html = html.replace(old, new)
        html = with_nav(html, "decks", 1)
        check(f, html)
        write(os.path.join(dst, f), html)
    for f in os.listdir(dst):
        if f.endswith(".html") and f not in names: os.remove(os.path.join(dst, f))
    return len(names)

def charter():
    src, dst = os.path.join(WORK, "guild", "charter"), os.path.join(SITE, "loot-charter")
    html = read(os.path.join(src, "loot-charter.html"))
    if html.count("[GUILD NAME]") != 1: sys.exit("the charter's guild name placeholder moved")
    html = html.replace("[GUILD NAME]", "Friend Zone")
    # The long rules still describe the older rules, so the charter does not point at them yet.
    html, n = re.subn(r"Full rules: \[LINK\]", "", html)
    if n != 1 or "[LINK]" in html: sys.exit("the charter's link placeholder moved")
    html = html.replace("<title>Guild Loot Charter</title>", "<title>Friend Zone loot charter</title>")
    # The charter's page is a row that centres one sheet, so the bar takes a row of its own above it.
    html = with_nav(html, "charter", 1, "\nbody{flex-wrap:wrap;align-content:flex-start;padding-top:0!important}.fzn{margin-bottom:24px}")
    check("loot-charter", html)
    write(os.path.join(dst, "index.html"), html)
    for rel in sorted(set(re.findall(r'src="((?:art|blizzard)/[^"]+)"', html))):
        os.makedirs(os.path.dirname(os.path.join(dst, rel)), exist_ok=True)
        shutil.copyfile(os.path.join(src, rel), os.path.join(dst, rel))

# Set FZ_NO_VIEWER=1 to leave the log viewer out of the bar and the front page while it is not on the site yet.
HAS_VIEWER = os.path.exists(os.path.join(SITE, "viewer", "index.html")) and not os.environ.get("FZ_NO_VIEWER")

def home():
    """The front page comes from tools/home.html; the log viewer is listed once it has been built."""
    html = read(os.path.join(SITE, "tools", "home.html"))
    keep = r"\1" if HAS_VIEWER else r"\2"
    html, n = re.subn(r"[ \t]*<!-- if viewer -->\n([\s\S]*?)[ \t]*<!-- else -->\n([\s\S]*?)[ \t]*<!-- end if -->\n", keep, html)
    if n != 1: sys.exit("the front page's log viewer block moved")
    write(os.path.join(SITE, "index.html"), html)

def own_pages():
    for key, path, _ in PAGES:
        p = os.path.join(SITE, path, "index.html")
        if key in ("decks", "charter") or not os.path.exists(p): continue
        html = with_nav(read(p), key, 1 if path else 0)
        check(path or "home", html)
        write(p, html)

if __name__ == "__main__":
    n = decks(); charter(); home(); own_pages()
    print("raid decks: %d pages; loot charter copied; navigation on every page" % n)
