"""Cut one raid out of a WoW combat log, leaving out everyone who was not in it.

    python slice_combat_log.py <WoWCombatLog.txt> <map id> <output.txt>

The Barrow Deeps is map id 3052. What the output keeps:

1. The log's version header.
2. Lines written while the logger was inside the instance (the map id on
   ZONE_CHANGE lines). Other dungeons and the open world are dropped.
3. Nothing after the last line that names a creature of that instance. The game
   does not always write a zone change when you hearth out, so without this the
   slice would end in a city full of other people's buffs.
4. No line that involves a player, or a player's pet, from outside the raid.
   "In the raid" means the game listed the character at a boss pull
   (COMBATANT_INFO) or flags the unit as in the logger's party or raid.
"""
import io, re, sys

UNIT = re.compile(r'((?:Player|Pet|Creature|Vehicle)-[0-9A-Fa-f-]+),"[^"]*",(0x[0-9a-fA-F]+),')

def main(src, map_id, dst):
    inside = False; header = None; kept = []; outside = 0
    with io.open(src, encoding="utf-8", errors="surrogateescape", newline="") as fin:
        for line in fin:
            cut = line.find("  ")
            body = line[cut + 2:] if cut >= 0 else line
            if body.startswith("COMBAT_LOG_VERSION,"):
                header = header or line
                if inside: kept.append(line)
                continue
            if body.startswith("ZONE_CHANGE,"):
                inside = body.split(",", 2)[1] == map_id
            if inside: kept.append(line)
            else: outside += 1
    tag = "-%s-" % map_id
    last = max((i for i, l in enumerate(kept) if tag in l and ("Creature-" in l or "Vehicle-" in l)), default=-1)
    tail = len(kept) - (last + 1); kept = kept[:last + 1]
    raid = set()
    for l in kept:
        cut = l.find("  ")
        if l.startswith("COMBATANT_INFO,", cut + 2): raid.add(l[cut + 2:].split(",", 2)[1])
    out_lines = [header] if header and not (kept and "COMBAT_LOG_VERSION," in kept[0]) else []
    strangers = 0
    for l in kept:
        drop = False
        for guid, flags in UNIT.findall(l):
            f = int(flags, 16)
            if f & 0x100 and f & 0x8 and guid not in raid: drop = True; break
        if drop: strangers += 1
        else: out_lines.append(l)
    with io.open(dst, "w", encoding="utf-8", errors="surrogateescape", newline="") as out:
        out.writelines(out_lines)
    print("%s: %d lines, %s to %s | dropped: %d outside the instance, %d after leaving it, %d with someone outside the raid | raid members listed at boss pulls: %d"
          % (dst, len(out_lines), out_lines[1][:19], out_lines[-1][:19], outside, tail, strangers, len(raid)))

if __name__ == "__main__":
    if len(sys.argv) != 4: sys.exit(__doc__)
    main(*sys.argv[1:])
