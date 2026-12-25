"""Browser checks for actions that are hard to undo during an event."""

from flows import click, flows, state, visit

with flows() as (start, link):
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
    assert not tab.get_by_text("send you a new one").count()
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
    page.wait_for_timeout(100)
    # People still waiting to be admitted hear announcements too.
    rooms[ids[1]] = {"online": 0, "waiting": 4, "judges": 0}
    click(page, "Send now")
    page.get_by_text("Announcement sent to 2 connected rooms").wait_for()
    assert [(x["ids"], x["text"]) for x in sent] == [(ids[:2], "Lunch is at 1")]
    # Closing the check during a slow send cannot send twice, and a send that
    # stops halfway carries on with the rooms that have not had it.
    crowd = start()
    data = state(crowd)
    first = data["matches"][0]
    data["matches"] = [{**first, "id": f"m{i}"} for i in range(50)]
    crowd.route("**/api/state", lambda route: route.fulfill(json=data))
    calls = []

    def many(route):
        body = route.request.post_data_json
        if body["action"] == "broadcast":
            calls.append(len(body["ids"]))
            if len(calls) == 2:
                return route.fulfill(status=503, json={"detail": "Rooms unavailable."})
            if len(calls) == 3:
                crowd.wait_for_timeout(700)
        route.fulfill(json={k: {"online": 2, "judges": 1} for k in body["ids"]})

    crowd.route("**/api/operations", many)
    visit(crowd, "live-control")
    crowd.get_by_label("Announcement").fill("Ten minutes left")
    crowd.get_by_text("Reaches 50 connected rooms").wait_for()
    click(crowd, "Broadcast")
    click(crowd, "Send now")
    crowd.get_by_text("It reached 40 connected rooms").wait_for()
    click(crowd, "Cancel")
    click(crowd, "Broadcast")
    crowd.get_by_text("10 connected rooms still to reach").wait_for()
    click(crowd, "Send now")
    click(crowd, "Cancel")
    # Reopening while it is still on its way offers no second send.
    click(crowd, "Broadcast")
    crowd.get_by_role("button", name="Sending…").click()
    crowd.get_by_text("Announcement sent to 50 connected rooms").wait_for()
    crowd.locator("dialog").wait_for(state="hidden")
    assert calls == [40, 10, 10], calls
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

    # Judges are never swapped without the organiser choosing them.
    page = start()
    visit(page, "draw-schedule")
    before = state(page)["matches"][0]
    page.locator("button.match").first.click()
    click(page, "Edit match")
    form = page.locator("dialog form")
    form.get_by_text("1 of 1 chosen").wait_for()
    form.locator("input:checked").uncheck()
    click(page, "Save & draft notices")
    form.get_by_role("alert").get_by_text("Choose one judge").wait_for()
    assert state(page)["matches"][0]["judges"] == before["judges"]
    form.locator("input[type=checkbox]").last.check()
    form.get_by_text("1 of 1 chosen").wait_for()
    assert not form.get_by_role("alert").count()
    click(page, "Save & draft notices")
    page.get_by_text("Match saved.").wait_for()
    after = [m for m in state(page)["matches"] if m["id"] == before["id"]][0]
    assert len(after["judges"]) == 1
    print("Judge choice OK")

    # A personal page starts with the matches and says which side you are.
    page = start(390, 844)
    data = state(page)
    match = data["matches"][0]
    person = [p for p in data["people"] if p["team"] == match["teams"][1]][0]
    tab = link(page, person["token"])
    assert tab.locator("h1").count() == 1
    tab.get_by_text("You are side B").wait_for()
    card = tab.locator(".portal fieldset").first.bounding_box()
    away = tab.get_by_role("button", name="Withdraw").bounding_box()
    assert card["y"] < 420 and away["y"] > card["y"] + card["height"]
    judge = [j for j in data["judges"] if j["id"] in match["judges"]][0]
    tab = link(page, judge["token"])
    first = tab.locator(".portal fieldset").first
    assert first.locator(".primary").all_inner_texts() == ["Join meeting"]
    page.evaluate(
        """(id) => fetch("/api/action", { method: "POST", headers: {
          "Content-Type": "application/json", "X-Accord": "1" }, body:
          JSON.stringify({ op: "status", id, status: "Done" }) })""",
        match["id"],
    )
    tab.reload()
    first.wait_for()
    assert first.locator(".primary").all_inner_texts() == ["Score sheet"]
    print("Personal pages OK")

    # A match whose time has lost its judges can still be edited, and moving it
    # asks about judges instead of swapping them.
    page = start()
    match = state(page)["matches"][0]
    slot = match["slot"]
    later = next(
        s["id"]
        for s in state(page)["slots"]
        if s["round"] == "Preliminary round 1" and s["id"] != slot
    )

    extra = {}

    def drag(card, target):
        """Hold a match over a time until the app marks it as allowed."""
        section = page.locator(f'[data-slot="{target}"]')
        card.hover()
        page.mouse.down()
        section.locator("h3").hover()
        page.locator(f'[data-slot="{target}"].valid').wait_for()
        section.locator("h3").hover()
        page.mouse.up()

    def options(route):
        body = route.request.post_data_json
        if body["op"] != "options":
            return route.continue_()
        others = [j["id"] for j in state(page)["judges"] if j["id"] not in match["judges"]]
        route.fulfill(json={**extra, later: others[:2]})

    page.route("**/api/action", options)
    visit(page, "draw-schedule")
    page.locator("button.match").first.click()
    click(page, "Edit match")
    form = page.locator("dialog form")
    form.get_by_text("Not enough judges are free at this time").wait_for()
    click(page, "Save & draft notices")
    form.get_by_text("Choose a time when enough judges are free").wait_for()
    form.locator('[name="slot"]').select_option(later)
    form.get_by_text("is not free at this time").wait_for()
    page.keyboard.press("Escape")
    click(page, "Discard")
    page.locator("dialog").wait_for(state="hidden")
    card = page.locator("button.match").first
    drafts = len(state(page)["drafts"])
    extra[slot] = match["judges"]
    drag(card, slot)
    page.wait_for_timeout(300)
    assert len(state(page)["drafts"]) == drafts
    drag(card, later)
    form.get_by_text("is not free at this time").wait_for()
    assert state(page)["matches"][0]["slot"] == slot
    print("Edit without judges OK")

    # A fault in one screen leaves the menu and the other screens working.
    page = start()
    data = {**state(page), "activity": None}
    page.route("**/api/state", lambda route: route.fulfill(json=data))
    page.goto(page.url.split("?")[0] + "?demo=1&page=activity")
    page.get_by_role("alert").get_by_text("Something went wrong here").wait_for()
    page.locator("nav button", has_text="Teams").click()
    page.get_by_role("heading", name="Teams", exact=True).wait_for()
    print("Faults contained OK")
