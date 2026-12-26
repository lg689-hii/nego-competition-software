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
    page.locator("nav a", has_text="Registration").click()
    click("Add competitor")
    field("name").fill("New Player")
    # Leaving a changed form asks first, and never closes it by accident.
    page.keyboard.press("Escape")
    page.get_by_text("Discard your changes?").wait_for()
    click("Keep editing")
    page.mouse.click(5, 5)
    page.get_by_text("Discard your changes?").wait_for()
    click("Keep editing")
    assert field("name").input_value() == "New Player"
    assert field("name").evaluate("el => el === document.activeElement")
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
        page.locator("nav a", has_text=text).click()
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
    page.locator("nav a", has_text="Draw & schedule").click()
    page.locator(".match").first.click()
    click("Edit match")
    click("Save & draft notices")
    page.locator(".modal").wait_for(state="hidden")
    page.locator("nav a", has_text="Scoring").click()
    # Unsent scores survive closing the sheet, and focus returns to its button.
    opener = page.locator("td .btn").first
    opener.focus()
    page.keyboard.press("Enter")
    page.locator(".modal input[type=number]").first.fill("1.5")
    page.keyboard.press("Escape")
    page.locator(".modal").wait_for(state="hidden")
    assert opener.evaluate("el => el === document.activeElement")
    opener.click()
    page.get_by_text("Your unsent scores have been restored.").wait_for()
    assert page.locator(".modal input[type=number]").first.input_value() == "1.5"
    click("Discard draft")
    assert page.locator(".modal input[type=number]").first.input_value() == ""
    click("Undo")
    assert page.locator(".modal input[type=number]").first.input_value() == "1.5"
    click("Finish later")
    # A draft follows the rubric order, so it must not outlive a rubric change.
    click("Edit rubric")
    click("Remove")
    page.keyboard.press("Escape")
    page.get_by_text("Discard your changes?").wait_for()
    click("Save")
    page.locator(".modal").wait_for(state="hidden")
    opener.click()
    assert page.locator(".modal input[type=number]").first.input_value() == ""
    for item in page.locator("input[type=number]").all():
        item.fill("2")
    for item in page.locator("textarea").all():
        item.fill("Feedback")
    click("Submit scores")
    page.locator(".modal").wait_for(state="hidden")
    page.locator("nav a", has_text="Results").click()
    page.get_by_text("6", exact=True).first.wait_for()
    # A judge on a phone keeps a part-finished sheet after a reload.
    state = page.evaluate(
        """() => fetch("/api/state", { headers: { "X-Accord": "1" } })
          .then((r) => r.json())"""
    )
    match = state["matches"][-1]
    token = next(j["token"] for j in state["judges"] if j["id"] in match["judges"])
    phone = b.new_context(viewport={"width": 390, "height": 844}).new_page()
    phone.set_default_timeout(12000)
    phone.on("pageerror", lambda e: errors.append(str(e)))
    phone.goto("http://127.0.0.1:" + os.getenv("PORT", "3000") + "/#" + token)
    phone.get_by_role("button", name="Score sheet").last.click()
    points = phone.get_by_label(
        state["rubric"][0]["part"] + " · " + state["rubric"][0]["name"]
    ).first
    points.fill("4")
    phone.reload()
    phone.get_by_role("button", name="Continue score sheet").click()
    assert points.input_value() == "4"
    assert phone.evaluate("document.body.scrollWidth <= innerWidth")
    # The first invalid field must not hide behind the sticky dialog header.
    points.fill("99")
    phone.get_by_role("button", name="Submit scores").click()
    phone.wait_for_timeout(400)
    assert (
        points.bounding_box()["y"]
        >= phone.locator(".modal .cardhead").bounding_box()["y"]
        + phone.locator(".modal .cardhead").bounding_box()["height"]
    )
    phone.close()
    print("Score drafts OK")
    # Screens keep their address through reload, Back, Forward and a meeting.
    def at(p, name):
        p.locator("header b", has_text=name).wait_for()
        p.locator("main h1", has_text=name).wait_for()
        p.wait_for_function("name => document.title.startsWith(name + ' · ')", arg=name)

    def open_page(p, name):
        p.locator("nav a", has_text=name).click()
        at(p, name)

    open_page(page, "Teams")
    assert page.evaluate("document.activeElement.tagName") == "H1"
    open_page(page, "Judges")
    page.reload()
    at(page, "Judges")
    page.go_back()
    at(page, "Teams")
    page.go_forward()
    at(page, "Judges")
    page.go_back()
    # Back closes an open dialog, and still protects unsaved edits.
    click("Create")
    page.locator(".modal").wait_for()
    page.go_back()
    page.locator(".modal").wait_for(state="hidden")
    at(page, "Teams")
    open_page(page, "Registration")
    click("Add competitor")
    field("name").fill("Unsaved")
    page.go_back()
    page.get_by_text("Discard your changes?").wait_for()
    click("Discard")
    at(page, "Registration")
    open_page(page, "Live control")
    page.get_by_role("link", name="Join meeting").first.click()
    page.locator(".vc-pre").wait_for()
    click("Back")
    at(page, "Live control")
    page.go_back()
    at(page, "Registration")
    # A helper link keeps its token and cannot open an organiser screen.
    page.evaluate(
        """() => fetch("/api/action", { method: "POST",
          headers: { "X-Accord": "1", "Content-Type": "application/json" },
          body: JSON.stringify({ op: "link", name: "Usher", role: "Helper" }) })"""
    )
    page.reload()
    token = page.evaluate(
        """() => fetch("/api/state", { headers: { "X-Accord": "1" } })
          .then((r) => r.json()).then((s) => s.links.at(-1).token)"""
    )
    helper = b.new_context(viewport={"width": 1280, "height": 860}).new_page()
    helper.set_default_timeout(12000)
    helper.on("pageerror", lambda e: errors.append(str(e)))
    helper.goto(
        "http://127.0.0.1:" + os.getenv("PORT", "3000") + "/?page=settings#" + token
    )
    helper.locator(".hero").wait_for()
    open_page(helper, "Judges")
    helper.reload()
    at(helper, "Judges")
    assert helper.url.endswith("#" + token)
    # On a phone, Back closes the sidebar. Leaving the site warns about edits.
    helper.set_viewport_size({"width": 390, "height": 844})
    helper.get_by_role("button", name="Toggle sidebar").click()
    open_page(helper, "Teams")
    helper.get_by_role("button", name="Toggle sidebar").click()
    helper.locator("nav").wait_for()
    helper.go_back()
    at(helper, "Judges")
    helper.locator("nav").wait_for(state="hidden")
    helper.close()
    # Table rows become cards on a phone, with every action within reach.
    page.set_viewport_size({"width": 390, "height": 844})
    for name in ["registration", "teams", "judges", "live-control", "scoring"]:
        page.goto(page.url.split("?")[0] + "?demo=1&page=" + name)
        row = page.get_by_role("row").nth(1)
        row.wait_for()
        for item in row.locator("button, a").all():
            box = item.bounding_box()
            assert box["x"] >= 0 and box["x"] + box["width"] <= 390, name
        assert page.locator(".scroll").evaluate("el => el.scrollWidth <= el.clientWidth")
        # Every row keeps one cell per column, including empty ones.
        cells = row.get_by_role("cell").count()
        assert cells == page.get_by_role("columnheader").count(), name
        # A long name wraps inside its card.
        row.locator(".btn, b, .link").evaluate_all(
            "all => all.forEach(el => el.append(' Alexandra Wolfeschlegel'.repeat(3)))"
        )
        assert page.locator(".scroll").evaluate(
            "el => el.scrollWidth <= el.clientWidth"
        ), name
    page.emulate_media(media="print")
    assert page.locator("thead").evaluate("el => getComputedStyle(el).display") == (
        "table-header-group"
    )
    assert page.locator("thead").evaluate("el => el.offsetHeight") > 1
    page.emulate_media(media="screen")
    page.set_viewport_size({"width": 1280, "height": 860})
    print("Phone tables OK")
    asked = []
    phone = b.new_context(viewport={"width": 390, "height": 844}).new_page()
    phone.on("dialog", lambda d: (asked.append(d.type), d.dismiss()))
    phone.goto(page.url.split("?")[0] + "?demo=1")
    phone.get_by_role("button", name="Create", exact=True).click()
    phone.get_by_role("button", name="Task", exact=True).click()
    phone.locator('[name="title"]').fill("Unsaved")
    phone.close(run_before_unload=True)
    page.wait_for_timeout(500)
    assert asked == ["beforeunload"]
    assert phone.locator('[name="title"]').input_value() == "Unsaved"
    phone.context.close()
    print("Navigation OK")
    page.locator(".switch").click()
    click("New competition")
    field("name").fill("Example event")
    click("Save")
    page.locator(".hero h1", has_text="Example event").wait_for()
    print("complete", errors)
    assert not errors
