from datetime import UTC, datetime, timedelta
from secrets import token_urlsafe
from zoneinfo import ZoneInfo

from draw import find, teams, uid


def now(e):
    return datetime.now(ZoneInfo(e["zone"])).strftime("%Y-%m-%dT%H:%M")


def access():
    return token_urlsafe(32)


def log(e, text):
    e["activity"].insert(0, {"time": now(e), "text": text})


def event(name, sample=False):
    today = datetime.now().date()
    start = today + timedelta(days=19)
    start += timedelta(days=(5 - start.weekday()) % 7)

    def date(days):
        return str(start + timedelta(days=days))

    e = {
        "name": name,
        "sample": sample,
        "org": "Cambridge Law Society" if sample else "My society",
        "location": "Cambridge, UK" if sample else "",
        "sponsor": "",
        "format": "Negotiation",
        "mode": "Hybrid" if sample else "Online",
        "size": 2,
        "zone": "Europe/London",
        "open": True,
        "start": date(0),
        "end": date(1),
        "cutoff": "",
        "deadline": "",
        "retention": 12,
        "signature": "Competitions Team",
        "public": access(),
        "links": [],
        "people": [],
        "judges": [],
        "matches": [],
        "slots": [],
        "briefs": [],
        "activity": [],
        "tasks": [],
        "drafts": [],
        "sent": [],
        "panel": 1,
        "tie": "first",
        "feedback": True,
        "published": False,
        "rooms": [],
        "scheduled": [],
        "templates": {
            "Slot assignment": "Hi {first_name},\n\nYour match is scheduled for {slot}.\nJoin on Negotiate!: {meeting_link}\nVenue: {venue}\nJudges: {judge_names}\n{if:partner}Your partner is {partner_name} ({partner_email}).{end}\nYour pack: {link}",
            "Judge invitation": "Hi {first_name},\n\nPlease confirm your availability to judge {event}: {link}",
            "Reminder": "Hi {first_name},\n\nA reminder about {event} at {slot}. Please check your pack: {link}",
            "Results": "Hi {first_name},\n\nResults are available for {event}. View them here: {link}",
        },
        "rubric": [
            {
                "part": "Strategy",
                "name": "Preparation",
                "max": 10,
                "description": "1–3 developing, 4–7 effective, 8–10 exceptional",
            },
            {
                "part": "Strategy",
                "name": "Negotiation technique",
                "max": 15,
                "description": "",
            },
            {"part": "Delivery", "name": "Communication", "max": 8, "description": ""},
            {"part": "Delivery", "name": "Teamwork", "max": 8, "description": ""},
        ],
    }
    if not sample:
        return e
    for i, (r, h) in enumerate(
        [
            ("Preliminary round 1", "09:00"),
            ("Preliminary round 1", "11:30"),
            ("Preliminary round 2", "14:00"),
            ("Preliminary round 2", "16:00"),
            ("Quarter-finals", "09:00"),
            ("Semi-finals", "11:30"),
            ("Final", "14:00"),
        ]
    ):
        e["slots"].append(
            {
                "id": uid(),
                "round": r,
                "time": date(int(i >= 4)) + "T" + h,
                "minutes": 90,
                "knockout": i >= 4,
            }
        )
    ids = [s["id"] for s in e["slots"]]
    first = [
        "Amelia",
        "Oliver",
        "Isla",
        "Noah",
        "Maya",
        "Leo",
        "Sofia",
        "James",
        "Chloe",
        "Ethan",
        "Ava",
        "Lucas",
        "Grace",
        "Finn",
        "Lily",
        "Louis",
    ]
    last = ["Chen", "Patel", "Campbell", "Davis"]
    for i in range(64):
        if i % 2 == 0:
            key = uid()
        e["people"].append(
            {
                "id": uid(),
                "token": access(),
                "name": first[i % 16] + " " + last[i // 16],
                "email": f"student{i}@example.com",
                "uni": ["Cambridge", "Oxford", "King’s College London", "UCL"][i // 16],
                "college": "",
                "experience": ["Novice", "Experienced"][i % 2],
                "mode": "Team",
                "partner": f"student{i ^ 1}@example.com",
                "team": key,
                "slots": ids,
                "created": str(
                    today
                    - timedelta(
                        days=next(
                            j
                            for j, k in enumerate(
                                [8, 10, 19, 21, 34, 36, 39, 50, 53, 64]
                            )
                            if 63 - i < k
                        )
                    )
                ),
            }
        )
    for i, judge_name in enumerate(
        [
            "Emily Zhang",
            "Sam Taylor",
            "Priya Shah",
            "Daniel Kim",
            "Elena Rossi",
            "Alex Baker",
            "Lucas Wood",
            "Jade Li",
            "Leo James",
            "Lisa Green",
            "George Smith",
            "Jess Moore",
        ]
    ):
        e["judges"].append(
            {
                "id": uid(),
                "name": judge_name,
                "token": access(),
                "email": f"judge{i}@example.com",
                "uni": "",
                "college": "",
                "type": ["Practitioner", "Student", "External"][i % 3],
                "slots": ids,
                "created": str(
                    today
                    - timedelta(
                        days=next(
                            j for j, k in enumerate([2, 3, 7, 8, 11, 12]) if 11 - i < k
                        )
                    )
                ),
            }
        )
    keys = list(teams(e))
    for i in range(16):
        e["matches"].append(
            {
                "id": uid(),
                "teams": [keys[i], keys[16 + i]],
                "judges": [e["judges"][i % 8]["id"]],
                "slot": ids[i // 8],
                "created": str(today - timedelta(days=(15 - i) // 3)),
                "room": "Room " + str(1 + i % 8),
                "status": "Scheduled",
                "incidents": [],
                "sheets": {},
            }
        )
    for title, d, owner, priority in [
        ("Confirm judge availability", 0, "SJ", "High"),
        ("Review team registrations", 1, "AL", "High"),
        ("Finalise preliminary draw", 3, "MK", "Medium"),
        ("Upload confidential briefs", 4, "SJ", "Medium"),
        ("Send welcome emails", 5, "AL", "Low"),
        ("Book competition rooms", -1, "MK", "Low"),
    ]:
        e["tasks"].append(
            {
                "id": uid(),
                "title": title,
                "date": str(today + timedelta(days=d)),
                "owner": owner,
                "priority": priority,
                "done": d < 0,
            }
        )
    log(e, "Preliminary round 1 scheduled")
    return e


def members(e, m):
    return [p for p in e["people"] if p["team"] in m["teams"]] + [
        find(e["judges"], j) for j in m["judges"]
    ]


def match_for(e, p):
    return next(
        (
            m
            for m in sorted(
                e["matches"], key=lambda x: find(e["slots"], x["slot"])["time"]
            )
            if p in members(e, m) and m["status"] != "Scored"
        ),
        None,
    )


def draft(e, p, subject, body, match=None):
    if match is None:
        match = match_for(e, p)
    e["drafts"].append(
        {
            "id": uid(),
            "person": p["id"],
            "subject": subject,
            "body": body,
            "match": match and match["id"],
        }
    )


def render(e, d, base):
    import re

    p = find(e["people"] + e["judges"], d["person"])
    partner = next(
        (x for x in e["people"] if x != p and x["team"] == p.get("team")), {}
    )
    m = next((x for x in e["matches"] if x["id"] == d.get("match")), None)
    s = find(e["slots"], m["slot"]) if m else {}
    brief = next((b for b in e["briefs"] if m and sees_brief(b, m, p, s)), {})
    values = {
        "register": base + "/#" + e["public"],
        "first_name": p["name"].split()[0],
        "event": e["name"],
        "partner_name": partner.get("name", ""),
        "partner_email": partner.get("email", ""),
        "slot": (s["time"].replace("T", " ") + " " + e["zone"]) if s else "",
        "brief_release": brief.get("release", ""),
        "meeting_link": base.rstrip("/") + "/?meeting=" + m["id"] + "#" + p["token"]
        if m and not d.get("invite")
        else "",
        "venue": m["room"] if m else "",
        "judge_names": ", ".join(find(e["judges"], j)["name"] for j in m["judges"])
        if m
        else "",
        "link": base + "/#" + p["token"],
    }
    flags = {
        "partner": bool(partner),
        "solo": p.get("mode") == "Pair me",
        "judge": p in e["judges"],
    }
    if s:
        flags[datetime.fromisoformat(s["time"]).strftime("%A").lower()] = True

    def merge(text):
        text = re.sub(
            r"{if:(\w+)}(.*?){end}",
            lambda a: a[2] if flags.get(a[1]) else "",
            text,
            flags=re.DOTALL,
        )
        return re.sub(r"{(\w+)}", lambda a: values.get(a[1], a[0]), text)

    return {
        "id": d["id"],
        "slot": values["slot"],
        "email": d.get("invite", p["email"]),
        "subject": merge(d["subject"]),
        "body": merge(d["body"]) + "\n\n" + e["signature"],
        "match": m and m["id"],
    }


def sees_brief(b, m, p, s):
    if b["round"] != s.get("round") or (b.get("slot") and b["slot"] != m["slot"]):
        return False
    if p["id"] in m["judges"]:
        return True
    return p.get("team") in m["teams"] and b["side"] in (
        "General",
        "ABC"[m["teams"].index(p["team"])],
    )


def reminders(e):
    def once(key, people, title, body, m=None):
        if key not in e["scheduled"]:
            for p in people:
                draft(e, p, title, body, m)
            e["scheduled"].append(key)

    current = now(e)
    for p in e["people"]:
        if (
            e["deadline"]
            and current >= e["deadline"]
            and p["mode"] == "Team"
            and len(teams(e)[p["team"]]) == 1
        ):
            if "partner" + p["id"] not in e["scheduled"] and p.get("partner"):
                draft(
                    e,
                    p,
                    "Partner confirmation pending",
                    "Please complete your registration: {register}",
                )
                e["drafts"][-1]["invite"] = p["partner"]
            once(
                "partner" + p["id"],
                [p],
                "Partner confirmation pending",
                "Please follow up with your partner. {link}",
            )
    for m in e["matches"]:
        s = find(e["slots"], m["slot"])
        for b in e["briefs"]:
            if b["round"] == s["round"] and b["release"] <= current:
                once(
                    m["id"] + b["id"],
                    [p for p in members(e, m) if sees_brief(b, m, p, s)],
                    "Brief released",
                    "Your new material is available at {link}",
                    m,
                )
        hours = (
            datetime.fromisoformat(s["time"]) - datetime.fromisoformat(current)
        ).total_seconds() / 3600
        if 0 < hours <= 24:
            once(
                m["id"] + s["id"] + ("1h" if hours <= 1 else "24h"),
                members(e, m),
                "Match reminder",
                e["templates"].get("Reminder", "{slot} {link}"),
                m,
            )


def calendar(e, m, base=""):
    s = find(e["slots"], m["slot"])
    start = datetime.fromisoformat(s["time"]).replace(tzinfo=ZoneInfo(e["zone"]))

    def utc(t):
        return t.astimezone(UTC).strftime("%Y%m%dT%H%M%SZ")

    def escape(x):
        return (
            x.replace("\\", "\\\\")
            .replace(",", "\\,")
            .replace(";", "\\;")
            .replace("\r", "")
            .replace("\n", "\\n")
        )

    return "\r\n".join(
        [
            "BEGIN:VCALENDAR",
            "VERSION:2.0",
            "PRODID:-//Negotiate!//Competition//EN",
            "BEGIN:VEVENT",
            "UID:" + m["id"] + "@accord",
            "DTSTAMP:" + utc(datetime.now(UTC)),
            "DTSTART:" + utc(start),
            "DTEND:" + utc(start + timedelta(minutes=s["minutes"])),
            "SUMMARY:" + escape(e["name"] + " - " + s["round"]),
            "LOCATION:"
            + escape(
                "Negotiate! video" if not m["room"] else m["room"] + " / Negotiate! video"
            ),
            "DESCRIPTION:Open your private Negotiate! link to join this match.",
            *(["URL:" + base.rstrip("/") + "/?meeting=" + m["id"]] if base else []),
            "END:VEVENT",
            "END:VCALENDAR",
            "",
        ]
    )
