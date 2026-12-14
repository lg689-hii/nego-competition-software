# Requirements

These requirements come from running real competitions in 2026–27: a 50+ person freshers' competition run with a sponsoring firm, an Oxford–Cambridge intervarsity with about 40 teams across two days, and the design of a transactional M&A competition. Each section starts with the **pain point** it fixes.

Priority: **P0** is the MVP, **P1** comes soon after, **P2** is later.

---

## 1. Organisations, events and roles

**Pain:** competitions are often co-run by two societies (e.g. Cambridge × Oxford, Cambridge × KCL). Organisers work from a shared inbox and have to keep each other updated by hand.

| # | Requirement | Pri |
|---|---|---|
| 1.1 | An organisation (society) has several organisers, all with equal admin rights | P0 |
| 1.2 | A competition can be **co-hosted by two or more organisations**, with organisers from each | P1 |
| 1.3 | Roles: Organiser, Judge, Competitor, Sponsor viewer (read-only stats), Subcommittee helper (limited admin) | P0 |
| 1.4 | Competition settings: name, sponsor, format (negotiation / moot / M&A drafting + negotiation), team size (1–3, solos allowed), online / in-person / hybrid, time zone | P0 |
| 1.5 | Clone last year's competition as a template (rounds, rubric, email templates) | P1 |
| 1.6 | Audit log of who changed what (pairings, scores, emails sent) | P1 |

## 2. Registration and availability

**Pain:** sign-up and availability were two separate forms. People named partners who never signed up, submitted twice, gave a sign-up day that contradicted their availability, or gave no availability at all. All of this had to be reconciled by hand.

| # | Requirement | Pri |
|---|---|---|
| 2.1 | **One form** for registration and availability: name, email, university, college, student ID (e.g. CRSid), year, experience level, and slot availability as checkboxes | P0 |
| 2.2 | Partner field: register **as a team** (the partner gets an invite link to confirm), **solo – pair me**, or **solo – compete alone** | P0 |
| 2.3 | Flag a named partner who hasn't confirmed by a deadline, and remind both people automatically | P0 |
| 2.4 | Spot duplicate entries (same email or ID): the latest one wins, and the organiser sees a diff | P0 |
| 2.5 | Competitors can change their own availability up to a cut-off date, then it locks | P0 |
| 2.6 | Optional fields: dietary requirements (for firm lunches and dinners), accessibility needs, photo consent | P0 |
| 2.7 | Cap on teams, waitlist, and automatic promotion from the waitlist when someone withdraws | P1 |
| 2.8 | Eligibility rules (e.g. freshers only, set universities only) checked against email domains (`cam.ac.uk`, `*.ox.ac.uk` college subdomains, `kcl.ac.uk`) | P1 |
| 2.9 | Import existing sign-ups from Google Forms / Microsoft Forms CSV, with column mapping | P0 |

## 3. Team formation

**Pain:** solo sign-ups had to be paired by hand within the same university and by shared availability. People who withdrew left partners stranded.

| # | Requirement | Pri |
|---|---|---|
| 3.1 | Automatic pairing of solo sign-ups: **same university**, at least one shared slot, balanced experience, avoid same college if requested | P0 |
| 3.2 | The organiser can override any pairing; the system re-checks availability | P0 |
| 3.3 | Withdrawal flow: the remaining partner chooses to re-pair or compete solo, and the pairings update | P0 |
| 3.4 | Every team shows warnings (no availability given, partner unconfirmed, solo, conflicting answers) | P0 |

## 4. Draw, scheduling and rooms

**Pain:** building the draw needed a constraint solver (most cross-university matches, no availability clashes, matches spread evenly across slots). After that, every late change meant editing a spreadsheet and checking clashes by hand.

| # | Requirement | Pri |
|---|---|---|
| 4.1 | Define rounds and time slots (e.g. Sat 10:00, Sat 11:30, Sun 10:00, Sun 11:30, plus spare slots) and round length (45 min / 90 min) | P0 |
| 4.2 | **Constraint-based draw**: no availability clashes; the most **cross-institution** matches in intervarsity events; no same-college matches where possible; even spread across slots; capacity per slot capped by the number of judges available | P0 |
| 4.3 | Odd number of teams: choose a bye, a three-way, or a swing team | P0 |
| 4.4 | **Move a match**: drag it to another slot; the system shows only slots where both teams *and* a judge are free | P0 |
| 4.5 | Knockout rounds: progression by cumulative score, with seeded brackets (quarters, semis, final) | P0 |
| 4.6 | Power-paired later rounds and no repeat opponents | P1 |
| 4.7 | Rooms: physical rooms (venue, capacity) or online rooms (Zoom meetings, see §10) | P0 |
| 4.8 | Each match's view shows teams, time, room or link, judges, the brief set, and status (scheduled / live / done / scored) | P0 |
| 4.9 | A slot-coverage dashboard: matches per slot against judges per slot, with thinly covered slots in red | P0 |

## 5. Briefs and confidential information

**Pain:** briefs were emailed as attachments. Large files (a 3.5 MB rubric) went over mail attachment limits. Release times were set by hand for each day, and judges sometimes didn't have both sides' briefs.

| # | Requirement | Pri |
|---|---|---|
| 5.1 | Upload a **general brief** plus a **confidential brief for each side** (e.g. Party A / Party B) | P0 |
| 5.2 | Access control: a team sees only the general brief and its own side's brief. Judges see everything, plus judge-only material (crib sheet, valuation matrix, ZOPA notes) | P0 |
| 5.3 | **Scheduled release** for each round or slot (e.g. "2 pm the day before", "one week before" for the flagship), with an automatic notification | P0 |
| 5.4 | Files are shared as **secure links, never attachments**, which avoids attachment size limits | P0 |
| 5.5 | Watermark each team's downloads with the team name, to deter leaks | P1 |
| 5.6 | Several brief sets per competition (different problems for prelims, semis and final) | P0 |
| 5.7 | Written submissions (e.g. term sheets drafted before the negotiation): a team upload with a deadline, forwarded to that match's judges | P1 |
| 5.8 | Brief library shared between partner societies (reuse briefs that have been tested) | P2 |

## 6. Judges

**Pain:** judges come from several pools (past semifinalists, students in later years, sponsor practitioners for knockouts). Some can only do part of a day. A partner institution may fail to provide judges at short notice, and replacements are needed within hours. Judge packs (briefs, rubric, link) were put together by hand, and pieces were sometimes missing.

| # | Requirement | Pri |
|---|---|---|
| 6.1 | A judge pool with tags (student / practitioner / sponsor-firm / external), institution and college, and experience | P0 |
| 6.2 | **Invite judges** with a template email and a link to a sign-up page where they tick the slots they can do. Partial days are allowed | P0 |
| 6.3 | Conflict detection: same college or institution as a team, a former teammate, or the judge competing in the same event | P0 |
| 6.4 | Allocation: judges per match (1–2), balanced across slots; sponsor practitioners can be reserved for knockouts | P0 |
| 6.5 | **Judge pack** generated automatically for each match: both sides' briefs, judge-only notes, rubric, the meeting link or room, team names, and the score sheet link | P0 |
| 6.6 | **Replacement flow**: when a judge drops out, show free judges for that slot and send an "urgent cover" request to a shortlist. The first to accept gets the slot | P1 |
| 6.7 | Judges can check in on the day; a no-show alert goes to organisers | P1 |
| 6.8 | Keep the judge pool from year to year (with consent) | P1 |

## 7. Scoring and feedback

**Pain:** judges filled in Word rubrics and emailed them, or uploaded them to a shared Drive folder. Organisers then downloaded and parsed each file, added the scores up by hand, and chased missing sheets one by one. Some judges sent written feedback but no scores.

| # | Requirement | Pri |
|---|---|---|
| 7.1 | **Configurable rubric**: criteria, max points, and grouping into parts (e.g. 8 criteria, 41 points: Part 1/25 and Part 2/16), with anchored descriptors for each band | P0 |
| 7.2 | A **mobile score sheet** for each judge and match: scores for each team, written feedback for each team, and private notes for organisers | P0 |
| 7.3 | **Independent scoring before conferral**: a judge can't see a co-judge's scores until both have submitted | P1 |
| 7.4 | Validation: every criterion filled in, scores within range; feedback can be required | P0 |
| 7.5 | **Missing-score tracker**: one view of matches done but not scored, with a one-click reminder to that judge | P0 |
| 7.6 | Automatic totals, averages across judges, and configurable tie-breaks | P0 |
| 7.7 | Ethics or misrepresentation **deductions**, separate from the banded criteria | P1 |
| 7.8 | Optional scored self-analysis or reflection component | P2 |
| 7.9 | Outcome scoring against the point values in the confidential briefs (joint gain and individual gain) | P2 |
| 7.10 | Teams receive their feedback after the round closes (anonymised by judge if the organiser chooses) | P1 |
| 7.11 | Import scores from the legacy .docx rubric (to cover the switch-over period) | P2 |

## 8. On-the-day operations

**Pain:** last-minute changes (slot moves, solo competitors, disconnections) were handled across WhatsApp, email and spreadsheets at the same time.

| # | Requirement | Pri |
|---|---|---|
| 8.1 | **Live control panel**: every match in the current slot with its status, judges checked in, and links | P0 |
| 8.2 | Incident log for each match (disconnection, late team, rules query) that judges and organisers can add to and that is visible to the scoring review | P1 |
| 8.3 | One-click change notice to everyone affected by an edit (both teams and the judges) | P0 |
| 8.4 | Announcements to all competitors, all judges, or a single slot | P0 |

## 9. Communications (email)

**Pain:** about 77 personalised emails for one event (partner, slot, brief timing). Replies were needed in the same thread. Everything had to go out as drafts first so a human could approve before sending. Emails came from a shared society mailbox with a fixed sign-off. The tone had to stay neutral when a partner institution changed plans.

| # | Requirement | Pri |
|---|---|---|
| 9.1 | **Template library** with merge fields: `{first_name}`, `{partner_name}`, `{partner_email}`, `{slot}`, `{brief_release}`, `{meeting_link}`, `{judge_names}`, etc. | P0 |
| 9.2 | **Conditional blocks** in templates (e.g. "we paired you" only for solos; a different brief-release line for Saturday and Sunday) | P0 |
| 9.3 | **Preview, then approve**: every bulk send shows rendered emails for each recipient, and a person must confirm before anything sends | P0 |
| 9.4 | Send from the **society's own mailbox** (see §10.2). Replies land in the organisers' normal inbox and threads are kept | P0 |
| 9.5 | Organisation-level signature and sign-off (e.g. "Name and Name, Society Competitions") | P0 |
| 9.6 | **Automatic emails**: registration confirmation, partner invite, pairing and slot assignment, brief release, reminders (24 h and 1 h), change notices, results, feedback ready | P0 |
| 9.7 | Delivery log for each recipient (sent / bounced / opened if available) | P1 |
| 9.8 | Calendar invite (.ics) attached to slot emails, generated from the actual match data so **dates can't be wrong** | P0 |
| 9.9 | Judge thank-you emails with a **unique link for each judge** (e.g. a gift voucher), and a per-judge flag to leave sponsor-firm staff out of gifts for compliance reasons | P1 |
| 9.10 | WhatsApp or SMS for urgent day-of notices | P2 |

## 10. Integrations

### 10.1 Zoom (P0 for online rounds)

**Pain:** one Zoom link was shared for the whole weekend and had the wrong date. Breakout rooms had to be set up and moved by hand. Co-host and breakout features only appeared after enabling settings on the website **and restarting** the meeting, and judges sometimes needed host rights.

| # | Requirement | Pri |
|---|---|---|
| 10.1.1 | Connect the society's Zoom account with OAuth | P0 |
| 10.1.2 | **Create one Zoom meeting per match** (default) or one per slot with breakout rooms (option) | P0 |
| 10.1.3 | Set the meeting topic, start time and length from the match, with the correct time zone | P0 |
| 10.1.4 | Pre-set meeting options: waiting room, judges as **alternative hosts / co-hosts**, recording off by default | P0 |
| 10.1.5 | Pre-flight check: warn if the account lacks the features the event needs (paid licence, co-host, breakout rooms turned on) **before** the day | P0 |
| 10.1.6 | The link appears automatically in the team email, judge pack, .ics invite and live control panel | P0 |
| 10.1.7 | Moving a match **updates the Zoom meeting** and sends a new invite | P0 |
| 10.1.8 | Attendance from Zoom reports (who joined, when) feeds the incident log | P2 |
| 10.1.9 | Microsoft Teams and Google Meet as other providers, using the same interface | P2 |

Notes:
- **One meeting per match is the default** because Zoom's breakout pre-assignment only works when participants are signed in with the exact email addresses that were pre-assigned. Student users often aren't, so they end up unassigned.
- Concurrent meetings on one Zoom licence are limited. The pre-flight check must count simultaneous matches against the host accounts available, and offer the per-slot breakout-room mode when they run short.
- Use Zoom's user-managed OAuth app type (each society connects its own account). A published multi-tenant app needs Zoom Marketplace review.

### 10.2 Email (P0)

| # | Requirement | Pri |
|---|---|---|
| 10.2.1 | **Google Workspace / Gmail connector**: OAuth into the society mailbox (e.g. `competitions@society.org`), send as that address, keep threads (`In-Reply-To` / `References`) | P0 |
| 10.2.2 | **Microsoft 365 / Outlook connector** (Graph `Mail.Send`) for societies on Microsoft | P1 |
| 10.2.3 | Fallback: a transactional provider (Resend, Postmark or SES) sending from a verified domain, with `Reply-To` set to the society mailbox | P0 |
| 10.2.4 | Rate limiting and batching for bulk sends (Gmail has daily sending limits) | P0 |
| 10.2.5 | Bounce handling: bad addresses (e.g. the wrong Oxford college subdomain) are flagged on the person's record | P1 |
| 10.2.6 | Optional: read replies to show "unanswered" flags for each person | P2 |

Notes:
- Google classes the Gmail scopes differently. `gmail.send` is lighter to get approved. Draft and read scopes (`gmail.compose`, `gmail.modify`, `gmail.readonly`) are *restricted* and need a paid security assessment. **The MVP sends only**, and drafts or approval happen inside this app (9.3). Check the current classification before applying.
- Never send attachments over about 3 MB: link to the app's file storage instead (5.4).

### 10.3 Other integrations

| # | Requirement | Pri |
|---|---|---|
| 10.3.1 | CSV import and export everywhere (sign-ups, draw, scores, results) | P0 |
| 10.3.2 | Google Calendar / Outlook calendar sync for organisers and judges | P1 |
| 10.3.3 | Google Drive / OneDrive: export the results pack and brief archive | P2 |
| 10.3.4 | Payments (Stripe) for paid-entry competitions | P2 |

## 11. Results, sponsors and after the event

**Pain:** finding out who reached the semi-finals meant searching old emails. Sponsors wanted participation figures and social media content, and winners' dinners needed dietary information.

| # | Requirement | Pri |
|---|---|---|
| 11.1 | Leaderboard for each round, progression announcement, and the final results page | P0 |
| 11.2 | Results export (CSV / PDF) | P0 |
| 11.3 | **Sponsor report**: sign-ups, universities represented, rounds, judge-hours, winners. It can be shared as a link | P1 |
| 11.4 | Social media kit: winners, photos, sponsor mention, key stats | P2 |
| 11.5 | Certificates for winners and participants (PDF) | P2 |
| 11.6 | Post-event feedback survey to competitors and judges | P1 |

## 12. Data protection and security

| # | Requirement | Pri |
|---|---|---|
| 12.1 | UK GDPR: a privacy notice on the sign-up form and only the data that's needed | P0 |
| 12.2 | **Retention**: personal data of competitors and judges is deleted or anonymised a set time after the event (default 12 months). Judge-pool consent is opt-in | P0 |
| 12.3 | Confidential briefs are stored encrypted, accessed through signed URLs, and every download is logged | P0 |
| 12.4 | OAuth tokens (Zoom, Gmail) are encrypted at rest; least-privilege scopes; access can be revoked from settings | P0 |
| 12.5 | A data-processing agreement template for societies (the society is the controller, the app is the processor) | P1 |
| 12.6 | Data subject requests: export or delete a person's data | P1 |

---

## Lessons from real events, as design rules

1. **Everything goes out as a draft first.** Nothing is sent without an organiser's explicit confirmation.
2. **Generate, don't type.** Dates, links, names and slots in any message come from the data, never from free text.
3. **One source of truth.** The draw, judge allocation, meeting links and emails all read from the same match records, so a change in one place updates everything.
4. **Assume late changes.** Moving a match, replacing a judge or handling a withdrawal must each take under a minute and notify the right people.
5. **Chasing is a feature.** Missing scores, unconfirmed partners and missing availability are surfaced automatically, with one-click reminders.
