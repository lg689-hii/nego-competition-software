"""Competition stage, upcoming milestones and organiser notices, shown on dashboards."""

import re
from datetime import datetime, timedelta
from secrets import randbelow
from zoneinfo import ZoneInfo

from draw import check, find, teamname, uid
from events import now

KINDS = ("Update", "Delay", "Urgent")
AUDIENCES = ("Everyone", "Competitors", "Judges", "Organisers")
ROLES = ("Competitor", "Judge", "Organiser")
# Crockford-style alphabet without 0/O, 1/I/L and U, so codes read well aloud.
ALPHABET = "23456789ABCDEFGHJKMNPQRSTVWXYZ"


def instant(e, local):
    """An ISO instant with offset, so browsers can show countdowns."""
    t = datetime.fromisoformat(local)
    return t.replace(tzinfo=ZoneInfo(e["zone"])).isoformat()


def finish(s):
    return (
        datetime.fromisoformat(s["time"]) + timedelta(minutes=s["minutes"])
    ).strftime("%Y-%m-%dT%H:%M")


def rounds(e):
    """Rounds in order of their first slot, with their time window."""
    out = {}
    for s in sorted(e["slots"], key=lambda x: x["time"]):
        r = out.setdefault(s["round"], {"round": s["round"], "start": s["time"]})
        r["end"] = max(r.get("end", ""), finish(s))
    return list(out.values())


def stage(e):
    current = now(e)
    order = rounds(e)
    for r in order:
        if r["start"] <= current < r["end"]:
            return r["round"] + " in progress"
    pending = any(r["start"] > current for r in order)
    if e["published"] and not pending:
        return "Results published"
    if current[:10] > e["end"]:
        return "Completed"
    if order and current >= order[0]["start"]:
        return "Between rounds" if pending else "Awaiting results"
    if e["matches"]:
        return "Draw released"
    if e["cutoff"] and current >= e["cutoff"]:
        return "Registration closed"
    return "Registration open" if e["open"] else "Preparing"


def milestones(e, role):
    """Dated events one role may see. Brief names stay private, and only judges and
    staff learn that judge-only material exists."""
    items = []
    if e["cutoff"]:
        items.append(("Registration closes", e["cutoff"], "registration"))
    releases = {
        (b["round"], b["release"][:16])
        for b in e["briefs"]
        if b["side"] != "Judge only" or role in ("Organiser", "Helper", "Judge")
    }
    for round_name, release in sorted(releases, key=lambda x: x[1]):
        items.append(("Brief release · " + round_name, release, "brief"))
    for r in rounds(e):
        items.append((r["round"] + " begins", r["start"], "round"))
    if not e["slots"]:
        items.append(("Competition begins", e["start"] + "T09:00", "round"))
    current = now(e)
    return [
        {
            "title": title,
            "time": t,
            "at": instant(e, t),
            "kind": kind,
            "done": t <= current,
        }
        for title, t, kind in sorted(items, key=lambda x: x[1])
    ]


def visible(e, role):
    """Notices for one role, newest first."""
    audience = {
        "Organiser": AUDIENCES,
        "Helper": AUDIENCES,
        "Competitor": ("Everyone", "Competitors"),
        "Judge": ("Everyone", "Judges"),
        "Sponsor": ("Everyone",),
    }.get(role, ())
    return [n for n in e.get("notices", []) if n["audience"] in audience]


def announce(e, a, author):
    title = str(a.get("title", "")).strip()
    body = str(a.get("body", "")).strip()
    check(0 < len(title) <= 120, "Enter a title of up to 120 characters.")
    check(len(body) <= 2000, "Keep the message under 2,000 characters.")
    check(a.get("kind", "Update") in KINDS, "Choose Update, Delay or Urgent.")
    check(a.get("audience", "Everyone") in AUDIENCES, "Choose who should see it.")
    notice = {
        "id": uid(),
        "time": now(e),
        "at": instant(e, now(e)),
        "title": title,
        "body": body,
        "kind": a.get("kind", "Update"),
        "audience": a.get("audience", "Everyone"),
        "author": author,
    }
    e.setdefault("notices", []).insert(0, notice)
    del e["notices"][200:]
    return notice


def code():
    raw = "".join(ALPHABET[randbelow(len(ALPHABET))] for _ in range(8))
    return raw[:4] + "-" + raw[4:]


def normal(value):
    return re.sub(r"[^A-Z0-9]", "", str(value).upper())


def invites(e):
    """One shareable code per role, created on first use."""
    rows = e.setdefault("invites", {})
    for role in ROLES:
        rows.setdefault(role, code())
    return rows


def role_for(e, value):
    return next(
        (r for r, c in e.get("invites", {}).items() if normal(c) == normal(value)),
        None,
    )


def rotate(e, role):
    check(role in ROLES, "Unknown invite role.")
    invites(e)[role] = code()


def summary(e, role, person=None):
    """What a dashboard card shows for one member."""
    current = now(e)
    out = {
        k: e[k] for k in ["id", "name", "org", "format", "mode", "start", "end", "zone"]
    }
    out.update(
        role=role,
        stage=stage(e),
        current=current,
        milestones=milestones(e, role),
        notices=visible(e, role)[:20],
    )
    if person and role in ("Competitor", "Judge"):
        from actions import assigned

        rows = []
        for m in assigned(e, person):
            s = find(e["slots"], m["slot"])
            rows.append(
                {
                    "round": s["round"],
                    "time": s["time"],
                    "at": instant(e, s["time"]),
                    "minutes": s["minutes"],
                    "room": m["room"],
                    "status": m["status"],
                    "teams": [teamname(e, k) for k in m["teams"]],
                }
            )
        out["matches"] = sorted(rows, key=lambda x: x["time"])
        out["needsAvailability"] = bool(e["slots"] and not person["slots"])
    return out
