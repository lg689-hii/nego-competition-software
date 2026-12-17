"""Optional, organiser-initiated provider calls. Secrets stay server-side."""

import base64
import os
import time
from email.message import EmailMessage
from email.utils import make_msgid
from functools import wraps
from urllib.parse import urlencode

import httpx

from draw import check
from events import access

PROVIDERS = {
    "gmail": (
        "https://accounts.google.com/o/oauth2/v2/auth",
        "https://oauth2.googleapis.com/token",
    ),
}


def safe(fn):
    @wraps(fn)
    def call(*args, **kwargs):
        try:
            return fn(*args, **kwargs)
        except (httpx.HTTPError, KeyError) as err:
            raise ValueError(
                "Provider request failed. Check authorisation, scopes and account limits."
            ) from err

    return call


def configured(name):
    return name in PROVIDERS and all(
        os.getenv(k)
        for k in (
            "APP_URL",
            name.upper() + "_CLIENT_ID",
            name.upper() + "_CLIENT_SECRET",
        )
    )


def redirect(name):
    return os.environ["APP_URL"].rstrip("/") + "/api/oauth/" + name


def begin(e, name):
    check(
        configured(name),
        "Set APP_URL and the provider client credentials on the server first.",
    )
    state = access()
    e.setdefault("oauth", {})["pending"] = {
        "name": name,
        "state": state,
        "until": time.time() + 600,
    }
    params = {
        "client_id": os.environ[name.upper() + "_CLIENT_ID"],
        "response_type": "code",
        "redirect_uri": redirect(name),
        "state": state,
    }
    if name == "gmail":
        params.update(
            scope="https://www.googleapis.com/auth/gmail.send",
            access_type="offline",
            prompt="consent",
        )
    return PROVIDERS[name][0] + "?" + urlencode(params)


@safe
def token(e, name, code=None):
    account = e.setdefault("oauth", {}).setdefault(name, {})
    if code is None and account.get("expiry", 0) > time.time() + 60:
        return account["access"]
    client = os.environ[name.upper() + "_CLIENT_ID"]
    secret = os.environ[name.upper() + "_CLIENT_SECRET"]
    data = (
        {
            "grant_type": "authorization_code",
            "code": code,
            "redirect_uri": redirect(name),
        }
        if code
        else {"grant_type": "refresh_token", "refresh_token": account["refresh"]}
    )
    if name == "gmail":
        data.update(client_id=client, client_secret=secret)
    res = httpx.post(
        PROVIDERS[name][1],
        data=data,
        timeout=10,
    )
    r = res.raise_for_status().json()
    account.update(
        access=r["access_token"],
        refresh=r.get("refresh_token", account.get("refresh")),
        expiry=time.time() + r["expires_in"],
    )
    return account["access"]


@safe
def disconnect(e, name):
    account = e["oauth"][name]
    check(name == "gmail", "Unsupported account.")
    httpx.post(
        "https://oauth2.googleapis.com/revoke",
        data={"token": account.get("refresh") or account["access"]},
    ).raise_for_status()
    del e["oauth"][name]


@safe
def gmail(e, msg, attachment):
    email = EmailMessage()
    email["To"] = msg["email"]
    email["Subject"] = msg["subject"]
    email["Message-ID"] = make_msgid()
    prior = next(
        (
            x
            for x in reversed(e["sent"])
            if x["email"] == msg["email"]
            and x["subject"] == msg["subject"]
            and x.get("thread")
        ),
        None,
    )
    payload = {}
    if prior:
        email["In-Reply-To"] = email["References"] = prior["mid"]
        payload["threadId"] = prior["thread"]
    email.set_content(msg["body"])
    if attachment:
        email.add_attachment(
            attachment, maintype="text", subtype="calendar", filename="match.ics"
        )
    payload["raw"] = base64.urlsafe_b64encode(email.as_bytes()).decode()
    response = httpx.post(
        "https://gmail.googleapis.com/gmail/v1/users/me/messages/send",
        headers={"Authorization": "Bearer " + token(e, "gmail")},
        json=payload,
        timeout=10,
    )
    return {
        "thread": response.raise_for_status().json()["threadId"],
        "mid": email["Message-ID"],
    }
