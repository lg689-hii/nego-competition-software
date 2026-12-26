# UX improvement log

Kept by the `/improve-ux` command in `.claude/commands/improve-ux.md`. Severity uses the [NN/g scale](https://www.nngroup.com/articles/how-to-rate-the-severity-of-usability-problems/) from 0 to 4. These are expert reviews against the local demo, not user research.

## Open backlog

| Severity | Problem | Evidence |
|---|---|---|
| 3 | A helper can still replace someone's entry by adding a second one with the same email address | Performed in review. The form warns, and the full fix is in the question below |
| 2 | On phones the meeting toolbar needs a sideways swipe to reach "Scores", "Help" and "Settings" | Measured at 320 and 390 px |
| 2 | A judge's mistyped email address cannot be corrected | See the question below |
| 1 | A withdrawn competitor can register again through the public link | Found in review |
| 1 | Settings has 24 fields in one ungrouped form | Needs organisers to sort them first |
| 1 | A staff member who joined by private link copies that link when copying a menu item's address | Found in review. The address bar already shows it |

### Questions for the owner

- May the server edit people by their ID? It matches them by email, so a corrected address cannot be saved safely for judges, or for competitors without a student ID. This adds a field to the registration API, updates the stored address that partners name each other by, and needs an update on the VM. Cycle 11 blocks the harmful cases for organisers until then. Helpers can still replace an entry, because they cannot see addresses and only get a warning.

## Cycle 1 · 24 December 2026 · Unsent scores are no longer lost

**Problem and severity:** 4. A judge scoring on a phone lost the whole sheet by pressing Escape, tapping outside it, choosing Close or reloading. Nothing warned them. An independent reviewer also rated it 4.

**Evidence before:** all four actions were performed at 390 px and every value was empty afterwards. Score inputs had no accessible name. Focus stayed on the page behind the dialog.

**Guidance used:** [NN/g heuristics 3 and 5](https://www.nngroup.com/articles/ten-usability-heuristics/) (user control, error prevention) and the [ARIA modal dialog pattern](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/) (focus moves in, stays in and returns).

**Change:** dialogs use the native `<dialog>` element. Leaving an edited form asks first. Score sheets keep a draft in session storage, shared by the judge's page and the meeting room. Scores are labelled, show their maximum and add up as the judge types. A submitted sheet is described as final before it is sent.

**Alternatives rejected:** a warning alone, because it does not survive a reload or a dropped meeting. Local storage, because it would leave confidential scores on a shared computer after the tab closes. Saving drafts to the server, because it changes the API and stored data.

**Evidence after:** values survive all four actions. Axe nodes at 1280 px light fell from 510 to 413, but most of that is the page behind a dialog becoming inert, not better contrast. The review found two faults in the first version, both fixed: a rubric change could move a restored score to another criterion, and "Discard draft" had no undo.

**Still uncertain, needs real users:** whether judges trust a draft that lives only in one tab, and whether they reopen the emailed link in a new tab, where it will not appear.

## Cycle 2 · 24 December 2026 · Every workspace screen has an address

**Problem and severity:** 3. Reload always returned to Overview and Back left the site. During live events, coming back from a meeting lobby dropped the organiser on Overview instead of Live control. Nobody could send a colleague a link to a screen. An independent reviewer also rated it 3.

**Evidence before:** each case was performed at 1280 px. The tab title was the same on all 16 screens.

**Guidance used:** [NN/g heuristics 1 and 3](https://www.nngroup.com/articles/ten-usability-heuristics/) (visible status, user control) and WCAG 2.2 criteria [2.4.2 Page Titled and 2.4.3 Focus Order](https://www.w3.org/WAI/WCAG22/quickref/).

**Change:** screens use `?page=`, and private staff tokens stay in the fragment. The title names the screen, focus moves to its heading and the sidebar marks the current page. Back closes an open dialog first. Leaving the site with an edited dialog triggers the browser's own warning. Leaving a lobby returns to the screen it was opened from.

**Alternatives rejected:** path addresses such as `/judges`, because they need server routing changes. Fragment addresses, because the fragment already holds private access tokens.

**Evidence after:** reload, Back, Forward and leaving a lobby all return to the right screen, for owners and helper links. The review found that the phone sidebar stayed open on Back and that a lobby visit cost an extra Back press. Both are fixed.

**Still uncertain, needs real users:** when a dialog is the first thing opened after arriving, Back leaves the site after the browser's warning instead of closing the dialog.

## Cycle 3 · 24 December 2026 · Text is readable and controls are named on every screen

**Problem and severity:** 3. Anyone who had chosen dark mode met a sign-up dialog with near-black text on a near-black background. Secondary text and status labels also fell below the accessibility minimum on every light screen. An independent reviewer rated it 3, driven by the sign-up dialog.

**Evidence before:** the dialog heading was 1.28:1. Main secondary text was 4.32:1, green status labels 4.08:1 and sidebar headings 2.94:1, against a minimum of 4.5:1. The audit counted 510 failing nodes at 1280 px light across 25 views.

**Guidance used:** WCAG 2.2 criteria [1.4.3 Contrast, 2.1.1 Keyboard, 2.5.3 Label in Name, 2.5.8 Target Size and 4.1.2 Name, Role, Value](https://www.w3.org/WAI/WCAG22/quickref/).

**Change:** seven stray greys became one token, and status colours became named pairs. The public site always uses its light palette. Filters, wide tables, the calendar and meeting controls have names and keyboard access. Meeting buttons now use the same words on screen and for screen readers, and Send is large enough to tap. `tests/ux_audit.py` fails on any automated WCAG A or AA violation.

**Alternatives rejected:** a dark version of the public site, because the illustrations and cards have no dark design. Changing each failing element alone, because the stray colours were the cause.

**Evidence after:** zero automated violations across 29 views, at two widths and in both themes. The review found that a zero count hid several faults, including an overdue colour that never applied and a meeting room the audit never opened. Those were fixed and the audit now covers the meeting room and an empty calendar.

**Still uncertain:** automated checks find only some accessibility problems. No screen reader was used, and the match dialog and disabled states were not checked.

## Cycle 4 · 24 December 2026 · Tables become cards on a phone

**Problem and severity:** 3. An organiser on a phone could not see most row actions, such as editing a competitor or joining a room, without discovering that the table scrolled sideways. Match names wrapped to about eight lines.

**Evidence before:** at 390 px, 256 controls sat outside the Registration table, 48 on Judges, 48 on Live control and 32 on Teams. Up to 309 px of a table was hidden.

**Guidance used:** WCAG 2.2 criteria [1.4.10 Reflow and 1.3.1 Info and Relationships](https://www.w3.org/WAI/WCAG22/quickref/).

**Change:** up to 760 px, the shared `table()` shows each row as a card. Each table says which columns need a label and which take a full line. The table roles stay in place for assistive technology. Buttons in cards are at least 36 px high. Draft message checkboxes now say whose message they select.

**Alternatives rejected:** a fixed first column, because actions would still be hidden. Hiding less important columns, because organisers would lose data. A separate phone list for each screen, because twelve tables would each need two versions.

**Evidence after:** no table hides a control or scrolls at 320, 390 or 700 px. Average Scoring rows fell from 262 to 125 px and Live control from 267 to 212 px. Registration rows grew from 73 to 122 px, so that page is longer. The browser test and the audit both fail if controls are hidden again.

**Review:** the reviewer found that long judge names overflowed, that printed pages turned into cards, and that hidden empty cells shifted columns for screen readers. All three were fixed and tested.

**Still uncertain:** checked in Chromium only, with no real phone or screen reader. Whether organisers find the longer Registration list slower is a question for real users.

## Cycle 5 · 25 December 2026 · Confirmations say what will happen

**Problem and severity:** 3. An organiser could publish results with no match scored. The dialog did not mention it, and there is no way to unpublish. A competitor who withdrew was not told that their private link would stop working, and then saw an error with their old page still on screen. Every confirmation button said "Confirm".

**Evidence before:** performed on the sample event with 0 of 16 matches scored. Publishing succeeded after "Publish standings?" and "Confirm". After withdrawing, the page still offered "Join meeting" and a reload said the link had expired.

**Guidance used:** [NN/g heuristic 5](https://www.nngroup.com/articles/ten-usability-heuristics/) (error prevention) and the project rule to confirm only what is hard to reverse and to state who is affected.

**Change:** the publish dialog counts matches without a final score, says who will see the results and that they cannot be unpublished, and its button reads "Publish incomplete results" when that is the case. Withdrawing explains the effect and ends on a clear page. Each confirmation button names its action.

**Alternatives rejected:** blocking publication until every match is scored, because a match can be abandoned and the organiser must still finish.

**Evidence after:** `tests/flows_browser.py` covers both flows. `tests/market_browser.py` now clicks "Remove listing" instead of "Confirm", because the label changed on purpose.

**Still uncertain:** whether organisers want to publish one round at a time. That would change stored data, so it is not attempted here.

## Cycle 6 · 25 December 2026 · Broadcasts show their reach before sending

**Problem and severity:** 3. One click on "Broadcast" interrupted every room in view, with no chance to check the text. If nobody was connected, the page still said "Announcement sent to connected rooms", so an organiser could believe people had been told.

**Evidence before:** performed on the sample event with no meeting open. The success message appeared and Enter in the text box did nothing.

**Guidance used:** [NN/g heuristics 1 and 5](https://www.nngroup.com/articles/ten-usability-heuristics/) (visibility of status, error prevention).

**Change:** the control says how many rooms are connected and is disabled when there are none. Broadcast, or Enter, opens a short check with the text and the number of rooms, and the button reads "Send to 12 connected rooms". It sends only to those rooms.

**Alternatives rejected:** an undo delay, because an urgent notice should not wait and a delivered notice cannot be recalled.

**Evidence after:** `tests/flows_browser.py` checks that nothing is sent before confirmation, that Cancel keeps the text and that only connected rooms receive it.

**Still uncertain:** whether the extra step slows organisers down during a real event.

## Cycle 7 · 25 December 2026 · Rooms needing help come first

**Problem and severity:** 3. During an event an organiser had to scan every row for a small badge. With 16 rooms on a phone, a help request in the tenth match was about 2,000 px down the page.

**Evidence before:** simulated room states for 16 matches. Rooms with a help request, a connection issue and no judge were all below the first screen at 390 px and at 1280 px.

**Guidance used:** [NN/g heuristic 1](https://www.nngroup.com/articles/ten-usability-heuristics/) (visibility of system status) and the project rule that each screen first answers what needs attention.

**Change:** a short list above the table names each room in trouble, its time slot and the reason, marks help requests in red, and offers "Join meeting" and "Mark resolved". A screen reader hears the count change. The time slot matters because room names repeat across slots.

**Alternatives rejected:** sorting the table, because rows would move under the organiser's finger every five seconds.

**Evidence after:** three simulated rooms in trouble fit on the first screen at both widths. With 16 in trouble the list itself is about 1,500 px long on a phone. `tests/flows_browser.py` checks the list, the time slot and that resolving affects one room.

**Review of cycles 6 and 7:** a reviewer rated two faults 4 and 3. A room of people waiting with no judge was reported as fine, and broadcasts skipped people still waiting to be admitted, who used to receive them. A failed check also claimed that no rooms needed attention, a partly failed broadcast could be repeated, and new rooms moved the buttons. All were fixed in cycle 9's commit.

**Review of cycle 5:** a reviewer found that long names clipped the confirm button on a phone, that rounds with no draw were not mentioned before publishing, that the warning ignored dark mode and that withdrawing was not announced. All were fixed here.

**Still uncertain:** simulated room states were used, not a real event with many rooms.

## Cycle 8 · 25 December 2026 · Searching for a person survives the next step

**Problem and severity:** 3. An organiser who searched Registration or Judges lost the search each time a message appeared, a dialog closed or the theme changed. Copying links for 16 people from one university meant searching 16 times. A search with no match said "No entries yet", as if nobody had registered.

**Evidence before:** searching "Campbell" showed 16 of 64 rows. After copying one link the box was empty and all 64 rows were back.

**Guidance used:** [NN/g heuristics 3, 7 and 9](https://www.nngroup.com/articles/ten-usability-heuristics/) (control, efficiency, recovery).

**Change:** the cause was that these two screens were rebuilt from scratch on every update. They now keep their state. The count reads "16 of 64 competitors", and an empty search names the text and offers "Clear search".

**Alternatives rejected:** saving the search in the address, because it would put people's names in shared links and browser history.

**Evidence after:** `tests/flows_browser.py` repeats the search through a dialog, a theme change and a copied link on both screens.

**Still uncertain:** nothing further known.

## Cycle 9 · 25 December 2026 · Settings are not lost by leaving

**Problem and severity:** 3. Leaving Settings discarded every unsaved change without a word. The form has 24 fields and Save sits below them all, so on a phone it was easy to change a field and leave without seeing it.

**Evidence before:** edited the welcome message, opened Results and came back. The change was gone.

**Guidance used:** [NN/g heuristics 1, 3 and 5](https://www.nngroup.com/articles/ten-usability-heuristics/) and WCAG 2.2 [2.4.11 Focus Not Obscured](https://www.w3.org/WAI/WCAG22/quickref/).

**Change:** after the first edit, a bar with "You have unsaved changes" and Save stays in view, clear of the field being edited. Leaving by the menu, Back, reload or closing the tab asks first.

**Alternatives rejected:** saving each field at once, because a half-typed date or team size would affect a running event.

**Evidence after:** `tests/flows_browser.py` checks the menu, Back, Keep editing, saving and leaving on a phone. The first version let the bar cover the edited field, which the test now prevents.

**Still uncertain:** whether 24 settings should be grouped. That needs organisers to sort them.

## Cycle 10 · 25 December 2026 · Errors stay beside the field

**Problem and severity:** 3. When the server refused a form, the reason appeared in a message at the edge of the screen for 4.5 seconds. On a phone the registration form is about three screens long, so a student could miss it and see a form that seemed to do nothing.

**Evidence before:** submitted a used email on the registration form. Five seconds later nothing on the page explained the refusal, and focus was still on the button.

**Guidance used:** [GOV.UK error message](https://design-system.service.gov.uk/components/error-message/) and WCAG 2.2 [3.3.1 Error Identification](https://www.w3.org/WAI/WCAG22/quickref/).

**Change:** the shared `Form` keeps the reason until the person edits. If it concerns one field, it appears beside that field, which takes focus. Otherwise it appears above the button. Every value is kept.

**Alternatives rejected:** a longer message at the edge of the screen, because it still would not say which field to correct. New error codes from the server, because that changes the API contract. The field is matched from the message instead.

**Evidence after:** `tests/flows_browser.py` checks both kinds on a phone, five seconds after the refusal. The audit caught a first version that also recoloured status labels in dark mode.

**Still uncertain:** a reworded server message would lose its field and appear above the button.

## Cycle 11 · 25 December 2026 · One person's entry cannot overwrite another's

**Problem and severity:** 4. The server matches people by email address and replaces what it finds. Adding a competitor with an address already in use replaced the other person's name and university. Correcting a mistyped address left two entries for one person, who could then be drawn twice.

**Evidence before:** both were performed in a sample workspace. "Different Human", added with a used address, replaced "Typo Person". Correcting one address turned one entry into two.

**Guidance used:** [NN/g heuristics 5 and 9](https://www.nngroup.com/articles/ten-usability-heuristics/) (error prevention, recovery).

**Change:** the organiser's form names the person who already has the address or student ID and stops. A changed address is accepted only when a saved student ID proves it is the same person. Otherwise the form says what to do first.

**Alternatives rejected:** editing by ID on the server is the real fix. It was written and then reverted before any commit, because it changes the API and stored data. It is now a question for the owner.

**Evidence after:** `tests/forms_browser.py` tries both cases, follows the advice in the message and checks that nobody else's entry changed.

**Review of cycles 8 and 9:** the reviewer kept both. Closing the broadcast check during a slow or partly failed send could send the text twice, and an edit made while Settings were saving was not protected. Both are fixed here, and the count of rooms now stays current.

**Still uncertain:** CSV import still updates people with the same address, as its form says it will.

## Cycle 12 · 25 December 2026 · Registering says what is missing and what comes next

**Problem and severity:** 3. A student could register without ticking any times and was never told that this rules out a match. Nothing marked which fields were optional. A reload cleared a part-filled form. The final page gave one sentence and an internal message about "drafts".

**Evidence before:** registered on a phone with no times ticked. The form accepted it and ended with "Contact Cambridge Law Society for your personal access link".

**Guidance used:** [GOV.UK confirmation pages](https://design-system.service.gov.uk/patterns/confirmation-pages/) (say what happens next and who to contact) and [NN/g heuristics 1 and 5](https://www.nngroup.com/articles/ten-usability-heuristics/).

**Change:** the first attempt with no times stops and explains. A second attempt registers anyway. Optional fields say so in every form. Reloading a part-filled form asks first. The final page names the next steps, the address the link goes to and the times chosen. Signing out also asks about unsaved Settings.

**Alternatives rejected:** making a time compulsory, because dates can be undecided. Saving the form in the browser, because dietary and access needs are sensitive and computers are shared.

**Evidence after:** `tests/forms_browser.py` follows the whole journey on a phone.

**Still uncertain:** phones often close a tab without asking, so a part-filled form can still be lost there.

## Cycle 13 · 25 December 2026 · Judges are not swapped without a choice

**Problem and severity:** 3. Editing a match with no judge ticked saved without complaint, and the server chose a judge itself. The organiser was only told to review notices. The form never showed how many were chosen or that nobody was free.

**Evidence before:** unticked the only judge on a sample match and saved. Another judge was assigned and an "Assignment cancelled" email was drafted for the first.

**Guidance used:** [NN/g heuristics 1 and 5](https://www.nngroup.com/articles/ten-usability-heuristics/) (visibility of status, error prevention).

**Change:** the form counts "1 of 1 chosen", stops when the number is wrong and says when no judge is free. A judge who is also free at the new time stays ticked. Dragging a match says that its judges and room can change.

**Alternatives rejected:** choosing a judge automatically and saying so, because removing somebody from a panel should be the organiser's decision.

**Evidence after:** `tests/flows_browser.py` checks that nothing is saved until one judge is chosen.

**Review of cycles 10 and 11:** the reviewer kept both and rated two gaps 4. The check for a used address relied on a list that could be out of date, so it now asks the server first. Helpers cannot see addresses, so no browser check can protect them. Their form now warns them, and the full fix is in the questions for the owner. A broadcast could still be repeated by reopening the check during a slow send. The advice for people who already have a match led nowhere. Both are fixed.

**Still uncertain:** whether a drag should ask before it changes judges.

## Cycle 14 · 25 December 2026 · A lost connection looks like a lost connection

**Problem and severity:** 3. With no connection, opening a workspace showed a form asking for the "Workspace owner key" and no way to retry. An organiser on venue Wi-Fi could think their access had been removed. Pages already open went stale without saying so. Empty tables all said "No entries yet", which did not explain what fills them.

**Evidence before:** blocked the connection and reloaded. The page showed the reason, the key form and "Explore competitions", which also forgets the open event.

**Guidance used:** [NN/g heuristics 1 and 9](https://www.nngroup.com/articles/ten-usability-heuristics/) (visibility of status, recovery).

**Change:** a connection or server fault offers only "Try again" and reopens by itself when the connection returns. An open page says "No connection. These details are from 14:05". An expired link suggests asking the organiser for a new one. Nine empty tables say why they are empty and what to do next.

**Alternatives rejected:** full offline use, because stored briefs would be readable by the next person on a shared computer.

**Evidence after:** `tests/forms_browser.py` cuts the connection, restores it and visits seven empty screens.

**Still uncertain:** a connection that is slow but not lost is only noticed when a request fails.

## Cycle 15 · 25 December 2026 · Personal pages start with the next match

**Problem and severity:** 2. A competitor's page put "Withdraw" above their matches and never said which side they were on. Times had no time zone. A judge saw two equally strong buttons on every match, whether or not it had been played. The organiser's match window had seven buttons in one group, two of them primary. Published results gave personal pages two main headings.

**Evidence before:** screenshots at 390 px of a competitor's page, a judge's page and the match window.

**Guidance used:** [NN/g heuristics 6 and 8](https://www.nngroup.com/articles/ten-usability-heuristics/) (recognition, minimalist design) and [W3C heading guidance](https://www.w3.org/WAI/tutorials/page-structure/headings/).

**Change:** matches come first, with the time zone, the side and labelled judges. Briefs and results follow. Changing availability, solo options and withdrawing sit at the end under "Your details". A judge's main button is "Join meeting" before a match and "Score sheet" after it. The match window groups its actions into the match, its status and telling people. The hint about dragging is hidden on touch screens.

**Alternatives rejected:** hiding "Withdraw" in a menu, because someone who needs it should still find it.

**Evidence after:** `tests/flows_browser.py` checks the order, the side and the judge's main button before and after a match.

**Still uncertain:** whether judges look for the score sheet before the match ends.

## Cycle 16 · 25 December 2026 · A match without a judge can still be edited

**Problem and severity:** 4. If no judge was free at a match's time, "Edit match" turned the whole app into a blank page. That is the moment an organiser most needs it. The fault is older than these cycles and was found by the reviewer of cycle 13. Any fault in any screen blanked everything, with no way back.

**Evidence before:** the reviewer withdrew a match's judge with nobody else free, then chose "Edit match". The page went white.

**Guidance used:** [NN/g heuristics 5 and 9](https://www.nngroup.com/articles/ten-usability-heuristics/).

**Change:** the current time always stays in the form, which says that too few judges are free and what to do. It names a judge who is not free at a new time. Dragging a match keeps its judges, or opens this form if they are not free there. Dropping it where it was does nothing. A fault in one screen or window now shows a message there and leaves the menu working.

**Alternatives rejected:** disabling "Edit match", because the organiser needs it to find another time.

**Evidence after:** `tests/flows_browser.py` repeats the reported case, both drags and a deliberate fault.

**Review of cycles 12 and 13:** the reviewer kept both. Besides the blank page, Enter on a tick box could register a student without times, and new announcement text could be confused with one still being sent. Both are fixed.

**Still uncertain:** faults are not reported to anyone. Error reporting would be a form of analytics, so it needs the owner's decision.

## Cycle 17 · 25 December 2026 · Any brand colour stays readable

**Problem and severity:** 2. A pale brand colour made white button labels and coloured links unreadable. `#ffd400` gave 1.43:1 where text needs 4.5:1. Field edges were faint in both themes, so it was hard to see where to type.

**Evidence before:** 1.34:1 for field edges in light mode and 1.65 to 1.89:1 in dark mode, where 3:1 is needed. The dark competition picture had a hard rectangular edge.

**Guidance used:** WCAG 2.2 [1.4.3 Contrast](https://www.w3.org/WAI/WCAG22/quickref/) and [1.4.11 Non-text Contrast](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html).

**Change:** `accent.js` keeps the organiser's colour and works out a readable label, link, edge and hover shade for each theme. Field edges are now 3.4:1 in light mode and 3.6:1 in dark mode. Dark calendar days outside the month look different, and the picture fades into the page.

**Alternatives rejected:** refusing pale colours, because it would change what the settings API accepts and take away a society's own colour. This settles the earlier question for the owner.

**Evidence after:** `tests/accent.test.js` checks twelve colours, from white to black. It caught a first version that failed for mid-greys. `tests/forms_browser.py` measures the field edges.

**Still uncertain:** the meeting room and the public marketplace keep their own colours and were not changed.

## Cycle 18 · 25 December 2026 · Small text and small targets

**Problem and severity:** 2. The audit counted 517 pieces of text under 12 px on a desktop and 489 on a phone, including every status label. 187 controls on a desktop were under 24 px high, among them the "Slots" link on each person. Two screens scrolled sideways at 320 px.

**Evidence before:** the counts above, across 29 views. A new script named each control and rule.

**Guidance used:** WCAG 2.2 [2.5.8 Target Size](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html) (24 px) and [1.4.10 Reflow](https://www.w3.org/WAI/WCAG22/Understanding/reflow.html) (320 px).

**Change:** no text is under 12 px. Links, task ticks and board titles are at least 24 px high. A long screen title shortens in the phone header instead of pushing the page wide. The search hint shows "Ctrl K" away from Apple devices.

**Alternatives rejected:** a larger base size everywhere, because it would lengthen every table on a phone for little gain.

**Evidence after:** text under 12 px went from 517 to 0 on a desktop. The phone count of 25 is the search icon, whose hidden label the audit counts once per view. Small targets went from 187 to 31 and from 67 to 33. Overflow is 0 at 320 px on all 16 organiser screens.

**Review of cycles 14 to 16:** the reviewer kept all three. The withdrawal message contradicted itself, a dropped connection cleared a half-typed sign-in key, and a link revoked during an outage kept saying "No connection". All are fixed. Pages also refresh when someone returns to the tab.

**Still uncertain:** the meeting toolbar needs a sideways swipe on phones, as before, and people may miss "Scores" and "Help".

## Cycle 19 · 25 December 2026 · Small dead ends

**Problem and severity:** 2. Saving a template opened a second window and threw away the message being written. After signing out, Back led to "sign in as the workspace owner" with no way to do it. "Open competition pack" in a meeting took the owner to the public marketplace. Menu items could not be opened in a second tab, which organisers need when they run several screens.

**Evidence before:** these were the last items in the backlog. The first two had been performed in earlier reviews and the others were read in the source.

**Guidance used:** [NN/g heuristics 3 and 7](https://www.nngroup.com/articles/ten-usability-heuristics/) (control, efficiency) and the [ARIA link pattern](https://www.w3.org/WAI/ARIA/apg/patterns/link/).

**Change:** a template is named and saved inside the message window, which says when it replaces another. The signed-out page has "Sign in". The pack link opens the owner's workspace. Menu items are real links with the same order and names, so Ctrl or Cmd and click opens a new tab.

**Alternatives rejected:** saving unfinished messages automatically, because they can hold personal details on a shared computer.

**Evidence after:** `tests/forms_browser.py` saves a template, opens a menu item in a new tab and follows the sign-in button. Three older scripts looked for menu buttons. They now look for links with the same names, and check the same things as before.

**Still uncertain:** the pack link for an owner was checked in the source, not in a live meeting.

## Final reviews · 25 December 2026

Cycles 17, 18 and 19 were each kept by an independent reviewer. The last reviewer also walked through a draw, a registration, a score sheet and publication at 390 px, and compared the safeguards with the version before cycle 5. They found nothing above severity 1 there and no weakened safeguard. No server code changed.

Fixed afterwards: a part-filled registration was lost if registration closed while the student was in another tab. A long brand name slid under the competition switcher. The dark picture still showed an edge, a pale brand colour hid tick boxes, and "Negotiate!" broke across lines at 320 px. The reviewer opened the meeting's pack link as an organiser and as a judge, and it now goes to Briefs for the organiser.

Not checked in any cycle: Safari, Firefox, real phones, screen readers, real email or real users.
