# UX improvement log

Kept by the `/improve-ux` command in `.claude/commands/improve-ux.md`. Severity uses the [NN/g scale](https://www.nngroup.com/articles/how-to-rate-the-severity-of-usability-problems/) from 0 to 4. These are expert reviews against the local demo, not user research.

## Open backlog

| Severity | Problem | Evidence |
|---|---|---|
| 3 | Secondary text and status labels fail contrast in light mode | axe: `#767988` on white is 4.32:1 |
| 3 | Tables do not adapt to phones | Scoring wraps a match name to about eight lines at 390 px |
| 2 | Three filters have no accessible name | axe `select-name` on Draw & schedule, Live control and Results |
| 2 | Server errors appear in a temporary toast, not beside the field | Duplicate email on the registration form |
| 2 | Optional registration fields are not marked | Registration form |
| 2 | A reload clears a part-filled registration form | Performed at 390 px |
| 2 | "Save as template" replaces the message being written | It now warns first, but the message cannot be kept and saved in one step |
| 2 | Leaving Settings discards unsaved changes without warning | Performed on Settings |
| 2 | After signing out, Back shows an owner sign-in message with no form | Found in review |
| 2 | "Open competition pack" in the meeting room takes the owner to the marketplace | Source: the link has no workspace address |
| 1 | Navigation items are buttons, so a screen cannot be opened in a new tab from the sidebar | Source |
| 1 | Font sizes drift, with many under 12 px | 22 pixel sizes across the stylesheets |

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
