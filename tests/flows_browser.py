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
    page.get_by_text("No matches drawn for").wait_for()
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

    # A broadcast shows its text and reach, and nothing is sent before that.
    page = start()
    sent = []
    rooms = {}

    broken = []

    def operations(route):
        body = route.request.post_data_json
        if body["action"] in broken:
            return route.fulfill(status=503, json={"detail": "Rooms unavailable."})
        if body["action"] != "inspect":
            sent.append(body)
        route.fulfill(json={k: rooms[k] for k in body["ids"] if k in rooms})

    page.route("**/api/operations", operations)
    visit(page, "live-control")
    announcement = page.get_by_label("Announcement")
    announcement.fill("Lunch is at 1")
    page.get_by_text("No rooms are connected yet").wait_for()
    assert page.get_by_role("button", name="Broadcast").is_disabled()
    ids = [m["id"] for m in state(page)["matches"]]
    for key in ids[:2]:
        rooms[key] = {"online": 3, "waiting": 0, "judges": 1, "stage": "Negotiation"}
    page.get_by_text("Reaches 2 connected rooms").wait_for()
    # The text box and its button share one line and leave room to type.
    box = announcement.bounding_box()
    button = page.get_by_role("button", name="Broadcast").bounding_box()
    assert box["width"] > 400 and abs(box["y"] - button["y"]) < 12
    announcement.press("Enter")
    page.locator("dialog").get_by_text("Lunch is at 1").wait_for()
    assert not sent
    click(page, "Cancel")
    assert announcement.input_value() == "Lunch is at 1"
    click(page, "Broadcast")
    # A failure says so and keeps the text. Rooms that left are not counted.
    broken.append("broadcast")
    click(page, "Send now")
    page.get_by_text("Rooms unavailable. Nothing was sent.").wait_for()
    broken.clear()
    # People still waiting to be admitted hear announcements too.
    rooms[ids[1]] = {"online": 0, "waiting": 4, "judges": 0}
    click(page, "Send now")
    page.get_by_text("Announcement sent to 2 connected rooms").wait_for()
    assert [(x["ids"], x["text"]) for x in sent] == [(ids[:2], "Lunch is at 1")]
    print("Broadcast OK")

    # Rooms in trouble are listed above the table, wherever they sit in it.
    page.get_by_text("1 room needs attention").wait_for()
    trouble = page.locator(".trouble li")
    trouble.get_by_text("Waiting for a judge").wait_for()
    rooms[ids[14]] = {"online": 2, "judges": 1, "help": ["Isla Chen"]}
    page.get_by_text("2 rooms need attention").wait_for()
    # A new room joins at the end, so buttons do not move under the cursor.
    last = trouble.last
    last.get_by_text("Isla Chen asked for help").wait_for()
    # Room names repeat across slots, so the time tells them apart.
    last.get_by_text("16 Jan · 11:30").wait_for()
    sent.clear()
    with page.expect_response("**/api/operations"):
        last.get_by_role("button", name="Mark resolved").click()
    page.wait_for_timeout(100)
    assert [(x["action"], x["ids"]) for x in sent] == [("resolve", [ids[14]])]
    # A failed check never claims that all is well.
    broken.append("inspect")
    visit(page, "live-control")
    page.get_by_text("Room status is out of date").wait_for()
    assert not page.get_by_text("No rooms need attention").count()
    print("Rooms needing attention OK")

    # Working through a search survives messages, dialogs and theme changes.
    page = start()
    for name, find, total in [
        ("registration", "Campbell", 64),
        ("judges", "Zhang", 12),
    ]:
        visit(page, name)
        search = page.get_by_role("searchbox")
        search.fill(find)
        rows = page.locator("tbody tr").count()
        assert 0 < rows < total
        page.get_by_text(f"{rows} of {total}").wait_for()
        page.locator("tbody").get_by_role("button", name="Edit").last.click()
        click(page, "Cancel")
        click(page, "Dark mode")
        click(page, "Light mode")
        page.locator("tbody").get_by_role(
            "button", name="Copy private access link"
        ).last.click()
        page.get_by_label("Close").or_(page.locator(".toast")).first.wait_for()
        assert search.input_value() == find
        assert page.locator("tbody tr").count() == rows
        page.keyboard.press("Escape")
        search.fill("nobody at all")
        click(page, "Clear search")
        assert page.locator("tbody tr").count() == total
    print("Search kept OK")

    # Settings ask before unsaved changes are lost, and Save stays in view.
    page = start(390, 844)
    visit(page, "results")
    click(page, "Toggle sidebar")
    page.locator("nav button", has_text="Settings").click()
    welcome = page.locator('[name="welcome"]')
    welcome.fill("Hello all")
    page.get_by_text("You have unsaved changes").wait_for()
    save = page.get_by_role("button", name="Save settings")
    assert save.bounding_box()["y"] < 844
    # The bar that holds Save must not cover the field being edited.
    box = welcome.bounding_box()
    bar = page.locator("form.changed > footer").bounding_box()
    assert box["y"] + box["height"] <= bar["y"]
    page.go_back()
    page.get_by_text("Leave without saving?").wait_for()
    click(page, "Keep editing")
    assert welcome.input_value() == "Hello all" and "page=settings" in page.url
    page.evaluate("scrollTo(0, 0)")
    click(page, "Toggle sidebar")
    page.locator("nav button", has_text="Teams").click()
    click(page, "Keep editing")
    # The menu gets out of the way of the form.
    page.locator("nav").wait_for(state="hidden")
    save.click()
    page.get_by_text("You have unsaved changes").wait_for(state="hidden")
    assert state(page)["welcome"] == "Hello all"
    welcome.fill("Not wanted")
    page.evaluate("scrollTo(0, 0)")
    click(page, "Toggle sidebar")
    page.locator("nav button", has_text="Teams").click()
    click(page, "Leave without saving")
    page.get_by_role("heading", name="Teams", exact=True).wait_for()
    page.go_back()
    page.get_by_role("heading", name="Settings", exact=True).wait_for()
    assert welcome.input_value() == "Hello all"
    print("Unsaved settings OK")

    # A refused form keeps its message beside the field until it is corrected.
    page = start(390, 844)
    data = state(page)
    form = link(page, data["public"])
    form.locator('[name="name"]').fill("New Person")
    form.locator('[name="email"]').fill(data["people"][0]["email"])
    form.locator('[name="uni"]').fill("Leeds")
    form.locator("fieldset input").first.check()
    click(form, "Register")
    message = form.locator("label", has_text="Already registered.")
    message.wait_for()
    email = form.locator('[name="email"]')
    assert email.evaluate("el => el === document.activeElement")
    assert email.get_attribute("aria-invalid") == "true"
    assert form.locator('[name="uni"]').input_value() == "Leeds"
    assert not form.locator(".toast").count()
    form.wait_for_timeout(5000)
    assert message.is_visible()
    email.fill("new.person@example.com")
    message.wait_for(state="hidden")
    # An error about no single field stays above the button.
    visit(page, "draw-schedule")
    click(page, "Generate draw")
    page.locator("dialog").get_by_role("button", name="Generate draw").click()
    page.get_by_role("alert").get_by_text("Round already drawn").wait_for()
    print("Form errors OK")

    assert not errors, errors
    browser.close()
