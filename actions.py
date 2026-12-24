import re
from datetime import datetime
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

import timeline
from automation import on_withdrawal, re_pair
from draw import available, check, find, generate, norm, overlap, pair, same, teams, uid
from events import access, draft, log, members, now


def assigned(e, p):
    return [m for m in e["matches"] if p in members(e, m)]


def register(e, a, judge, role, who, invited=False):
    """invited: the email was verified and an invite code accepted, so registration
    may proceed while the public form is closed, until the event ends."""
    staff = role in ["Organiser", "Helper"]
    rows = e["judges" if judge else "people"]
    email = norm(a["email"])
    check(
        re.fullmatch(r"[^\s@]+@[^\s@]+\.[^\s@]+", email) and a["name"].strip(),
        "Enter a name and a valid email address.",
    )
    old = next(
        (
            x
            for x in rows
            if x["email"] == email or (not judge and same(x, a, "student"))
        ),
        None,
    )
    if not staff:
        check(
            not judge
            and now(e)[:10] <= e["end"]
            and (invited or (e["open"] and (not e["cutoff"] or now(e) < e["cutoff"]))),
            "Registration closed.",
        )
        check(
            not old,
            "Already registered. Use your personal link or contact the organiser.",
        )
    fields = "name uni college student year experience dietary accessibility consent mode partner slots type conflicts reserved pool"
    p = {k: a[k] for k in fields.split() if k in a}
    p.update(email=email, id=uid(), token=access(), created=now(e)[:10])
    p.setdefault("slots", [])
    check(isinstance(p["slots"], list), "Select availability from the list.")
    check(
        all(
            isinstance(value, str) and len(value) <= 1000
            for k, value in p.items()
            if k not in ("slots", "reserved", "consent", "pool")
        ),
        "Invalid profile field.",
    )
    for sid in p["slots"]:
        find(e["slots"], sid)
    if not judge:
        check(p.get("uni", "").strip(), "University required.")
        p.setdefault("mode", "Pair me")
        p["team"] = uid()
        check(
            p["mode"] in ["Team", "Pair me", "Solo"],
            "Participation must be Team, Pair me or Solo.",
        )
        if e["size"] == 1:
            p["mode"] = "Solo"
        if p["mode"] == "Team":
            partner = norm(p.get("partner"))
            check(partner and partner != email, "Enter a different partner email.")
            other = next(
                (
                    q
                    for q in rows
                    if q["email"] == partner
                    and norm(q.get("partner")) == email
                    and q["mode"] == "Team"
                ),
                None,
            )
            if other:
                p["team"] = other["team"]
                e["drafts"] = [d for d in e["drafts"] if d.get("invite") != email]
            else:
                check(
                    re.fullmatch(r"[^\s@]+@[^\s@]+\.[^\s@]+", partner),
                    "Invalid partner email.",
                )
    diff = ""
    if old:
        check(
            not any(
                q != old and (q["email"] == email or same(q, p, "student"))
                for q in rows
            ),
            "Email and student ID belong to different people.",
        )
        diff = ", ".join(
            f"{k}: {old.get(k, '—')} → {v}"
            for k, v in p.items()
            if k not in ["token", "id", "team", "created"] and v != old.get(k)
        )
        p.update(id=old["id"], token=old["token"], created=old["created"])
        check(
            not assigned(e, old)
            or (
                old["email"] == email
                and (
                    judge
                    or old["mode"] == p["mode"]
                    and old.get("partner") == p.get("partner")
                )
            ),
            "Clear the draw before changing an assigned team.",
        )
        if (
            not judge
            and old["mode"] == p["mode"]
            and old.get("partner") == p.get("partner")
        ):
            p["team"] = old["team"]
        rows.remove(old)
    if old:
        e["drafts"] = [
            d for d in e["drafts"] if not (d["person"] == p["id"] and d.get("invite"))
        ]
        if old["email"] != p["email"]:
            p["token"] = access()
    rows.append(p)
    if not judge:
        check(len(teams(e)[p["team"]]) <= e["size"], "Team is full.")
        draft(
            e,
            p,
            "Registration confirmation",
            "Welcome to {event}, {first_name}. Manage your availability: {link}",
        )
        if p["mode"] == "Team" and len(teams(e)[p["team"]]) == 1:
            draft(
                e,
                p,
                "Partner invitation",
                "Please confirm your place with "
                + p["name"]
                + " in {event}: {register}",
            )
            e["drafts"][-1]["invite"] = partner
    else:
        draft(
            e, p, "Judge invitation", e["templates"].get("Judge invitation", "{link}")
        )
    if old:
        log(e, "Duplicate updated: " + p["name"] + " · " + diff)
    return (
        ("Updated duplicate · " + diff)
        if old
        else "Saved. Invitation or confirmation added to drafts."
    )


def score(e, a, m, role, who):
    j = a["judge"]
    check(
        j in m["judges"] and (role == "Organiser" or who == j),
        "Only the assigned judge may submit.",
    )
    check(j not in m["sheets"] or role == "Organiser", "Already submitted.")
    scores = {}
    for k in m["teams"]:
        row = a["scores"][k]
        values = row["values"]
        check(
            len(values) == len(e["rubric"])
            and all(
                type(v) in (float, int) and 0 <= v <= r["max"]
                for v, r in zip(values, e["rubric"])
            ),
            "Complete all scores within range.",
        )
        check(not e["feedback"] or row["feedback"].strip(), "Feedback required.")
        check(0 <= row.get("deduction", 0) <= sum(values), "Invalid deduction.")
        scores[k] = row
    m["sheets"][j] = {"scores": scores, "notes": a.get("notes", "")}
    m["status"] = "Scored" if len(m["sheets"]) == len(m["judges"]) else "Done"


def act(e, a, role, who):
    op = a["op"]
    admin = role == "Organiser"
    allowed = {
        "Helper": ["register", "judge", "task", "status", "incident"],
        "Registration": ["register"],
        "Competitor": ["availability", "withdraw", "choice"],
        "Judge": ["availability", "checkin", "score", "incident"],
    }
    check(admin or op in allowed.get(role, []), "Permission denied.")
    key = a.get("id")
    msg = "Saved"
    if op == "settings":
        for k in [
            "name",
            "org",
            "location",
            "sponsor",
            "format",
            "mode",
            "size",
            "zone",
            "open",
            "start",
            "end",
            "cutoff",
            "deadline",
            "retention",
            "signature",
            "panel",
            "tie",
            "feedback",
            "seeds",
            "autoAdvance",
            "cohosts",
            "brand",
            "accent",
            "welcome",
        ]:
            if k in a:
                e[k] = a[k]
        for field in (
            "name",
            "org",
            "location",
            "sponsor",
            "cohosts",
            "brand",
            "welcome",
            "mode",
            "format",
            "zone",
            "cutoff",
            "deadline",
        ):
            check(
                isinstance(e.get(field, ""), str)
                and len(e.get(field, "")) <= (1500 if field == "welcome" else 180),
                "Invalid text for " + field + ".",
            )
        check(
            e["format"] in ("Negotiation", "Moot", "M&A")
            and e["mode"] in ("In person", "Online", "Hybrid"),
            "Choose a format and venue type.",
        )
        check(e.get("seeds", 8) in [2, 4, 8, 16, 32, 64], "Invalid seed count.")
        check(
            re.fullmatch(r"#[a-fA-F0-9]{6}", e.get("accent", "#6b4be5")),
            "Invalid brand colour.",
        )
        try:
            ZoneInfo(e["zone"])
        except (ValueError, ZoneInfoNotFoundError):
            raise ValueError("Use an IANA time zone such as Europe/London.")
        datetime.fromisoformat(e["start"])
        datetime.fromisoformat(e["end"])
        check(
            e["start"] <= e["end"]
            and e["size"] in [1, 2, 3]
            and e["panel"] in [1, 2]
            and 1 <= e["retention"] <= 120,
            "Check dates, team size, panel and retention.",
        )
        check(
            all(len(g) <= e["size"] for g in teams(e).values()),
            "Existing team exceeds this size.",
        )
        check(
            all(len(m["judges"]) == e["panel"] for m in e["matches"]),
            "Clear existing draws before changing panel size.",
        )
    elif op == "link":
        check(a["role"] in ["Organiser", "Helper", "Sponsor"], "Invalid role.")
        e["links"].append(
            {"id": uid(), "name": a["name"], "role": a["role"], "token": access()}
        )
    elif op == "revoke":
        old = find(e["links"], key)
        e["links"].remove(old)
        if old["role"] == "Organiser":
            # Otherwise they could rejoin with the code they already know.
            timeline.rotate(e, "Organiser")
            msg = "Access revoked. The co-organiser invite code was replaced."
    elif op == "registrationStage":
        check(a["stage"] in ["New", "Review", "Confirmed"], "Unknown stage.")
        find(e["people"], key)["stage"] = a["stage"]
    elif op == "task":
        t = find(e["tasks"], key) if key else {"id": uid(), "done": False}
        t.update(
            {
                k: a[k]
                for k in ["title", "owner", "priority", "date", "done", "stage"]
                if k in a
            }
        )
        if not key:
            e["tasks"].append(t)
        if a.get("remove"):
            e["tasks"].remove(t)
    elif op in ["register", "judge"]:
        msg = register(e, a, op == "judge", role, who)
    elif op == "room":
        check(
            a["capacity"] > 0 and not any(same(x, a, "name") for x in e["rooms"]),
            "Enter a unique room and a positive capacity.",
        )
        e["rooms"].append(
            {
                "id": uid(),
                "name": a["name"],
                "venue": a["venue"],
                "capacity": a["capacity"],
            }
        )
    elif op == "csv":
        from exchange import import_rows

        msg = import_rows(e, a["kind"], a["rows"])
    elif op == "import":
        for row in a["rows"]:
            register(e, row, False, role, who)
        msg = f"Imported {len(a['rows'])} rows. See activity for duplicates."
    elif op in ["availability", "withdraw", "choice", "checkin"]:
        p = find(e["people"] + e["judges"], key if admin else who)
        if op == "availability":
            check(
                admin or role == "Judge" or not e["cutoff"] or now(e) < e["cutoff"],
                "Availability locked.",
            )
            check(
                isinstance(a["slots"], list)
                and all(find(e["slots"], x) for x in a["slots"]),
                "Invalid availability.",
            )
            p["slots"] = a["slots"]
        elif op == "checkin":
            p["checked"] = True
        else:
            check(
                not any(m["sheets"] for m in assigned(e, p)),
                "Cannot change a scored team.",
            )
            if op == "choice":
                check(
                    len(teams(e)[p["team"]]) == 1 and a["mode"] in ["Pair me", "Solo"],
                    "Only unpaired entrants can choose.",
                )
                p["mode"] = a["mode"]
                re_pair(e, p)
            else:
                for m in assigned(e, p):
                    on_withdrawal(e, m, p)
                if p in e["people"]:
                    e["people"].remove(p)
                    for other in (
                        teams(e)[p["team"]] if len(teams(e)[p["team"]]) == 1 else []
                    ):
                        other["mode"] = "Pair me"
                        other["partner"] = ""
                        if re_pair(e, other):
                            continue
                        draft(
                            e,
                            other,
                            "Partner withdrew",
                            "Choose to re-pair or go solo at {link}",
                        )
                else:
                    e["judges"].remove(p)
                e["drafts"] = [d for d in e["drafts"] if d["person"] != p["id"]]
    elif op in ["pair", "override"]:
        if op == "pair":
            paired = pair(e, a.get("avoid"))
        else:
            p = find(e["people"], key)
            check(not assigned(e, p), "Clear affected draws before regrouping.")
            dest = a["team"] or uid()
            group = teams(e)[dest]
            check(
                len(group) < e["size"] and all(not assigned(e, x) for x in group),
                "Team full or scheduled.",
            )
            check(
                not group or set(p["slots"]).intersection(*(x["slots"] for x in group)),
                "No common availability.",
            )
            p.update(team=dest, mode="Team" if group else a.get("mode", "Solo"))
            paired = group + [p]
        for p in paired:
            draft(
                e,
                p,
                "Team update",
                "Hi {first_name}, your team has changed. {if:partner}Partner: {partner_name}.{end} {link}",
            )
        msg = f"{len(paired)} participants updated"
    elif op == "slot":
        if key:
            slot = find(e["slots"], key)
            check(not any(m["slot"] == key for m in e["matches"]), "Clear draw first.")
            check(
                not any(key in p["slots"] for p in e["people"] + e["judges"]),
                "Availability has already been submitted for this slot. Add a new slot instead.",
            )
            check(
                not any(
                    b.get("slot") == key or b.get("round") == slot["round"]
                    for b in e["briefs"]
                ),
                "A brief is linked to this round. Add another slot instead.",
            )
            e["slots"].remove(slot)
        s = {k: a[k] for k in ["round", "time", "minutes", "knockout"]}
        datetime.fromisoformat(s["time"])
        check(
            0 < s["minutes"] <= 1440
            and all(
                t["knockout"] == s["knockout"]
                for t in e["slots"]
                if t["round"] == s["round"]
            ),
            "Check duration and round type.",
        )
        check(
            s["round"].strip()
            and not any(
                t["time"] == s["time"] and t["round"] == s["round"] for t in e["slots"]
            ),
            "Enter a unique round and time.",
        )
        e["slots"].append(dict(s, id=key or uid()))
        e["slots"].sort(key=lambda s: s["time"])
    elif op == "deleteSlot":
        check(not any(m["slot"] == key for m in e["matches"]), "Clear draw first.")
        e["slots"].remove(find(e["slots"], key))
        for p in e["people"] + e["judges"]:
            p["slots"] = [x for x in p["slots"] if x != key]
    elif op == "generate":
        before = len(e["matches"])
        msg = generate(e, a["round"], a["odd"], int(a["limit"]))
        for m in e["matches"][before:]:
            for room in sorted(e["rooms"], key=lambda x: x["capacity"]):
                name = room["name"] + " · " + room["venue"]
                if room["capacity"] >= len(members(e, m)) and not any(
                    x["room"] == name
                    and overlap(
                        find(e["slots"], x["slot"]), find(e["slots"], m["slot"])
                    )
                    for x in e["matches"]
                ):
                    m["room"] = name
                    break
            for p in members(e, m):
                draft(e, p, "Match assignment", e["templates"]["Slot assignment"], m)
    elif op == "clear":
        for m in list(e["matches"]):
            if find(e["slots"], m["slot"])["round"] == a["round"]:
                check(not m["sheets"], "Scored rounds cannot be cleared.")
                e["matches"].remove(m)
    elif op in ["move", "score", "notice", "status", "incident", "chase"]:
        m = find(e["matches"], key)
        if op == "move":
            check(not m["sheets"], "Scores already entered.")
            s = find(e["slots"], a["slot"])
            check(
                find(e["slots"], m["slot"])["round"] == s["round"],
                "Choose a slot in this round.",
            )
            pool = available(e, m["teams"], s, key)
            judges = (
                a.get("judges")
                or sorted(pool, key=lambda j: j not in m["judges"])[: e["panel"]]
            )
            check(
                len(set(judges)) == len(judges) == e["panel"]
                and set(judges) <= set(pool),
                "Unavailable or conflicting panel.",
            )
            room = a.get("room", m["room"] if s["id"] == m["slot"] else "")
            for physical in e["rooms"]:
                if room == physical["name"] + " · " + physical["venue"]:
                    check(
                        len(members(e, m)) <= physical["capacity"],
                        "Room too small for competitors and judges.",
                    )
            check(
                not room
                or not any(
                    x != m
                    and same(x, {"room": room}, "room")
                    and overlap(s, find(e["slots"], x["slot"]))
                    for x in e["matches"]
                ),
                "Room occupied.",
            )
            removed = set(m["judges"]) - set(judges)
            m.update(judges=judges)
            for old in removed:
                draft(
                    e,
                    find(e["judges"], old),
                    "Assignment cancelled",
                    "You are no longer judging this match. Check your updated pack: {link}",
                )
            m.update(slot=s["id"], room=room, judges=judges)
            m["incidents"] = [
                x for x in m["incidents"] if not x.startswith("No eligible cover")
            ]
            op = "notice"
        if op == "score":
            score(e, a, m, role, who)
        elif op == "status":
            check(
                not m["sheets"] and a["status"] in ["Scheduled", "Live", "Done"],
                "Invalid status.",
            )
            m["status"] = a["status"]
            if a["status"] != "Live":
                m["meetingActive"] = False
        elif op == "incident":
            check(role != "Judge" or who in m["judges"], "Not assigned.")
            m["incidents"].append(now(e) + " · " + a["text"])
        elif op in ["notice", "chase"]:
            for p in members(e, m):
                if op == "notice":
                    draft(e, p, "Match update", e["templates"]["Slot assignment"], m)
                elif p["id"] in m["judges"] and p["id"] not in m["sheets"]:
                    draft(
                        e,
                        p,
                        "Missing score sheet",
                        "Please submit your scores for {slot}: {link}",
                        m,
                    )
            msg = "Review notices in Communications"
    elif op == "announce":
        author = next((x["name"] for x in e["links"] if x["id"] == who), "Organiser")
        n = timeline.announce(e, a, author)
        if a.get("email"):
            audience = n["audience"]
            targets = (
                e["people"] if audience in ("Everyone", "Competitors") else []
            ) + (e["judges"] if audience in ("Everyone", "Judges") else [])
            for p in targets:
                draft(e, p, n["title"], n["body"] + "\n\nYour pack: {link}")
            msg = f"Notice posted · {len(targets)} emails drafted for approval"
        else:
            msg = "Notice posted to dashboards"
    elif op == "unannounce":
        e["notices"] = [n for n in e.get("notices", []) if n["id"] != key]
        msg = "Notice removed"
    elif op == "rotateInvite":
        timeline.rotate(e, a["role"])
        msg = (
            "New "
            + a["role"].lower()
            + " invite code created. The old one no longer works."
        )
    elif op == "rubric":
        check(
            not any(m["sheets"] for m in e["matches"]),
            "Rubric locked after scoring starts.",
        )
        check(
            a["rows"] and all(r["name"] and 0 < r["max"] <= 1000 for r in a["rows"]),
            "Add at least one valid criterion.",
        )
        e["rubric"] = a["rows"]
    elif op == "template":
        e["templates"][a["name"]] = a["body"]
    elif op in ["compose", "publish"]:
        if op == "publish":
            e["published"] = True
            for p in e["people"]:
                draft(e, p, "Results published", e["templates"]["Results"])
        else:
            targets = e["people"] if a["audience"] == "Competitors" else e["judges"]
            if a["audience"] not in ["Competitors", "Judges"]:
                targets = [
                    p
                    for m in e["matches"]
                    if m["slot"] == a["audience"]
                    for p in members(e, m)
                ]
            check(targets, "No recipients found.")
            for p in targets:
                m = next(
                    (m for m in assigned(e, p) if m["slot"] == a["audience"]), None
                )
                draft(e, p, a["subject"], a["body"], m)
        msg = "Messages drafted for approval"
    elif op == "discard":
        e["drafts"] = [d for d in e["drafts"] if d["id"] not in a["ids"]]
    else:
        raise ValueError("Unknown action.")
    for m in e["matches"]:
        if op in ["availability", "register", "judge", "import", "choice", "pair"]:
            check(
                set(m["judges"])
                <= set(available(e, m["teams"], find(e["slots"], m["slot"]), m["id"])),
                "Change conflicts with a scheduled match. Move the match first.",
            )
    e["drafts"] = [
        d
        for d in e["drafts"]
        if not d.get("match")
        or any(
            m["id"] == d["match"] and d["person"] in [p["id"] for p in members(e, m)]
            for m in e["matches"]
        )
    ]
    return msg
