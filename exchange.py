"""Transactional CSV import against existing team, slot and judge identifiers."""

from draw import available, check, find, overlap, teams, uid
from events import draft, members


def import_rows(e, kind, rows):
    from actions import score

    check(rows, "Empty import.")
    if kind == "draw":
        for row in rows:
            s = find(e["slots"], row["slot_id"])
            keys = row["team_ids"].split(";")
            ids = row["judge_ids"].split(";")
            check(
                2 <= len(keys) <= 3
                and len(set(keys)) == len(keys)
                and set(keys) <= set(teams(e)),
                "Choose two or three distinct team IDs.",
            )
            check(
                not any(
                    set(m["teams"]) & set(keys)
                    and find(e["slots"], m["slot"])["round"] == s["round"]
                    for m in e["matches"]
                ),
                "Team already scheduled in this round.",
            )
            check(
                len(set(ids)) == len(ids) == e["panel"]
                and set(ids) <= set(available(e, keys, s)),
                "Conflict or unavailable judge.",
            )
            room = row.get("room", "").strip()
            check(
                not room
                or not any(
                    m["room"] == room and overlap(s, find(e["slots"], m["slot"]))
                    for m in e["matches"]
                ),
                "Room occupied.",
            )
            key = row.get("match_id") or uid()
            check(
                key.isalnum()
                and len(key) <= 64
                and all(m["id"] != key for m in e["matches"]),
                "Duplicate or invalid match ID.",
            )
            m = {
                "id": key,
                "slot": s["id"],
                "teams": keys,
                "judges": ids,
                "room": room,
                "status": "Scheduled",
                "incidents": [],
                "sheets": {},
            }
            e["matches"].append(m)
            for p in members(e, m):
                draft(e, p, "Match assignment", e["templates"]["Slot assignment"], m)
    elif kind == "scores":
        sheets = {}
        for row in rows:
            key = (row["match_id"], row["judge_id"])
            sheet = sheets.setdefault(key, {})
            k = row["team_id"]
            check(k not in sheet, "Duplicate score row.")
            sheet[k] = {
                "values": [
                    float(row[f"criterion_{i + 1}"]) for i in range(len(e["rubric"]))
                ],
                "feedback": row.get("feedback", ""),
                "deduction": float(row.get("deduction") or 0),
            }
        for (mid, jid), sheet in sheets.items():
            m = find(e["matches"], mid)
            check(
                set(m["teams"]) == set(sheet) and jid not in m["sheets"],
                "Include all sides and only unsubmitted sheets.",
            )
            score(e, {"judge": jid, "scores": sheet}, m, "Organiser", "")
    else:
        raise ValueError("Unknown format.")
    return f"Imported {len(rows)} rows."
