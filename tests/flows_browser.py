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

    def operations(route):
        body = route.request.post_data_json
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
    click(page, "Send to 2 connected rooms")
    page.get_by_text("Announcement sent to 2 connected rooms").wait_for()
    assert [(x["ids"], x["text"]) for x in sent] == [(ids[:2], "Lunch is at 1")]
    print("Broadcast OK")

    # Rooms in trouble are listed first, wherever they sit in the table.
    page.get_by_text("No rooms need attention").wait_for()
    rooms[ids[12]] = {"online": 2, "judges": 0, "stage": "Negotiation"}
    rooms[ids[14]] = {"online": 2, "judges": 1, "help": ["Isla Chen"]}
    page.get_by_text("2 rooms need attention").wait_for()
    first = page.locator(".trouble li").first
    first.get_by_text("Isla Chen asked for help").wait_for()
    # Room names repeat across slots, so the time tells them apart.
    first.get_by_text("16 Jan · 11:30").wait_for()
    sent.clear()
    first.get_by_role("button", name="Mark resolved").click()
    page.wait_for_function("() => true")
    assert [(x["action"], x["ids"]) for x in sent] == [("resolve", [ids[14]])]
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

    assert not errors, errors
    browser.close()
