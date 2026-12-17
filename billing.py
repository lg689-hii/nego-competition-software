"""Stripe hosted Checkout. Prices and return URLs come from server settings."""

import os

import httpx

from draw import check


def plans():
    if not (
        os.getenv("STRIPE_SECRET_KEY")
        and os.getenv("APP_URL", "").startswith("https://")
    ):
        return []
    return [
        k for k in ["event", "society"] if os.getenv("STRIPE_" + k.upper() + "_PRICE")
    ]


def stripe(path, data=None):
    try:
        r = httpx.request(
            "GET" if data is None else "POST",
            "https://api.stripe.com/v1/" + path,
            headers={"Authorization": "Bearer " + os.environ["STRIPE_SECRET_KEY"]},
            data=data,
            timeout=12,
        )
        return r.raise_for_status().json()
    except httpx.HTTPError as error:
        raise ValueError(
            "Stripe unavailable. Check your payment configuration."
        ) from error


def checkout(e, plan):
    check(plan in plans(), "This plan is not configured.")
    url = os.environ["APP_URL"].rstrip("/") + "/"
    payload = {
        "mode": "subscription" if plan == "society" else "payment",
        "line_items[0][price]": os.environ["STRIPE_" + plan.upper() + "_PRICE"],
        "line_items[0][quantity]": 1,
        "client_reference_id": e["id"],
        "metadata[plan]": plan,
        "success_url": url + "?billing=success",
        "cancel_url": url + "?billing=cancel",
        "billing_address_collection": "required",
    }
    if plan == "event":
        payload.update(
            {"invoice_creation[enabled]": "true", "customer_creation": "always"}
        )
    result = stripe("checkout/sessions", payload)
    e["checkout"] = result["id"]
    return result["url"]


def refresh(e):
    check(plans() and e.get("checkout"), "No checkout to refresh.")
    row = stripe(
        "checkout/sessions/" + e["checkout"] + "?expand[]=subscription&expand[]=invoice"
    )
    check(row["client_reference_id"] == e["id"], "Checkout belongs to another event.")
    sub = row.get("subscription") or {}
    invoice = row.get("invoice") or {}
    if row["payment_status"] == "paid":
        e["billing"] = dict(
            plan=row["metadata"]["plan"],
            status=sub.get("status", "paid"),
            invoice=invoice.get("hosted_invoice_url"),
            customer=row["customer"],
        )
    return row["payment_status"]


def current(e, events):
    return e.get("billing") or next(
        (
            x["billing"]
            for x in events
            if x["owner"] == e["owner"]
            and x.get("billing", {}).get("plan") == "society"
            and x["org"] == e["org"]
        ),
        {},
    )


def portal(e):
    check(e.get("customer"), "No linked Stripe customer.")
    return stripe(
        "billing_portal/sessions",
        {"customer": e["customer"], "return_url": os.environ["APP_URL"]},
    )["url"]
