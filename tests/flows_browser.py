"""Browser checks for actions that are hard to undo and work that must survive."""

import os
import shutil

from playwright.sync_api import sync_playwright

BASE = "http://127.0.0.1:" + os.getenv("PORT", "3000") + "/"

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
    errors = []

    def start(width=1280, height=860):
        """Open a new sample workspace and return its page and state."""
        context = browser.new_context(viewport={"width": width, "height": height})
        page = context.new_page()
        page.set_default_timeout(12000)
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.goto(BASE + "?demo=1")
        page.locator("main h1, .hero").first.wait_for()
        return page

    def state(page):
        return page.evaluate(
            """() => fetch("/api/state", { headers: { "X-Accord": "1" } })
            .then((r) => r.json())"""
        )

    def visit(page, name):
        page.goto(BASE + "?demo=1&page=" + name)
        page.locator("main h1").wait_for()

    def link(page, token):
        """Open a private link in its own tab, as a participant would."""
        tab = page.context.new_page()
        tab.set_default_timeout(12000)
        tab.on("pageerror", lambda e: errors.append(str(e)))
        tab.goto(BASE + "#" + token)
        tab.locator(".portal-head h1").wait_for()
        return tab

    def click(page, text):
        page.get_by_role("button", name=text, exact=True).first.click()

    # Confirmations say who is affected, and the button names the action.
    page = start()
    visit(page, "results")
    click(page, "Publish results")
    page.get_by_text("16 of 16 matches have no final score yet").wait_for()
    page.get_by_text("You cannot unpublish").wait_for()
    click(page, "Cancel")
    assert not state(page)["published"]
    click(page, "Publish results")
    click(page, "Publish incomplete results")
    page.get_by_text("Results published. Review the email drafts").wait_for()

    person = state(page)["people"][0]
    tab = link(page, person["token"])
    click(tab, "Withdraw")
    tab.get_by_text("this private link will stop working").wait_for()
    tab.locator("dialog").get_by_role("button", name="Withdraw", exact=True).click()
    tab.get_by_text("You have withdrawn from").wait_for()
    assert not tab.get_by_text("Join meeting").count()
    assert person["id"] not in [p["id"] for p in state(page)["people"]]
    print("Confirmations OK")

    assert not errors, errors
    browser.close()
