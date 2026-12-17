"""Operations that use the same match and score records as the live rooms."""

from statistics import mean

from draw import available, check, find, generate, same, standings, teamname, teams
from events import draft, log, members


def on_withdrawal(e, m, p):
    check(m["status"] == "Scheduled", "End live matches before withdrawing.")
    if p in e["judges"]:
        s = find(e["slots"], m["slot"])
        m["judges"].remove(p["id"])
        # Try a reserve in the current slot, then an eligible slot in this round.
        for t in [s] + [x for x in e["slots"] if x != s and x["round"] == s["round"]]:
            pool = [j for j in available(e, m["teams"], t, m["id"]) if j != p["id"]]
            if len(pool) < e["panel"]:
                continue
            old = members(e, m)
            m["judges"] = sorted(pool, key=lambda k: k not in m["judges"])[: e["panel"]]
            if t != s:
                m.update(slot=t["id"], room="")
            for person in old:
                if person not in members(e, m):
                    draft(
                        e,
                        person,
                        "Assignment cancelled",
                        "Your judging assignments have changed. {link}",
                    )
            log(e, "Judge replaced · " + m["id"])
            break
        if len(m["judges"]) < e["panel"]:
            m["incidents"].append(
                "No eligible cover available. Replace the missing judge."
            )
    elif len(teams(e)[p["team"]]) == 1:
        slot = find(e["slots"], m["slot"])
        scheduled = {
            k
            for row in e["matches"]
            if find(e["slots"], row["slot"])["round"] == slot["round"]
            for k in row["teams"]
        }
        # Keep a three-way negotiation running with two sides. Otherwise try
        # an unused available team, preserving the original panel and time.
        options = []
        if len(m["teams"]) > 2:
            options.append([k for k in m["teams"] if k != p["team"]])
        elif not slot["knockout"]:
            for key, group in teams(e).items():
                if (
                    key not in scheduled
                    and len(group) == 1
                    and group[0]["mode"] == "Solo"
                ):
                    options.append([key if k == p["team"] else k for k in m["teams"]])
        for option in options:
            if (
                len(set(option) - {"swing"}) >= 2
                and set(m["judges"]) <= set(available(e, option, slot, m["id"]))
                and all(
                    slot["id"] in x["slots"] for x in e["people"] if x["team"] in option
                )
            ):
                m["teams"] = option
                log(e, "Rebalanced match after withdrawal · " + m["id"])
                break
        else:
            e["matches"].remove(m)
            log(e, "No eligible replacement · match withdrawn · " + m["id"])
            for other in members(e, m):
                if other != p:
                    draft(
                        e,
                        other,
                        "Match withdrawn",
                        "A competitor withdrew. Check your updated schedule. {link}",
                    )
            return
    for other in members(e, m):
        if other != p:
            draft(e, other, "Match changed", e["templates"]["Slot assignment"], m)


def re_pair(e, p):
    """Preserve an assigned team's ID and check every one of its panels."""
    matches = [m for m in e["matches"] if p["team"] in m["teams"]]
    if not matches or p["mode"] != "Pair me" or e["size"] < 2:
        return
    if any(
        m["status"] != "Scheduled" or find(e["slots"], m["slot"])["knockout"]
        for m in matches
    ):
        return
    used = {k for m in e["matches"] for k in m["teams"]}
    for key, group in teams(e).items():
        other = group[0]
        if (
            key in used
            or len(group) != 1
            or other["mode"] != "Pair me"
            or not same(other, p, "uni")
        ):
            continue
        other["team"] = p["team"]
        if all(
            m["slot"] in other["slots"]
            and set(m["judges"])
            <= set(available(e, m["teams"], find(e["slots"], m["slot"]), m["id"]))
            for m in matches
        ):
            log(e, "New partner assigned · " + teamname(e, p["team"]))
            for member in [p, other]:
                draft(
                    e,
                    member,
                    "New partner",
                    "Your partner is {partner_name}. Check your updated schedule at {link}",
                )
            return True
        other["team"] = key


def progress(e, completed):
    ordered = {
        s["round"]: s for s in reversed(sorted(e["slots"], key=lambda x: x["time"]))
    }
    rounds = sorted(ordered, key=lambda r: ordered[r]["time"])
    current = find(e["slots"], completed["slot"])["round"]
    index = rounds.index(current)
    if index + 1 >= len(rounds):
        return
    target = rounds[index + 1]
    if not ordered[target]["knockout"]:
        return

    def rnd(m):
        return find(e["slots"], m["slot"])["round"]

    if any(rnd(m) == target for m in e["matches"]):
        return
    played = [m for m in e["matches"] if rnd(m) == current]
    if any(m["status"] != "Scored" or m.get("meetingActive") for m in played):
        return
    if ordered[current]["knockout"]:
        ranks = standings(e, current)
        eligible = []
        for m in played:
            sides = [r for r in ranks if r["id"] in m["teams"]]
            if len(sides) > 1 and all(
                sides[0][k] == sides[1][k] for k in ("points", e["tie"])
            ):
                raise ValueError("Tied knockout scores. Review " + m["id"])
            eligible.append(sides[0]["id"])
    else:
        if any(
            m["status"] != "Scored"
            for m in e["matches"]
            if rounds.index(rnd(m)) <= index
        ):
            return
        ranks = [r for r in standings(e) if r["played"]]
        n = min(e.get("seeds", 8), len(ranks))
        if n < len(ranks) and all(
            ranks[n - 1][k] == ranks[n][k] for k in ("points", e["tie"])
        ):
            raise ValueError("Tied qualification scores. Review standings.")
        eligible = [r["id"] for r in ranks[:n]]
    check(
        len(eligible) >= 2 and len(eligible) % 2 == 0,
        "Select an even number of eligible knockout teams.",
    )
    start = len(e["matches"])
    generate(e, target, "Bye", len(eligible), eligible)
    for m in e["matches"][start:]:
        for p in members(e, m):
            draft(e, p, "Progression · " + target, e["templates"]["Slot assignment"], m)
    log(e, "Advanced " + str(len(eligible)) + " teams to " + target)


def overview(e):
    warnings = [
        {"text": group[0]["name"] + " · replacement partner needed", "page": "Teams"}
        for key, group in teams(e).items()
        if len(group) == 1
        and group[0]["mode"] == "Pair me"
        and any(key in m["teams"] for m in e["matches"])
    ]
    for s in e["slots"]:
        matches = [m for m in e["matches"] if m["slot"] == s["id"]]
        registered = [
            j
            for j in e["judges"]
            if s["id"] in j["slots"] and (s["knockout"] or not j.get("reserved"))
        ]
        round_slots = sum(t["round"] == s["round"] for t in e["slots"])
        count = sum(len(g) > 1 or g[0]["mode"] == "Solo" for g in teams(e).values())
        if s["knockout"]:
            count = min(count, e.get("seeds", 8))
        demand = (
            len(matches) if matches else (count // 2 + round_slots - 1) // round_slots
        )
        shortage = demand * e["panel"] - len(registered)
        if shortage >= 0 and demand:
            warnings.append(
                {
                    "text": s["round"]
                    + " · "
                    + s["time"].replace("T", " ")
                    + (
                        " · short by " + str(shortage) + " judge(s)"
                        if shortage
                        else " · no spare judges"
                    ),
                    "page": "Judges",
                }
            )
        for m in matches:
            if len(m["judges"]) < e["panel"]:
                warnings.append(
                    {
                        "text": "Missing judge · " + teamname(e, m["teams"][0]),
                        "page": "Live control",
                    }
                )
    maxpoints = sum(r["max"] for r in e["rubric"])
    flags = []
    for m in e["matches"]:
        for k in m["teams"]:
            rows = [s["scores"][k] for s in m["sheets"].values()]
            values = [sum(r["values"]) - r.get("deduction", 0) for r in rows]
            if values and (
                max(values) - min(values) > 0.2 * maxpoints or min(values) == 0
            ):
                flags.append(
                    teamname(e, k)
                    + " · "
                    + find(e["slots"], m["slot"])["round"]
                    + " · review scores "
                    + ", ".join(map(str, values))
                )
    return dict(warnings=warnings, flags=flags)


def history(e):
    scores = [r["points"] for r in standings(e) if r["played"]]
    return dict(
        name=e["name"],
        date=e["start"],
        registrations=len(e["people"]),
        institutions=len({p["uni"] for p in e["people"]}),
        matches=len(e["matches"]),
        scored=sum(m["status"] == "Scored" for m in e["matches"]),
        average=round(mean(scores), 1) if scores else None,
    )
