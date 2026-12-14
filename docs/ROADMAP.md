# Roadmap

Requirement numbers refer to [`REQUIREMENTS.md`](REQUIREMENTS.md).

## Week 1: Validate and set up
- [ ] Show REQUIREMENTS.md to 5 organisers (law, negotiation, mooting and arbitration societies; at least one Oxford and one London society) and re-rank the P0s
- [ ] Ask: which mailbox and Zoom set-up does each society actually have (Gmail or Outlook; free or paid Zoom)?
- [ ] Choose the stack and hosting; set up auth, the database, file storage and email sending
- [ ] Register the Zoom OAuth app and the Google OAuth app (start Google verification early, because it takes weeks)

## Week 2: Registration and teams
- [ ] Organisations, organisers, competitions (1.1, 1.3, 1.4)
- [ ] One registration and availability form, partner invite and confirmation, duplicate handling (2.1–2.6)
- [ ] CSV import from Google Forms (2.9)
- [ ] Automatic pairing of solos and withdrawal flow (3.1–3.4)

## Week 3: Draw, briefs and judges
- [ ] Slots, rounds, rooms (4.1, 4.7)
- [ ] Constraint-based draw, odd-team handling, move-a-match (4.2–4.4)
- [ ] Brief sets with per-side access control and scheduled release (5.1–5.4, 5.6)
- [ ] Judge pool, sign-up page, conflict checks, allocation, judge packs (6.1–6.5)

## Week 4: Communications and Zoom
- [ ] Template library with merge fields and conditional blocks (9.1, 9.2)
- [ ] Preview-and-approve bulk sending; Gmail connector plus transactional fallback (9.3, 9.4, 10.2.1, 10.2.3, 10.2.4)
- [ ] Automatic emails and .ics invites (9.6, 9.8)
- [ ] Zoom: one meeting per match, co-hosts, pre-flight check, updates when a match moves (10.1.1–10.1.7)

## Week 5: Scoring, live ops and pilot
- [ ] Rubric builder, mobile score sheet, missing-score tracker, totals and tie-breaks, knockouts (7.1, 7.2, 7.4–7.6, 4.5)
- [ ] Live control panel, change notices, announcements (8.1, 8.3, 8.4)
- [ ] Results and exports; privacy notice and retention (11.1, 11.2, 12.1–12.4)
- [ ] **Pilot** at a Lent-term competition (or a full dry run with dummy data) and collect feedback

## After the pilot (P1)
Co-hosting between organisations, Outlook connector, blind scoring, judge replacement flow, incident log, sponsor report, delivery log, judge thank-you flow, feedback to teams.

## Open questions
- Will societies pay directly, or does the money have to come from sponsors?
- How many simultaneous matches do societies run, compared with the number of paid Zoom hosts they have?
- Is Google's verification for `gmail.send` workable for a small app, or should the default be a transactional provider with Reply-To set to the society mailbox?
- How much do rubrics differ between negotiation, mooting and arbitration (and should there be preset rubrics)?
