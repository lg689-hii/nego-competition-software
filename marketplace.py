"""Public listings use an explicit projection. No role credentials beyond registration."""

from datetime import date, datetime, timedelta
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from draw import check, uid
from events import now


def configure(e, fields):
    if not fields.get("start"):
        return
    start = date.fromisoformat(fields["start"])
    check(start >= date.today() - timedelta(days=1), "Choose a future start date.")
    fmt = fields.get("format", "Negotiation")
    check(fmt in ("Negotiation", "Moot", "M&A"), "Choose a competition format.")
    zone = fields.get("zone", "Europe/London")
    try:
        ZoneInfo(zone)
    except (ZoneInfoNotFoundError, ValueError):
        raise ValueError("Invalid time zone.")
    e.update(start=str(start), end=str(start), zone=zone, format=fmt)
    e["slots"] = [
        dict(
            id=uid(),
            round="Preliminary round 1",
            time=str(start) + "T10:00",
            minutes=90,
            knockout=False,
        )
    ]


def card(e):
    if not e.get("listed") or e["sample"] or now(e)[:10] > e["end"]:
        return None
    data = {
        k: e.get(k, "")
        for k in (
            "id",
            "name",
            "org",
            "mode",
            "format",
            "zone",
            "start",
            "end",
            "size",
            "cutoff",
            "location",
            "summary",
            "cohosts",
            "sponsor",
        )
    }
    data["registration"] = (
        e["public"] if e["open"] and (not e["cutoff"] or now(e) < e["cutoff"]) else ""
    )
    return data


def update(e, a):
    check(
        not e["sample"] and (e["owner"].startswith("tenant.") or e.get("managed")),
        "Use a university workspace to list competitions.",
    )
    if not a.get("listed"):
        e["listed"] = False
        return "Removed from the directory"
    summary = str(a.get("summary", "")).strip()
    check(
        10 <= len(summary) <= 650,
        "Describe eligibility and participation in 10 to 650 characters.",
    )
    check(e["end"] >= now(e)[:10], "This event has already ended.")
    check(e["slots"], "Add at least one round slot before listing.")
    check(
        all(e["start"] <= s["time"][:10] <= e["end"] for s in e["slots"]),
        "Match the competition dates to the round slots first.",
    )
    check(e["name"].strip() and e["org"].strip(), "Add an event name and organisation.")
    if "open" in a:
        check(
            not a["open"] or not e["cutoff"] or e["cutoff"] > now(e),
            "Update the registration cut-off before opening.",
        )
        e["open"] = bool(a["open"])
    e.update(summary=summary, listed=True)
    return "Competition listed in the directory"


def shift_template(source, target, start):
    first = date.fromisoformat(source["start"])
    offset = date.fromisoformat(start) - first
    target["start"] = start
    target["end"] = str(date.fromisoformat(source["end"]) + offset)
    for k in ("deadline", "cutoff"):
        if source[k]:
            target[k] = (datetime.fromisoformat(source[k]) + offset).isoformat(
                timespec="minutes"
            )
    target["slots"] = [
        dict(
            s,
            id=uid(),
            time=(datetime.fromisoformat(s["time"]) + offset).isoformat(
                timespec="minutes"
            ),
        )
        for s in source["slots"]
    ]
