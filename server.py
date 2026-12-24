import base64
import io
import json
import os
import secrets
import sqlite3
import threading
import time
from contextlib import asynccontextmanager, contextmanager
from datetime import datetime, timedelta
from pathlib import Path
from urllib.parse import quote, urlsplit

import httpx
from cryptography.fernet import Fernet, InvalidToken
from fastapi import FastAPI, HTTPException, Request, Response
from fastapi.responses import JSONResponse, RedirectResponse
from fastapi.staticfiles import StaticFiles
from reportlab.pdfgen import canvas

import accounts
import automation
import billing
import cloudstore
import marketplace
import providers
import reports
import timeline
from actions import act, assigned, register
from directory import Directory
from draw import available, check, find, norm, standings, teamname, uid
from events import access, calendar, event, log, now, reminders, render, sees_brief

cloud = os.getenv("ACCORD_CLOUD") == "1"
root = Path(os.getenv("ACCORD_DATA", ".accord"))
root.mkdir(mode=0o700, parents=True, exist_ok=True)
if not cloud and not (root / "key").exists():
    (root / "key").write_bytes(Fernet.generate_key())
key_bytes = os.environ["ACCORD_KEY"].encode() if cloud else (root / "key").read_bytes()
cipher = Fernet(key_bytes)
lock = threading.RLock()
routing = None
store_id = None


def directory(c):
    global routing, store_id
    if routing is None or store_id != (cloud, root):
        fresh = Directory(key_bytes)
        for e in all_events(c):
            fresh.update(e)
        routing = fresh
        store_id = (cloud, root)
    return routing


def load_event(c, id):
    if cloud:
        data = cloudstore.fetch("/event/" + id).content
    else:
        row = c.execute("SELECT data FROM events WHERE id=?", (id,)).fetchone()
        data = row[0] if row else None
    if not data:
        raise HTTPException(404, "Competition no longer available.")
    e = json.loads(cipher.decrypt(data))
    check(e["id"] == id, "Unexpected event identifier.")
    return e


def related_events(c, e):
    return [
        e if id == e["id"] else load_event(c, id)
        for id in directory(c).events(e["owner"])
    ]


@contextmanager
def db():
    global routing
    with lock:
        if cloud:
            yield None
            return
        c = sqlite3.connect(root / "events.db")
        try:
            with c:
                c.execute(
                    "CREATE TABLE IF NOT EXISTS events(id TEXT PRIMARY KEY,owner TEXT,data BLOB)"
                )
                c.execute(
                    "CREATE TABLE IF NOT EXISTS files(id TEXT PRIMARY KEY,event TEXT,data BLOB)"
                )
                c.execute(
                    "CREATE TABLE IF NOT EXISTS accounts(id TEXT PRIMARY KEY,data BLOB)"
                )
                yield c
        except Exception:
            if c.total_changes:
                routing = None
            raise
        finally:
            c.close()


def save(c, e):
    data = cipher.encrypt(json.dumps(e).encode())
    if cloud:
        cloudstore.fetch("/event/" + e["id"], "PUT", data)
    else:
        c.execute(
            "INSERT OR REPLACE INTO events VALUES(?,?,?)",
            (e["id"], accounts.digest(key_bytes, e["owner"]), data),
        )
    if routing is not None and store_id == (cloud, root):
        routing.update(e)


def all_events(c):
    if cloud:
        return [
            json.loads(cipher.decrypt(data.encode()))
            for data in cloudstore.fetch("/events").json()
        ]
    return [
        json.loads(cipher.decrypt(row[0]))
        for row in c.execute("SELECT data FROM events")
    ]


def sweep():
    with db() as c:
        for e in all_events(c):
            end = datetime.fromisoformat(e["end"])
            if datetime.fromisoformat(now(e)) > end + timedelta(
                days=30 * e["retention"] + 1
            ):
                if cloud:
                    cloudstore.fetch("/event/" + e["id"], "DELETE")
                    if routing is not None:
                        routing.remove(e["id"])
                    continue
                c.execute("DELETE FROM files WHERE event=?", (e["id"],))
                c.execute("DELETE FROM events WHERE id=?", (e["id"],))
                if routing is not None:
                    routing.remove(e["id"])
            else:
                before = len(e["scheduled"])
                reminders(e)
                if before != len(e["scheduled"]):
                    save(c, e)


@asynccontextmanager
async def lifespan(app):
    stop = threading.Event()

    def worker():
        while not stop.wait(60):
            sweep()

    if cloud:
        yield
        return
    sweep()
    threading.Thread(target=worker, daemon=True).start()
    yield
    stop.set()


app = FastAPI(lifespan=lifespan, docs_url=None, redoc_url=None, openapi_url=None)


@app.middleware("http")
async def guard(request, call_next):
    if request.method == "POST" and request.headers.get("x-accord") != "1":
        return Response(status_code=403)
    r = await call_next(request)
    r.headers["X-Content-Type-Options"] = "nosniff"
    r.headers["Referrer-Policy"] = "no-referrer"
    r.headers["X-Frame-Options"] = "DENY"
    if request.url.path.startswith("/api"):
        r.headers["Cache-Control"] = "no-store"
    return r


def bad(request, err):
    return JSONResponse(
        {"detail": str(err) if isinstance(err, ValueError) else "Invalid input."},
        status_code=400,
    )


for exception in (ValueError, TypeError, KeyError, InvalidToken):
    app.add_exception_handler(exception, bad)


def create(c, name, owner, sample=False):
    e = event(name, sample)
    e.update(id=uid(), owner=owner)
    save(c, e)
    return e


def hosted():
    return bool(
        cloud
        or os.getenv("ACCORD_DEMO") != "1"
        or os.getenv("ACCORD_OWNER")
        or os.getenv("APP_URL", "").startswith("https://")
    )


def identity(c, r):
    if not hasattr(r.state, "owner"):
        r.state.owner = accounts.session(c, cipher, r.cookies.get("accord"))
    return r.state.owner


def context(c, r):
    token = r.headers.get("x-access")
    owner = None if token else identity(c, r)
    index = directory(c)
    if token:
        key = index.resolve(token)
    else:
        ids = index.events(owner)
        key = r.headers.get("x-event") or next(iter(ids), None)
        if key not in ids:
            key = None
    if key:
        e = load_event(c, key)
        if token:
            if token == e["public"]:
                return e, "Registration", ""
            for role, rows in [
                ("Competitor", e["people"]),
                ("Judge", e["judges"]),
                ("", e["links"]),
            ]:
                for p in rows:
                    if token == p["token"]:
                        return e, role or p["role"], p["id"]
        elif owner == e["owner"] and (
            not r.headers.get("x-event") or e["id"] == r.headers.get("x-event")
        ):
            return e, "Organiser", ""
    raise HTTPException(403, "This link has expired or was revoked.")


def base(r):
    return (
        os.getenv("APP_URL")
        or r.headers.get("x-base")
        or r.headers.get("origin")
        or str(r.base_url).rstrip("/")
    )


def allowed(e, b, role, who):
    if role == "Organiser":
        return True
    if role not in ["Judge", "Competitor"] or b["release"] > now(e):
        return False
    p = find(e["people"] + e["judges"], who)
    return any(sees_brief(b, m, p, find(e["slots"], m["slot"])) for m in assigned(e, p))


def view(c, e, role, who, r):
    out = {
        k: e[k]
        for k in [
            "name",
            "org",
            "id",
            "location",
            "mode",
            "format",
            "start",
            "end",
            "zone",
            "size",
            "open",
            "cutoff",
            "slots",
            "retention",
            "sponsor",
        ]
    }
    out.update(role=role, who=who, current=now(e))
    for k in ["brand", "accent", "cohosts", "welcome"]:
        if k in e:
            out[k] = e[k]
    if role == "Registration":
        out["challenge"] = os.getenv("TURNSTILE_SITE_KEY")
        return out
    out.update(
        stage=timeline.stage(e),
        milestones=timeline.milestones(e, role),
        notices=timeline.visible(e, role),
    )
    out.update(
        count=len(e["people"]),
        universities=len({p["uni"] for p in e["people"]}),
        hours=sum(
            find(e["slots"], m["slot"])["minutes"] * len(m["judges"])
            for m in e["matches"]
        )
        / 60,
    )
    if role == "Sponsor":
        if e["published"]:
            out["results"] = standings(e)
        return out
    admin = role == "Organiser"
    if admin:
        out.update(
            {
                k: v
                for k, v in e.items()
                if k not in ["owner", "oauth", "checkout", "billing"]
            }
        )
        out.update(automation.overview(e))
        if not who:
            out["account"] = e["owner"].startswith("tenant.")
            related = related_events(c, e)
            out["history"] = [automation.history(x) for x in related]
            out["plans"] = billing.plans()
            out["pendingCheckout"] = bool(e.get("checkout"))
            plan = billing.current(e, related)
            out["billing"] = {k: v for k, v in plan.items() if k != "customer"}
        out["events"] = (
            [{"id": x["id"], "name": x["name"]} for x in related] if not who else []
        )
        out["drafts"] = [render(e, d, base(r)) for d in e["drafts"]]
        out["providers"] = {
            name: (
                "Connected"
                if name in e.get("oauth", {})
                else "Connect"
                if providers.configured(name)
                else "Not configured"
            )
            for name in providers.PROVIDERS
            if name == "gmail" or name in e.get("oauth", {})
        }
        out["delivery"] = "gmail" in e.get("oauth", {}) or bool(
            os.getenv("APP_URL")
            and os.getenv("RESEND_EVENT_ID") == e["id"]
            and os.getenv("RESEND_API_KEY")
            and os.getenv("MAIL_FROM")
            and os.getenv("MAIL_REPLY_TO")
        )
    elif role == "Helper":
        out.update(
            tasks=e["tasks"],
            people=[
                {k: p[k] for k in ["id", "name", "uni", "team", "mode", "slots"]}
                for p in e["people"]
            ],
            judges=[
                {k: p[k] for k in ["id", "name", "slots", "type"]} for p in e["judges"]
            ],
            matches=[
                {k: v for k, v in m.items() if k not in ("sheets", "agreement")}
                for m in e["matches"]
            ],
        )
        return out
    else:
        p = find(e["people"] + e["judges"], who)
        out.update(
            me={k: v for k, v in p.items() if k != "token"},
            matches=[],
            rubric=e["rubric"],
            feedback=e["feedback"],
        )
        for m in assigned(e, p):
            row = {k: m[k] for k in ["id", "slot", "room", "teams", "status"]}
            row["meetingActive"] = m.get("meetingActive", False)
            row["hasAgreement"] = bool(m.get("agreement", {}).get("text"))
            row["names"] = {k: teamname(e, k) for k in m["teams"]}
            row["panel"] = [find(e["judges"], j)["name"] for j in m["judges"]]
            if role == "Judge":
                row["submitted"] = who in m["sheets"]
            elif e["published"]:
                row["feedback"] = [
                    s["scores"][p["team"]]["feedback"] for s in m["sheets"].values()
                ]
            out["matches"].append(row)
    if admin or e["published"]:
        out["results"] = standings(e)
        out["roundResults"] = {
            s: standings(e, s) for s in {x["round"] for x in e["slots"]}
        }
    out["briefs"] = [
        dict(
            b,
            url="/api/file/"
            + cipher.encrypt(
                json.dumps([e["id"], b["id"], role, who]).encode()
            ).decode(),
        )
        for b in e["briefs"]
        if allowed(e, b, role, who)
    ]
    return out


@app.post("/internal/reminders")
def scheduled_reminders():
    if not cloud:
        raise HTTPException(404)
    sweep()
    return {"ok": True}


@app.get("/api/market")
def market(request: Request):
    with db() as c:
        owner = identity(c, request)
        index = directory(c)
        ids = index.events(owner)
        preferred = request.headers.get("x-event")
        mine = load_event(c, preferred if preferred in ids else ids[0]) if ids else None
        cards = index.public()
        return dict(
            events=sorted(cards, key=lambda x: (x["start"], x["name"])),
            workspace=mine
            and {"id": mine["id"], "org": mine["org"], "sample": mine["sample"]},
            demo=not hosted(),
            legacy=bool(os.getenv("ACCORD_OWNER")),
            recovery=bool(os.getenv("RESEND_API_KEY") and os.getenv("MAIL_FROM")),
            signedIn=bool(accounts.current(c, cipher, request.cookies.get("accord"))),
        )


@app.post("/api/account")
def account(request: Request, response: Response, a: dict):
    with db() as c:
        name = str(a.get("name", "")).strip() or "My competition"
        check(len(name) <= 140, "Competition name is too long.")
        fresh = event(name)
        if a.get("action") == "signup":
            marketplace.configure(fresh, a)
        row = accounts.authenticate(
            c, cipher, key_bytes, a, request, response, hosted()
        )
        if row is None:
            return {"verify": True}
        existing = directory(c).events(row["owner"])
        if existing:
            return {"event": existing[0]}
        fresh.update(id=uid(), owner=row["owner"], org=row["org"], open=False)
        save(c, fresh)
        return {"event": fresh["id"]}


@app.post("/api/login")
def login(response: Response, a: dict):
    secret = os.getenv("ACCORD_OWNER", "")
    if len(secret) < 32 or not secrets.compare_digest(
        secret.encode(), str(a.get("password", "")).encode()
    ):
        raise HTTPException(403, "Invalid workspace key.")
    with db() as c:
        events = all_events(c)
        e = next((x for x in events if x.get("managed")), None)
        if not e:
            e = create(c, "My competition", access())
            e["managed"] = True
            save(c, e)
        response.set_cookie(
            "accord",
            e["owner"],
            httponly=True,
            samesite="lax",
            secure=True,
            max_age=86400,
        )
        return {"event": e["id"]}


@app.post("/api/logout")
def logout(request: Request, response: Response):
    with db() as c:
        accounts.session(c, cipher, request.cookies.get("accord"), revoke=True)
    response.delete_cookie("accord")
    return {"ok": True}


@app.get("/api/state")
def state(request: Request, response: Response):
    with db() as c:
        owner = None if request.headers.get("x-access") else identity(c, request)
        if not request.headers.get("x-access") and not directory(c).events(owner):
            if (
                hosted()
                or request.cookies.get("accord", "").startswith("ws.")
                or request.headers.get("x-workspace")
            ):
                raise HTTPException(
                    401, "Open a private link or sign in as the workspace owner."
                )
            owner = access()
            response.set_cookie(
                "accord",
                owner,
                httponly=True,
                samesite="lax",
                max_age=31536000,
                secure=base(request).startswith("https:"),
            )
            return view(
                c,
                create(c, "Cambridge Negotiation Open", owner, True),
                "Organiser",
                "",
                request,
            )
        e, role, who = context(c, request)
        if role == "Organiser" and set(e.get("invites", {})) != set(timeline.ROLES):
            timeline.invites(e)
            save(c, e)
        return view(c, e, role, who, request)


def signed_in(c, request):
    found = accounts.current(c, cipher, request.cookies.get("accord"))
    if not found:
        raise HTTPException(401, "Sign in with your email to continue.")
    return found


def holder(e, role, address):
    """The record that an account's membership points to, matched by verified email."""
    if role == "Competitor":
        rows = e["people"]
    elif role == "Judge":
        rows = e["judges"]
    else:
        rows = [x for x in e["links"] if x["role"] == "Organiser"]
    return next((p for p in rows if norm(p.get("email", "")) == address), None)


@app.post("/api/auth")
def auth(request: Request, response: Response, a: dict):
    """Passwordless sign-in and registration: every sign-in uses a fresh email code."""
    if not a.get("code"):
        # Sent outside db() so a slow mail provider does not hold up everyone else.
        return accounts.request_code(key_bytes, a, request, hosted())
    with db() as c:
        row = accounts.passwordless(
            c, cipher, key_bytes, a, request, response, hosted()
        )
        return {"account": {"email": row["email"], "name": row.get("name", "")}}


@app.get("/api/me")
def me(request: Request):
    with db() as c:
        _key, row = signed_in(c, request)
        address = row["email"]
        cards = []
        if row.get("owner"):
            for id in directory(c).events(row["owner"]):
                e = load_event(c, id)
                cards.append(
                    dict(
                        timeline.summary(e, "Organiser"),
                        owner=True,
                        status="ready",
                        open={"workspace": id},
                    )
                )
        owned = {x["id"] for x in cards}
        for m in row.get("memberships", []):
            if m["event"] in owned:
                continue
            try:
                e = load_event(c, m["event"])
            except HTTPException:
                continue
            p = holder(e, m["role"], address)
            item = timeline.summary(e, m["role"], p)
            if p:
                item.update(status="ready", open={"token": p["token"]})
            elif m["role"] == "Competitor" and now(e)[:10] <= e["end"]:
                item.update(
                    status="register",
                    registration={
                        "size": e["size"],
                        "retention": e["retention"],
                        "slots": [
                            {k: s[k] for k in ["id", "round", "time", "minutes"]}
                            for s in sorted(e["slots"], key=lambda x: x["time"])
                        ],
                    },
                )
            else:
                item.update(status="removed")
            cards.append(item)
        return {
            "account": {"email": address, "name": row.get("name", "")},
            "competitions": cards,
            "demo": not hosted(),
        }


@app.post("/api/me/join")
def join(request: Request, a: dict):
    with db() as c:
        key, row = signed_in(c, request)
        accounts.limits(accounts.attempts, ("join", key), 10, 900)
        code = str(a.get("code", ""))
        id = directory(c).invited(code) if timeline.normal(code) else None
        check(id, "Invite code not recognised. Check it with your organiser.")
        e = load_event(c, id)
        role = timeline.role_for(e, code)
        check(role, "Invite code not recognised. Check it with your organiser.")
        if id in directory(c).events(row.get("owner")):
            return {"event": id, "role": "Organiser", "name": e["name"]}
        check(now(e)[:10] <= e["end"], "This competition has ended.")
        address = row["email"]
        name = row.get("name") or address.split("@")[0]
        if not holder(e, role, address):
            if role == "Organiser":
                e["links"].append(
                    dict(
                        id=uid(),
                        name=name,
                        role="Organiser",
                        token=access(),
                        email=address,
                    )
                )
            elif role == "Judge":
                e["judges"].append(
                    dict(
                        id=uid(),
                        token=access(),
                        name=name,
                        email=address,
                        uni="",
                        college="",
                        type="External",
                        conflicts="",
                        slots=[],
                        created=now(e)[:10],
                    )
                )
            if role != "Competitor":
                log(e, name + " joined as " + role.lower() + " with an invite code")
                save(c, e)
        rows = row.setdefault("memberships", [])
        if not any(x["event"] == id and x["role"] == role for x in rows):
            rows.append({"event": id, "role": role, "joined": now(e)})
            accounts.write(c, cipher, key, row)
        return {"event": id, "role": role, "name": e["name"]}


@app.post("/api/me/register")
def join_register(request: Request, a: dict):
    with db() as c:
        _key, row = signed_in(c, request)
        check(
            any(
                x["event"] == a.get("event") and x["role"] == "Competitor"
                for x in row.get("memberships", [])
            ),
            "Join with an invite code first.",
        )
        e = load_event(c, a["event"])
        fields = {k: v for k, v in a.items() if k not in ("event", "op", "email")}
        fields["email"] = row["email"]
        fields.setdefault("name", row.get("name", ""))
        msg = register(e, fields, False, "Registration", "", invited=True)
        log(e, "Invited registration · " + fields["name"])
        reminders(e)
        save(c, e)
        return {"message": msg}


@app.post("/api/me/host")
def host(request: Request, response: Response, a: dict):
    with db() as c:
        key, row = signed_in(c, request)
        name = str(a.get("name", "")).strip()
        check(0 < len(name) <= 140, "Enter a competition name up to 140 characters.")
        if not row.get("owner"):
            org = str(a.get("org", "")).strip()
            check(2 <= len(org) <= 120, "Enter your university or society name.")
            row.update(owner="tenant." + access(), org=org)
        fresh = event(name)
        marketplace.configure(fresh, a)
        fresh.update(id=uid(), owner=row["owner"], org=row["org"], open=False)
        timeline.invites(fresh)
        save(c, fresh)
        # Owner sessions are shorter, so issue a fresh cookie for the new role.
        accounts.start(c, cipher, key, row, request, response, hosted())
        return {"event": fresh["id"]}


@app.post("/api/me/profile")
def profile(request: Request, a: dict):
    with db() as c:
        key, row = signed_in(c, request)
        name = str(a.get("name", "")).strip()
        check(0 < len(name) <= 120, "Enter a name of up to 120 characters.")
        row["name"] = name
        accounts.write(c, cipher, key, row)
        return {"account": {"email": row["email"], "name": name}}


@app.post("/api/me/leave")
def leave(request: Request, a: dict):
    with db() as c:
        key, row = signed_in(c, request)
        row["memberships"] = [
            x
            for x in row.get("memberships", [])
            if not (x["event"] == a.get("event") and x["role"] == a.get("role"))
        ]
        accounts.write(c, cipher, key, row)
        return {"ok": True}


@app.post("/api/video/{key}")
def video(request: Request, key: str):
    """Only trusted identity data goes to the room, never the pack credential."""
    with db() as c:
        e, role, who = context(c, request)
        m = find(e["matches"], key)
        if role == "Organiser":
            name = find(e["links"], who)["name"] if who else "Organiser"
            side = "Panel"
        elif role == "Judge" and who in m["judges"]:
            name = find(e["judges"], who)["name"]
            side = "Panel"
        elif (
            role == "Competitor" and (p := find(e["people"], who))["team"] in m["teams"]
        ):
            name = p["name"]
            side = "Team " + "ABC"[m["teams"].index(p["team"])]
        else:
            raise HTTPException(
                403, "This match is private. Use your assigned participant link."
            )
        if m["status"] in ["Done", "Scored"] and not m.get("meetingActive"):
            raise HTTPException(409, "This match has ended.")
        return dict(
            room=e["id"] + "-" + key,
            event=e["id"],
            id=who or "owner",
            role=role,
            side=side,
            host=role in ("Judge", "Organiser"),
            name=name,
            minutes=find(e["slots"], m["slot"])["minutes"],
        )


@app.post("/api/operations")
def operations(request: Request, a: dict):
    with db() as c:
        e, role, _ = context(c, request)
        check(role == "Organiser", "Organisers only.")
        check(
            a.get("action") in ["inspect", "extend", "broadcast", "resolve"],
            "Invalid control.",
        )
        ids = a.get("ids", [])
        check(
            0 < len(ids) <= 40 and len(set(ids)) == len(ids),
            "Choose 1–40 distinct rooms.",
        )
        for key in ids:
            find(e["matches"], key)
        if a["action"] != "inspect":
            log(e, "Live control · " + a["action"] + " · " + str(len(ids)) + " room(s)")
            save(c, e)
        return {
            "event": e["id"],
            "ids": ids,
            "action": a["action"],
            "text": str(a.get("text", ""))[:600],
        }


@app.get("/api/agreement/{key}")
@app.post("/api/agreement/{key}")
def agreement(request: Request, key: str, a: dict | None = None):
    with db() as c:
        e, role, who = context(c, request)
        m = find(e["matches"], key)
        p = find(e["people"], who) if role == "Competitor" else None
        check(
            role == "Organiser"
            or (role == "Judge" and who in m["judges"])
            or (p and p["team"] in m["teams"]),
            "No access to this agreement.",
        )
        sides = ["Team " + "ABC"[i] for i, t in enumerate(m["teams"]) if t != "swing"]
        d = m.setdefault(
            "agreement",
            dict(revision=0, text="", signed={}, complete=False, sides=sides),
        )
        if request.method == "POST":
            check(
                p and not d["complete"] and m.get("meetingActive"),
                "Agreement is read-only.",
            )
            check(
                a and a.get("revision") == d["revision"],
                "Revision changed. Review before submitting.",
            )
            side = "Team " + "ABC"[m["teams"].index(p["team"])]
            if a["action"] == "edit":
                check(
                    isinstance(a["text"], str) and 0 < len(a["text"].strip()) <= 20000,
                    "Enter up to 20,000 characters.",
                )
                d.update(text=a["text"].strip(), signed={})
            else:
                check(
                    a["action"] == "sign" and d["text"] and side not in d["signed"],
                    "Cannot sign this revision.",
                )
                d["signed"][side] = p["name"] + " · " + now(e)
                d["complete"] = len(d["signed"]) == len(sides)
            d["revision"] += 1
            log(e, "Agreement · " + key + " · " + p["name"] + " · " + a["action"])
            save(c, e)
        return d


@app.post("/api/action")
def action(request: Request, a: dict):
    with db() as c:
        e, role, who = context(c, request)
        op = a["op"]
        if (
            role == "Registration"
            and op == "register"
            and os.getenv("TURNSTILE_SITE_KEY")
        ):
            try:
                reply = (
                    httpx.post(
                        "https://challenges.cloudflare.com/turnstile/v0/siteverify",
                        data={
                            "secret": os.getenv("TURNSTILE_SECRET_KEY"),
                            "response": a.get("cf-turnstile-response", ""),
                        },
                        timeout=8,
                    )
                    .raise_for_status()
                    .json()
                )
                check(
                    reply.get("success")
                    and reply.get("action") == "registration"
                    and reply.get("hostname") == urlsplit(base(request)).hostname,
                    "Verification failed. Refresh to try again.",
                )
            except httpx.HTTPError as error:
                raise ValueError("Verification service unavailable.") from error
        if op == "create":
            check(role == "Organiser" and not who, "Owner only.")
            check(
                isinstance(a["name"], str) and 0 < len(a["name"].strip()) <= 140,
                "Enter a competition name up to 140 characters.",
            )
            fresh = event(a["name"].strip())
            fresh.update(id=uid(), owner=e["owner"])
            if a.get("start"):
                fresh["start"] = fresh["end"] = (
                    datetime.fromisoformat(a["start"]).date().isoformat()
                )
            fresh["managed"] = bool(e.get("managed"))
            fresh["org"] = e["org"]
            if e["owner"].startswith("tenant."):
                fresh["open"] = False
            if a.get("clone"):
                marketplace.shift_template(e, fresh, fresh["start"])
                for k in [
                    "org",
                    "rubric",
                    "templates",
                    "mode",
                    "signature",
                    "panel",
                    "size",
                    "format",
                    "zone",
                    "brand",
                    "accent",
                    "cohosts",
                    "welcome",
                    "autoAdvance",
                    "seeds",
                ]:
                    if k in e:
                        fresh[k] = e[k]
            save(c, fresh)
            return {"event": fresh["id"]}
        if op in ["checkout", "refreshBilling", "portal"]:
            check(role == "Organiser" and not who, "Owner only.")
            if op == "checkout":
                result = {"url": billing.checkout(e, a["plan"])}
            elif op == "portal":
                result = {
                    "url": billing.portal(billing.current(e, related_events(c, e)))
                }
            else:
                result = {"message": "Payment status · " + billing.refresh(e)}
            save(c, e)
            return result
        if op == "options":
            check(role == "Organiser", "Organisers only.")
            m = find(e["matches"], a["id"])
            return {
                s["id"]: pool
                for s in e["slots"]
                if s["round"] == find(e["slots"], m["slot"])["round"]
                and len(pool := available(e, m["teams"], s, m["id"])) >= e["panel"]
            }
        if op == "listing":
            check(
                role == "Organiser" and not who,
                "Only the workspace owner can manage public listings.",
            )
            msg = marketplace.update(e, a)
        elif op == "videoStatus":
            m = find(e["matches"], a["id"])
            check(
                role == "Organiser" or (role == "Judge" and who in m["judges"]),
                "Hosts only.",
            )
            check(
                (m["status"] in ("Scheduled", "Live") or m.get("meetingActive"))
                and a["status"] in ("Live", "Done"),
                "This match has ended.",
            )
            m["meetingActive"] = a["status"] == "Live"
            if m["status"] != "Scored":
                m["status"] = a["status"]
            if role == "Judge":
                find(e["judges"], who)["checked"] = True
            msg = "Meeting " + m["status"]
        elif op in ["connect", "disconnect"]:
            check(role == "Organiser", "Organisers only.")
            if op == "connect":
                check(a["provider"] == "gmail", "Use Accord video rooms.")
                url = providers.begin(e, a["provider"])
                save(c, e)
                return {"url": url}
            if op == "disconnect":
                providers.disconnect(e, a["provider"])
                msg = "Disconnected"
        elif op == "upload":
            check(role == "Organiser", "Organisers only.")
            data = base64.b64decode(a["data"], validate=True)
            check(len(data) <= 20 * 1024 * 1024, "File exceeds 20 MB.")
            key = uid()
            if cloud:
                cloudstore.fetch(
                    "/file/" + e["id"] + "/" + key, "PUT", cipher.encrypt(data)
                )
            else:
                c.execute(
                    "INSERT INTO files VALUES(?,?,?)",
                    (key, e["id"], cipher.encrypt(data)),
                )
            e["briefs"].append(
                {
                    "id": key,
                    "name": a["name"],
                    "side": a["side"],
                    "round": a["round"],
                    "slot": a.get("slot"),
                    "release": a.get("release") or now(e),
                }
            )
            msg = "Brief stored securely"
        elif op == "advance":
            check(
                role == "Organiser" and e.get("autoAdvance"),
                "Enable progression in Settings.",
            )
            msg = "Checked completed rounds"
        elif op == "send":
            check(role == "Organiser", "Organisers only.")
            msg = send(e, a, base(request))
        else:
            msg = act(e, a, role, who)
        if e.get("listed") and op in ("settings", "deleteSlot", "slot"):
            check(
                e["slots"]
                and all(
                    e["start"] <= row["time"][:10] <= e["end"] for row in e["slots"]
                ),
                "Keep listed rounds within event dates. Unlist first to reschedule.",
            )
        if e.get("autoAdvance") and op in ("score", "videoStatus", "csv", "advance"):
            matches = [
                m
                for m in e["matches"]
                if m["status"] == "Scored" and (not a.get("id") or m["id"] == a["id"])
            ]
            for completed in matches:
                if not completed.get("meetingActive"):
                    try:
                        automation.progress(e, completed)
                    except ValueError as exc:
                        log(e, "Progression pending · " + str(exc))
                        msg += " · Progression pending · " + str(exc)
                        break
        actor = next((x["name"] for x in e["links"] if x["id"] == who), role)
        log(
            e,
            actor
            + " · "
            + op
            + " · "
            + str(
                a.get("title") or a.get("name") or a.get("round") or a.get("id") or msg
            ),
        )
        reminders(e)
        save(c, e)
        return {"message": msg}


@app.get("/api/oauth/{provider}")
def callback(provider: str, state: str, code: str):
    with db() as c:
        for e in all_events(c):
            pending = e.get("oauth", {}).get("pending", {})
            if (
                pending.get("state") == state
                and pending["name"] == provider
                and pending["until"] > time.time()
            ):
                providers.token(e, provider, code)
                del e["oauth"]["pending"]
                log(e, "Connected " + provider)
                save(c, e)
                return RedirectResponse(os.environ["APP_URL"])
    raise HTTPException(400, "Expired authorisation request.")


def send(e, a, url):
    import httpx

    use_gmail = "gmail" in e.get("oauth", {})
    check(
        os.getenv("APP_URL")
        and (
            use_gmail
            or os.getenv("RESEND_EVENT_ID") == e["id"]
            and os.getenv("RESEND_API_KEY")
            and os.getenv("MAIL_FROM")
            and os.getenv("MAIL_REPLY_TO")
        ),
        "Configure a verified sender first.",
    )
    check(0 < len(a["messages"]) <= 25, "Approve up to 25 at a time.")
    sent = 0
    queue = []
    check(
        len({x["id"] for x in a["messages"]}) == len(a["messages"]), "Duplicate draft."
    )
    for msg in a["messages"]:
        d = find(e["drafts"], msg["id"])
        check(render(e, d, url) == msg, "Draft changed. Refresh before approving.")
        queue.append((msg, d))
    for msg, d in queue:
        data = (
            calendar(e, find(e["matches"], msg["match"]), url).encode()
            if msg["match"]
            else None
        )
        meta = {}
        try:
            if use_gmail:
                meta = providers.gmail(e, msg, data)
            else:
                payload = {
                    "to": [msg["email"]],
                    "subject": msg["subject"],
                    "text": msg["body"],
                    "reply_to": os.environ["MAIL_REPLY_TO"],
                }
                payload["from"] = os.environ["MAIL_FROM"]
                if data:
                    payload["attachments"] = [
                        {
                            "filename": "match.ics",
                            "content": base64.b64encode(data).decode(),
                        }
                    ]
                res = httpx.post(
                    "https://api.resend.com/emails",
                    json=payload,
                    headers={
                        "Authorization": "Bearer " + os.environ["RESEND_API_KEY"],
                        "Idempotency-Key": d["id"],
                    },
                    timeout=8,
                )
                res.raise_for_status()
        except (httpx.HTTPError, ValueError):
            break
        e["sent"].append(dict(msg, time=now(e), **meta))
        e["drafts"].remove(d)
        sent += 1
        time.sleep(0.55)
    return f"{sent} accepted by provider · {len(queue) - sent} pending"


@app.get("/api/file/{ticket}")
def file(ticket: str, request: Request):
    with db() as c:
        e, role, who = context(c, request)
        event_id, key, r, w = json.loads(cipher.decrypt(ticket.encode(), ttl=900))
        b = find(e["briefs"], key)
        check(
            (e["id"], role, who) == (event_id, r, w) and allowed(e, b, role, who),
            "Access denied.",
        )
        data = cipher.decrypt(
            cloudstore.fetch("/file/" + e["id"] + "/" + key).content
            if cloud
            else c.execute("SELECT data FROM files WHERE id=?", (key,)).fetchone()[0]
        )
        log(e, f"{role} {who} downloaded {b['name']}")
        save(c, e)
        return Response(
            data,
            media_type="application/octet-stream",
            headers={
                "Content-Disposition": "attachment; filename*=UTF-8''"
                + quote(b["name"])
            },
        )


@app.get("/api/calendar/{key}")
def ics(key: str, request: Request):
    with db() as c:
        e, role, who = context(c, request)
        m = find(e["matches"], key)
        check(
            role in ["Organiser", "Helper"]
            or (
                role in ["Judge", "Competitor"]
                and m in assigned(e, find(e["people"] + e["judges"], who))
            ),
            "Access denied.",
        )
        return Response(calendar(e, m, base(request)), media_type="text/calendar")


@app.get("/api/results.pdf")
def pdf(request: Request, round: str = ""):
    with db() as c:
        e, role, _who = context(c, request)
        check(role == "Organiser" or e["published"], "Results unpublished.")
        buf = io.BytesIO()
        page = canvas.Canvas(buf)
        y = 800
        page.drawString(40, y, e["name"] + " / " + (round or "Overall standings"))
        for i, row in enumerate(standings(e, round)):
            y -= 24
            if y < 40:
                page.showPage()
                y = 800
            page.drawString(40, y, str(i + 1) + ". " + row["name"][:68])
            page.drawRightString(550, y, str(row["points"]))
        page.save()
        return Response(buf.getvalue(), media_type="application/pdf")


@app.get("/api/certificates")
@app.get("/api/report")
def report(request: Request):
    with db() as c:
        return Response(
            reports.pdf(
                *context(c, request),
                certificates=request.url.path.endswith("certificates"),
            ),
            media_type="application/pdf",
        )


app.mount("/", StaticFiles(directory="dist", html=True, check_dir=False))
