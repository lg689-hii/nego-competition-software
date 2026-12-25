"""One private workspace per organiser account, with revocable owner sessions."""

import hashlib
import hmac
import json
import os
import re
import secrets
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


def limits(store, key, limit, seconds):
    current = time.monotonic()
    hits = store.pop(key, deque())
    store[key] = hits
    while hits and current - hits[0] >= seconds:
        hits.popleft()
    if len(hits) >= limit:
        raise HTTPException(429, "Too many attempts. Please wait before trying again.")
    hits.append(current)
    if len(store) > 8192:
        store.popitem(last=False)


attempts = OrderedDict()
codes = OrderedDict()


def issue_code(address, key, purpose):
    limits(attempts, ("mail", key), 3, 900)
    check(
        os.getenv("RESEND_API_KEY") and os.getenv("MAIL_FROM"),
        "The host must configure verification email before opening sign-ups.",
    )
    code = str(secrets.randbelow(100000000)).zfill(8)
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


def session(c, cipher, cookie, revoke=False):
    if not cookie or not cookie.startswith("ws."):
        # Keep legacy sample and owner cookies separate from account identifiers.
        return None if (cookie or "").startswith("tenant.") else cookie
    try:
        data = json.loads(cipher.decrypt(cookie[3:].encode(), ttl=86400))
    except (InvalidToken, ValueError):
        return None
    if not isinstance(data, dict) or data.get("purpose") != "workspace":
        return None
    row = read(c, cipher, data["id"])
    if not row or row.get("session") != data["session"]:
        return None
    if revoke:
        row.pop("session", None)
        write(c, cipher, data["id"], row)
    return row["owner"]


def authenticate(c, cipher, key_bytes, a, request, response, hosted):
    op = a.get("action")
    check(op in ("signup", "signin", "reset"), "Unknown account action.")
    address = email(a.get("email", ""))
    key = digest(key_bytes, address)
    limits(
        attempts,
        (
            "ip",
            request.headers.get("cf-connecting-ip")
            or (request.client.host if request.client else "local"),
        ),
        60,
        300,
    )
    limits(attempts, ("login", key), 12, 300)
    row = read(c, cipher, key)
    if op in ("signup", "reset") and (hosted or op == "reset"):
        if not a.get("code"):
            issue_code(address, key, op)
            return None
        verify(key, op, a["code"])
    if op == "signin":
        password = password_hash(a.get("password"), row["salt"] if row else "00" * 16)
        if not row or not secrets.compare_digest(password, row["hash"]):
            raise HTTPException(401, "Invalid email or password.")
    else:
        if op == "signup":
            check(not row, "This email already has a workspace. Sign in instead.")
            org = str(a.get("org", "")).strip()
            check(2 <= len(org) <= 120, "Enter your university or society name.")
            row = {"owner": "tenant." + access(), "org": org, "email": address}
        else:
            check(row, "No workspace exists for this email.")
        row["salt"] = secrets.token_hex(16)
        row["hash"] = password_hash(a.get("password"), row["salt"])
    row["session"] = access()
    write(c, cipher, key, row)
    token = cipher.encrypt(
        json.dumps(dict(id=key, purpose="workspace", session=row["session"])).encode()
    ).decode()
    response.set_cookie(
        "accord",
        "ws." + token,
        httponly=True,
        secure=hosted or request.url.scheme == "https",
        samesite="lax",
        max_age=86400,
    )
    return row
