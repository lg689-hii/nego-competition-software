"""Browser regression test for an empty local browser profile with a sample event."""

import os
import shutil

from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path=shutil.which("chromium"))
    page = b.new_page(viewport={"width": 1280, "height": 860})
    page.set_default_timeout(12000)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto("http://127.0.0.1:" + os.getenv("PORT", "3000") + "/?demo=1")

    def click(text):
        page.get_by_role("button", name=text, exact=True).first.click()

    def field(name):
        return page.locator('[name="' + name + '"]')

    page.locator(".hero").wait_for()
    page.wait_for_timeout(300)
    click("Notifications")
    click("Mark all as read")
    click("Unread only")
    page.get_by_text("You’re all caught up").wait_for()
    page.keyboard.press("Escape")
    page.reload()
    page.locator(".hero").wait_for()
    assert not page.locator(".bell i").count()
    click("Add task")
    field("title").fill("Test the workspace")
    page.locator("form button[type=submit]").click()
    page.get_by_text("Test the workspace", exact=True).wait_for()
    click("Registration")
    click("Add competitor")
    field("name").fill("New Player")
    field("email").fill("user@example.org")
    field("uni").fill("Leeds")
    page.locator(".modal input[type=checkbox]").first.check()
    click("Register")
    page.get_by_text("New Player", exact=True).wait_for()
    for text in [
        "Teams",
        "Judges",
        "Draw & schedule",
        "Briefs",
        "Live control",
        "Invites & notices",
        "Board",
        "Calendar",
        "Reports",
        "Billing",
        "Scoring",
        "Results",
        "Communications",
        "Activity",
        "Settings",
    ]:
        page.locator("nav button", has_text=text).click()
        page.locator("h1", has_text=text).wait_for()
        print(text)
        if text == "Board":
            page.locator(".lanes article").first.drag_to(
                page.locator(".lanes section").nth(1)
            )
            page.locator(".lanes section").nth(1).locator("article").first.wait_for()
            page.get_by_label("Board type").select_option("Registrations")
            assert page.locator(".lanes article").count() == 65
            click("Dark mode")
            page.wait_for_timeout(300)
            click("Light mode")
        if text == "Live control":
            page.wait_for_timeout(1000)
            assert not page.locator('[role="alert"]').count()
    field("brand").fill("Test Society")
    field("cohosts").fill("Example University")
    field("autoAdvance").check()
    click("Save settings")
    page.get_by_text("Test Society", exact=True).first.wait_for()
    click("Draw & schedule")
    page.locator(".match").first.click()
    click("Edit match")
    click("Save & draft notices")
    page.locator(".modal").wait_for(state="hidden")
    click("Scoring")
    page.locator("td .btn").first.click()
    for item in page.locator("input[type=number]").all():
        item.fill("2")
    for item in page.locator("textarea").all():
        item.fill("Feedback")
    click("Submit scores")
    page.locator(".modal").wait_for(state="hidden")
    click("Results")
    page.get_by_text("6", exact=True).first.wait_for()
    page.locator(".switch").click()
    click("New competition")
    field("name").fill("Example event")
    click("Save")
    page.locator(".hero h1", has_text="Example event").wait_for()
    print("complete", errors)
    assert not errors
