"""One private workspace per organiser account, with revocable owner sessions."""

import hashlib
import hmac
import json
import os
import re
import secrets
import threading
import time
from collections import OrderedDict, deque

import httpx
from cryptography.fernet import InvalidToken
from fastapi import HTTPException

import cloudstore
from draw import check
from events import access


def email(value):
    address = str(value).strip().lower()
    check(
        len(address) <= 254
        and re.fullmatch(r"[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+", address),
        "Enter a valid email address.",
    )
    return address


def digest(key, text):
    return hmac.new(key, text.encode(), hashlib.sha256).hexdigest()


def read(c, cipher, key):
    if c is None:
        data = cloudstore.fetch("/account/" + key).content
    else:
        row = c.execute("SELECT data FROM accounts WHERE id=?", (key,)).fetchone()
        data = row[0] if row else None
    return json.loads(cipher.decrypt(data)) if data else None


def write(c, cipher, key, row):
    data = cipher.encrypt(json.dumps(row).encode())
    if c is None:
        cloudstore.fetch("/account/" + key, "PUT", data)
    else:
        c.execute("INSERT OR REPLACE INTO accounts VALUES(?,?)", (key, data))


def password_hash(password, salt):
    check(
        isinstance(password, str) and 12 <= len(password) <= 256,
        "Use a password of 12 to 256 characters.",
    )
    return hashlib.scrypt(
        password.encode(), salt=bytes.fromhex(salt), n=32768, r=8, p=1, maxmem=67108864
    ).hex()


# Codes are requested outside the store lock, so counters need their own.
counting = threading.Lock()


def limits(store, key, limit, seconds):
    current = time.monotonic()
    with counting:
        hits = store.pop(key, deque())
        store[key] = hits
        while hits and current - hits[0] >= seconds:
            hits.popleft()
        if len(hits) >= limit:
            raise HTTPException(
                429, "Too many attempts. Please wait before trying again."
            )
        hits.append(current)
        if len(store) > 8192:
            store.popitem(last=False)


attempts = OrderedDict()
codes = OrderedDict()


def mail_ready():
    return bool(os.getenv("RESEND_API_KEY") and os.getenv("MAIL_FROM"))


def on_screen(hosted):
    """Whether sign-in codes appear on screen instead of being emailed.

    Anyone can then sign in as any address, so a hosted instance needs the
    explicit ACCORD_SHOW_CODES switch, and configured email always wins.
    """
    return not hosted or (os.getenv("ACCORD_SHOW_CODES") == "1" and not mail_ready())


def issue_code(address, key, purpose, shown=False):
    """Email a one-time code, or return it when it is to be shown on screen."""
    limits(attempts, ("mail", key), 20 if shown else 3, 900)
    code = str(secrets.randbelow(100000000)).zfill(8)
    if shown:
        keep(key, purpose, code)
        return code
    check(
        mail_ready(),
        "The host must configure verification email before opening sign-ups.",
    )
    try:
        httpx.post(
            "https://api.resend.com/emails",
            headers={"Authorization": "Bearer " + os.environ["RESEND_API_KEY"]},
            json={
                "from": os.environ["MAIL_FROM"],
                "to": [address],
                "subject": "Your Negotiate! verification code",
                "text": f"Enter {code} to verify your Negotiate! email. It expires in ten minutes. If you did not request this, ignore this email.",
            },
            timeout=10,
        ).raise_for_status()
    except httpx.HTTPError as error:
        raise HTTPException(
            503, "Verification email could not be sent. Please try again later."
        ) from error
    keep(key, purpose, code)
    return None


def keep(key, purpose, code):
    codes[(key, purpose)] = (code, time.monotonic() + 600, 5)
    if len(codes) > 4096:
        codes.popitem(last=False)


def verify(key, purpose, code):
    row = codes.pop((key, purpose), None)
    check(row and row[1] > time.monotonic(), "Code expired. Request a new one.")
    if not secrets.compare_digest(row[0].encode(), str(code).encode()):
        if row[2] > 1:
            codes[(key, purpose)] = (row[0], row[1], row[2] - 1)
        raise ValueError("Invalid code. Check your email and try again.")


OWNER_TTL = 86400
MEMBER_TTL = 30 * 86400


def sessions(row):
    """Active sessions. Accounts saved before multi-device sign-in hold just one."""
    return row.get("sessions") or [x for x in [row.get("session")] if x]


def current(c, cipher, cookie):
    """The signed-in account as (key, row), or None.

    Accounts that own a workspace keep one-day sessions. Participant-only
    accounts stay signed in for 30 days, since their links already grant access.
    """
    if not cookie or not cookie.startswith("ws."):
        return None
    try:
        data = json.loads(cipher.decrypt(cookie[3:].encode(), ttl=MEMBER_TTL))
        age = time.time() - cipher.extract_timestamp(cookie[3:].encode())
    except (InvalidToken, ValueError):
        return None
    if not isinstance(data, dict) or data.get("purpose") != "workspace":
        return None
    row = read(c, cipher, data["id"])
    if not row or data["session"] not in sessions(row):
        return None
    if row.get("owner") and age > OWNER_TTL:
        return None
    return data["id"], row


def session(c, cipher, cookie, revoke=False):
    if not cookie or not cookie.startswith("ws."):
        # Keep legacy sample and owner cookies separate from account identifiers.
        return None if (cookie or "").startswith("tenant.") else cookie
    found = current(c, cipher, cookie)
    if not found:
        return None
    key, row = found
    if revoke:
        data = json.loads(cipher.decrypt(cookie[3:].encode()))
        row["sessions"] = [x for x in sessions(row) if x != data["session"]]
        row.pop("session", None)
        write(c, cipher, key, row)
    return row.get("owner")


def start(c, cipher, key, row, request, response, hosted):
    """Open a session and set the cookie.

    Workspace owners have one session at a time. Other accounts may stay signed in
    on up to five devices, such as a phone and a laptop on competition day.
    """
    fresh = access()
    row["sessions"] = ([] if row.get("owner") else sessions(row)[-4:]) + [fresh]
    row.pop("session", None)
    write(c, cipher, key, row)
    token = cipher.encrypt(
        json.dumps(dict(id=key, purpose="workspace", session=fresh)).encode()
    ).decode()
    response.set_cookie(
        "accord",
        "ws." + token,
        httponly=True,
        secure=hosted or request.url.scheme == "https",
        samesite="lax",
        max_age=OWNER_TTL if row.get("owner") else MEMBER_TTL,
    )


def throttle(request, key, purpose="ip", limit=60):
    limits(
        attempts,
        (
            purpose,
            request.headers.get("cf-connecting-ip")
            or (request.client.host if request.client else "local"),
        ),
        limit,
        300,
    )
    limits(attempts, ("login", key), 12, 300)


def request_code(key_bytes, a, request, hosted):
    """Email a sign-in code. Needs no account data, and never says if one exists."""
    address = email(a.get("email", ""))
    key = digest(key_bytes, address)
    throttle(request, key)
    shown = issue_code(address, key, "login", on_screen(hosted))
    return {"sent": True, "devCode": shown} if shown else {"sent": True}


def passwordless(c, cipher, key_bytes, a, request, response, hosted):
    """Sign in or register with an emailed code. Every sign-in needs a fresh code."""
    address = email(a.get("email", ""))
    key = digest(key_bytes, address)
    # Whole teams share one campus address, so allow more checks than sends.
    throttle(request, key, "verify", 300)
    verify(key, "login", a["code"])
    row = read(c, cipher, key) or {"email": address, "memberships": []}
    row.setdefault("email", address)
    row.setdefault("memberships", [])
    name = str(a.get("name", "")).strip()
    if name:
        check(len(name) <= 120, "Enter a name of up to 120 characters.")
        row["name"] = name
    start(c, cipher, key, row, request, response, hosted)
    return row


def authenticate(c, cipher, key_bytes, a, request, response, hosted):
    op = a.get("action")
    check(op in ("signup", "signin", "reset"), "Unknown account action.")
    address = email(a.get("email", ""))
    key = digest(key_bytes, address)
    throttle(request, key)
    row = read(c, cipher, key)
    if hosted or op == "reset":
        if not a.get("code"):
            issue_code(address, key, op)
            return None
        verify(key, op, a["code"])
    if op == "signin":
        password = password_hash(a.get("password"), (row or {}).get("salt", "00" * 16))
        if not row or not secrets.compare_digest(password, row.get("hash", "")):
            raise HTTPException(401, "Invalid email or password.")
    else:
        if op == "signup":
            check(
                not row or not row.get("owner"),
                "This email already has a workspace. Sign in instead.",
            )
            org = str(a.get("org", "")).strip()
            check(2 <= len(org) <= 120, "Enter your university or society name.")
            row = dict(row or {}, owner="tenant." + access(), org=org, email=address)
        else:
            check(row and row.get("owner"), "No workspace exists for this email.")
        row["salt"] = secrets.token_hex(16)
        row["hash"] = password_hash(a.get("password"), row["salt"])
    start(c, cipher, key, row, request, response, hosted)
    return row
