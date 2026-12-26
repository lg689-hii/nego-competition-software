"""Rehearse a host and participant in separate profiles against the local demo only."""

import os
import secrets
import shutil
from datetime import date, timedelta

from playwright.sync_api import expect, sync_playwright

base = "http://127.0.0.1:" + os.getenv("PORT", "3000") + "/"
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
    host = browser.new_page(viewport={"width": 1300, "height": 875})
    guest = browser.new_page(viewport={"width": 390, "height": 844})
    errors = []
    for page in [host, guest]:
        page.set_default_timeout(10000)
        page.on("pageerror", lambda e: errors.append(str(e)))
    assert host.request.get(base + "api/market").json()["demo"]
    nonce = secrets.token_hex(4)
    email = "organiser" + nonce + "@example.org"
    title = "Society Open " + nonce

    def click(page, label):
        page.get_by_role("button", name=label, exact=True).first.click()

    def fill(page, field, value):
        page.locator('[name="' + field + '"]').fill(value)

    def sign_in(page):
        fill(page, "email", email)
        click(page, "Email me a code")
        fill(page, "code", page.locator(".mk-hint b").inner_text())
        click(page, "Verify and continue")

    try:
        host.goto(base)
        click(host, "Host a competition")
        host.get_by_role("heading", name="Sign in to host").wait_for()
        sign_in(host)
        fill(host, "name", "Olivia Officer")
        click(host, "Continue")
        host.locator("dialog").wait_for()
        for k, v in dict(
            name=title,
            org="Example Law Society",
            start=str(date.today() + timedelta(days=65)),
        ).items():
            fill(host, k, v)
        click(host, "Create workspace")
        expect(host.locator(".hero h1")).to_have_text(title)
        guest.goto(base)
        guest.locator(".mk-title").wait_for()
        assert not guest.get_by_text(title).count()
        click(host, "Review slots")
        click(host, "Edit slot")
        fill(host, "minutes", "80")
        click(host, "Update slot")
        host.locator(".modal").wait_for(state="hidden")
        host.locator("nav a", has_text="Overview").click()
        click(host, "List competition")
        fill(host, "summary", "This sample competition is open to law students.")
        host.locator(".modal input[name=open]").check()
        click(host, "Publish listing")
        host.get_by_text("Listed on Negotiate!", exact=True).wait_for()
        print("onboarding, scheduling and publication OK")
        guest.reload()
        # Search appears only once the list is long enough to need it.
        guest.locator(".mk-title").wait_for()
        if guest.get_by_label("Search competitions").count():
            guest.get_by_label("Search competitions").fill(nonce)
        guest.get_by_text(title, exact=True).wait_for()
        click(guest, "Save " + title)
        guest.reload()
        expect(guest.get_by_role("button", name="Unsave " + title)).to_have_count(1)
        guest.get_by_text(title, exact=True).click()
        guest.get_by_role("link", name="Register for competition").click()
        fill(guest, "name", "Visiting Student")
        fill(guest, "email", "student@example.org")
        fill(guest, "uni", "Sample University")
        guest.locator("fieldset input[type=checkbox]").first.check()
        click(guest, "Register")
        guest.get_by_text("Registration received", exact=False).wait_for()
        assert guest.evaluate("document.body.scrollWidth <= innerWidth")
        print("mobile discovery, saved event and registration OK")
        host.reload()
        host.locator("nav a", has_text="Registration").click()
        host.get_by_text("Visiting Student", exact=True).wait_for()
        click(host, "Sign out")
        host.locator("#sign-in").wait_for()
        sign_in(host)
        click(host, "Open workspace")
        click(host, "Manage listing")
        click(host, "Unlist competition")
        click(host, "Remove listing")
        host.get_by_text("Private competition", exact=True).wait_for()
        print("host review, sign out, return and unlisting OK")
        assert not errors, errors
    except Exception:
        print("page errors", errors)
        print(host.locator("body").inner_text()[-500:])
        print(guest.locator("body").inner_text()[-300:])
        raise
    finally:
        if "/?workspace" in host.url:
            host.request.post(
                base + "api/action",
                headers={"x-accord": "1"},
                data=dict(op="listing", listed=False),
            )
        browser.close()
