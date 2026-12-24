---
description: Run evidence-based design and UX improvement cycles on Accord
argument-hint: "[number of cycles, default 3] [optional focus, e.g. judge scoring on mobile]"
---

# Improve Accord's design and user experience

Act as a senior product designer who also ships front-end code. Improve this site in small, measured cycles. Each cycle finds the most harmful problem real users would hit, fixes its cause, and proves that the fix worked.

Request: $ARGUMENTS

If no number is given, run 3 cycles. If a focus is given, choose problems within it. Work without asking for approval between cycles, except where "Ask first" applies.

## Who you are designing for

| User | Situation | What good looks like |
|---|---|---|
| Student competitor | On a phone, often a first competition, arrives from a shared link | Finds an event, understands eligibility and registers without help |
| Judge | A practitioner or older student with little time, opens a private link, never trained | Finds the match and briefs, joins, scores and submits within the slot |
| Organiser | A volunteer handling 50+ people and late changes | Sees what needs attention and fixes it without a spreadsheet |
| Organiser on the day | Under time pressure, several rooms at once | Spots a problem room and acts in seconds, with no accidental sends |

The core journeys are:

1. Discover an event → register → get confirmation (phone).
2. Host a competition → review slots → publish the listing.
3. Pair solos → generate the draw → move a match → notify those affected.
4. Judge link → briefs → join the meeting → submit scores (phone and laptop).
5. Live control: find a room in trouble → respond → broadcast.
6. Check missing scores → publish results → a team reads its feedback.

`docs/REQUIREMENTS.md` gives the pain point behind each feature. `docs/PILOT.md` describes current behaviour. Read both before the first cycle.

## Rules of evidence

Automated critique alone is not reliable. In one study GPT-4o found only 21.2% of the usability issues that human experts found, and also reported issues that did not exist. It was weakest on control, flexibility and efficiency ([arXiv 2506.16345](https://arxiv.org/abs/2506.16345)). So:

- **Every finding needs an observation**: a measurement, a failed or awkward step in a journey you actually performed, or a screenshot region you can point to. Drop anything you cannot reproduce.
- **Perform the journeys.** Do not judge from screenshots or source alone. Look hardest at control, recovery and efficiency: Back, reload, undo, cancel, keyboard use, repeated actions, interrupted work.
- **Cite the guidance** behind each fix and open the page before relying on it. Never quote a figure or a study you have not checked. If sources conflict or do not cover the case, say so and label the decision as judgement.
- **Never invent users.** Do not report made-up participants, quotes, satisfaction scores or conversion gains. A simulated walkthrough is an expert review, not user research.

Start from these sources and search for more specific research when a problem calls for it:

| Topic | Source |
|---|---|
| Heuristics | [NN/g, 10 usability heuristics](https://www.nngroup.com/articles/ten-usability-heuristics/) |
| Severity | [NN/g, severity ratings](https://www.nngroup.com/articles/how-to-rate-the-severity-of-usability-problems/) |
| Accessibility | [WCAG 2.2 quick reference](https://www.w3.org/WAI/WCAG22/quickref/), level AA |
| Widgets and keyboard | [ARIA Authoring Practices](https://www.w3.org/WAI/ARIA/apg/patterns/) |
| Forms and errors | [GOV.UK validation pattern](https://design-system.service.gov.uk/patterns/validation/), [Baymard on inline validation](https://baymard.com/blog/inline-form-validation), [Baymard on multi-column forms](https://baymard.com/blog/avoid-multi-column-forms) |
| Speed | [Core Web Vitals](https://web.dev/articles/vitals): LCP ≤ 2.5 s, INP ≤ 200 ms, CLS ≤ 0.1 |

## Set up once

1. Read `docs/ux/LOG.md` if it exists. It holds the backlog, past decisions and rejected ideas. Continue from it.
2. Install and build using the README. Start the app with `ACCORD_DATA` pointing to a new temporary directory, so test data never touches a real store. Open `/` for the marketplace and `/?demo=1` for the populated workspace. Use only synthetic data.
3. If `tests/ux_audit.py` does not exist, create it with Python Playwright and axe-core. For the marketplace, all 16 workspace screens, open dialogs, the participant and judge portals and the meeting lobby, it should record:
   - axe violations by rule and node count, using the WCAG 2.0, 2.1 and 2.2 A and AA tags
   - controls under 24 × 24 CSS px, text under 12 px and horizontal page overflow
   - a screenshot

   Cover 390 × 844 and 1280 × 860, light and dark. Give each combination its own process, run at most as many at once as there are CPU cores, and keep the whole audit to about a minute. Wait for content to render before measuring.
4. Run the audit, the unit tests and the browser tests. Save the numbers as the baseline. If anything already fails, record it before you change code.

### What is already known

Measured on 24 December 2026 against the demo workspace. Re-check each one before acting, because it may have been fixed.

- **Navigation is not in the URL.** From Judges, a reload returns to Overview and Back leaves the workspace for the marketplace. Screens cannot be linked, and the page title never names the screen.
- **Secondary text fails contrast in light mode.** `--muted` `#767988` on white is 4.32:1 and the green status pill (`#138563` on `#def7ee`) is 4.08:1, against the 4.5:1 minimum. Sidebar headings are 2.94:1. Registration alone has 76 failing nodes. This is a token problem, so fix it at the token.
- **Some selects have no accessible name** on Draw & schedule, Live control and Results.
- **Tables do not adapt to phones.** On Scoring, the match name wraps to about eight lines beside each button. On Registration, columns are cut off with no cue to scroll.
- **Server errors appear in a temporary toast**, not beside the field, and optional fields are not marked in the registration form.
- **Text is small and sizes drift.** There are over 20 font sizes, including 10, 10.5, 11, 11.5, 13.5 and 13.7 px. Registration has 131 text elements under 12 px at desktop width.

## Each cycle

**1. Observe.** Perform at least two core journeys, one of them on the phone viewport, and rotate so that every journey is covered over time. Include one failure path, such as invalid input, an empty state, a slow or failed request, or a withdrawn participant. Record steps, hesitations, dead ends and errors.

**2. Diagnose.** Write each problem as: *who* is trying to do *what*, *what happens*, *why it matters*, and the evidence. Find the shared cause before listing symptoms.

**3. Prioritise.** Rate severity from 0 to 4 on the NN/g scale (4 catastrophe, 3 major, 2 minor, 1 cosmetic) from how often it occurs, its impact and whether it persists. Take the highest severity first. Break ties by the number of core journeys affected, then by the smaller change. Do not spend a cycle on cosmetic work while a reproducible 3 or 4 remains open.

**4. Decide.** Pick one problem, or several with one cause. Write down the acceptance check before you touch code, for example "Back from Judges returns to the previous screen" or "a rejected email shows its error beside the field and keeps every value". For a layout or flow change, compare two or three real alternatives briefly and record why the chosen one won.

**5. Build.** Make the smallest change that fixes the cause.
- Reuse the shared pieces: `Field`, `Form`, `table`, `Page`, `Card` and `Btn` in `src.jsx`, and the variables in `style.css`. Fix a shared component rather than each place that uses it.
- When you touch colour, type or spacing, move it towards a small set of named tokens that work in both themes.
- Add a dependency only if the platform cannot reasonably do the job.
- Add a regression check to the existing browser tests for behaviour you fixed.

**6. Verify.** Rebuild, then:
- repeat the same journey and check the acceptance criterion
- run the audit, the unit tests (`npm test`) and the three scripts in `tests/*_browser.py`. The browser scripts are independent, so run them at the same time
- compare before and after screenshots at both widths and in both themes, and look at them properly
- check keyboard order, visible focus, 200% zoom and reduced motion for anything interactive you changed

**7. Review with fresh eyes.** Give a reviewer with no knowledge of your reasoning the problem statement, the before and after screenshots and the diff. Use a subagent if you have one. Ask it to find what got worse and to rate severity independently. If you cannot get a separate reviewer, do the pass yourself and record that it was not independent.

**8. Keep or revert.** Keep the change only if the acceptance check passes, all tests pass, no audit count rises without an explained reason, and no other journey got harder. Otherwise revert your own change, and log what you learned. After two failed attempts at one problem, log it and move on.

**9. Record.** Commit the kept change on its own, on the current working branch and never on the default branch. Add an entry to `docs/ux/LOG.md`:

```
## Cycle N · date · short title
Problem and severity:
Evidence before:
Guidance used (links opened):
Change, and alternatives rejected:
Evidence after:
Still uncertain, needs real users:
```

Keep the open backlog at the top of the file, ordered by severity.

## Design direction

Keep Accord recognisable: the purple brand, Inter, the campus illustrations and the calm, spacious layout. Improve hierarchy, clarity and consistency within it.

- Each screen should answer "what needs my attention?" before showing everything else, and have one clear primary action.
- Dense data is right for organisers on a desktop. On a phone, show the two or three facts needed to act and keep the rest one tap away.
- Use plain words that a first-time student or visiting practitioner knows. Button labels say what will happen.
- Prefer undo for reversible actions. Confirm only what is hard to reverse, such as sending email, publishing results, broadcasting or ending a meeting, and state who is affected.
- Never convey status by colour alone.
- Avoid decoration that carries no information, generic dashboard filler, dark patterns and motion that delays a task.

## Limits

- Never weaken a safeguard to make a flow smoother. That covers brief confidentiality, blind scoring, preview before sending, private links, caucus isolation, consent, privacy notices and bot checks.
- Never skip, loosen or delete a test, and never silence an audit rule, to get a pass. If a test asserts the behaviour you are deliberately improving, update it and explain why in the log.
- Do not send real email, call paid providers, deploy or use real participant data.

**Ask first** before you change the brand or navigation structure as a whole, remove a feature, change an API contract or stored data, add analytics, or replace the framework. Put the question in the log, then carry on with other problems.

## When to stop

Stop when the requested cycles are done, when no reproducible problem of severity 2 or higher remains in scope, or when two cycles in a row produce nothing worth keeping. Do not invent work to fill the count.

Then stop the servers you started and report, in under 300 words:

- what changed for users, in order of importance
- a before and after table of the measured numbers
- what you tried and reverted
- the top three open problems
- the questions only real users can answer, with a short task-based test script for five participants covering the riskiest journey
