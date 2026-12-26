"""Invite codes, member dashboards and delay notices against the local demo only."""

import os
import secrets
import shutil
from datetime import date, timedelta

from playwright.sync_api import sync_playwright

base = "http://127.0.0.1:" + os.getenv("PORT", "3000") + "/"
shots = os.getenv("SHOTS")
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
    nonce = secrets.token_hex(4)
    errors = []

    def person(width, height):
        page = browser.new_context(
            viewport={"width": width, "height": height}
        ).new_page()
        page.set_default_timeout(10000)
        page.on("pageerror", lambda e: errors.append(str(e)))
        return page

    def click(page, label):
        page.get_by_role("button", name=label, exact=True).first.click()

    def fill(page, field, value):
        page.locator('[name="' + field + '"]').fill(value)

    def sign_in(page, who, url=base):
        page.goto(url)
        fill(page, "email", who.lower() + nonce + "@example.org")
        click(page, "Email me a code")
        fill(page, "code", page.locator(".mk-hint b").inner_text())
        click(page, "Verify and continue")
        fill(page, "name", who + " Example")
        click(page, "Continue")
        page.locator("#invite-code").wait_for()

    def shot(page, name):
        if shots:
            page.wait_for_timeout(300)
            page.screenshot(path=shots + "/" + name + ".png", full_page=True)

    host, co, judge = [person(1300, 875) for _ in range(3)]
    student = person(390, 844)
    title = "Invite Open " + nonce
    delay = "Round 1 starts 15 minutes late"

    sign_in(host, "Olivia")
    click(host, "Host a competition")
    fill(host, "org", "Example Law Society")
    fill(host, "name", title)
    fill(host, "start", str(date.today() + timedelta(days=65)))
    click(host, "Create workspace")
    host.locator(".hero h1").wait_for()
    host.locator("nav a", has_text="Invites & notices").click()
    codes = host.locator("code.invite").all_text_contents()
    assert len(set(codes)) == 3
    shot(host, "invites")

    sign_in(student, "Sam", base + "?invite=" + codes[0])
    click(student, "Complete registration")
    assert student.locator("dialog [name=name]").input_value() == "Sam Example"
    fill(student, "uni", "Sample University")
    shot(student, "register")
    student.locator("dialog").get_by_role("button", name="Register").click()
    student.get_by_role("button", name="Open competition").wait_for()
    # An invite link for someone already signed in fills the box but waits for a click.
    student.goto(base + "?invite=" + codes[1])
    assert student.locator("#invite-code").input_value() == codes[1]
    student.wait_for_timeout(500)
    assert student.locator(".dash-card").count() == 1

    sign_in(judge, "Jo")
    judge.locator("#invite-code").fill(codes[1])
    click(judge, "Join")
    judge.get_by_text("set your availability", exact=False).wait_for()
    sign_in(co, "Casey")
    co.locator("#invite-code").fill(codes[2])
    click(co, "Join")
    click(co, "Open workspace")
    print("invite codes, registration and roles OK")

    student.clock.install()
    student.goto(base)
    click(student, "Open competition")
    student.locator(".portal-status").wait_for()
    co.locator("nav a", has_text="Live control").click()
    click(co, "Post delay notice")
    fill(co, "title", delay)
    fill(co, "body", "Rooms open at 10:15.")
    click(co, "Post notice")
    co.get_by_text("Notice posted to dashboards").wait_for()
    # The open competition page picks the notice up by itself.
    student.clock.run_for(61000)
    student.get_by_text(delay).wait_for()
    shot(student, "portal")
    student.goto(base)
    student.get_by_text("1 new", exact=True).wait_for()
    shot(student, "dashboard-mobile")
    click(student, "Timeline & updates")
    student.get_by_text("1 new", exact=True).wait_for(state="hidden")
    shot(student, "timeline-mobile")
    assert student.evaluate("document.body.scrollWidth <= innerWidth")
    host.goto(base)
    host.get_by_text(delay).first.wait_for()
    shot(host, "dashboard")
    print("dashboards and delay notice OK")
    assert not errors, errors
    browser.close()
