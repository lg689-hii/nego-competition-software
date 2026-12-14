# Competition Manager

Software for running student negotiation and mooting competitions, from registration to results. It replaces the usual mix of Google Forms, spreadsheets, Word rubrics, shared Drive folders, one Zoom link and dozens of hand-written emails.

## The problem

University law societies run negotiation and mooting competitions every term, often co-hosted with another university and a sponsoring law firm. In practice organisers:

- reconcile separate sign-up and availability forms, with duplicates, unconfirmed partners and contradictory answers
- pair solo sign-ups and build a draw by hand, or with a one-off solver script
- email confidential briefs as attachments and run into attachment size limits
- recruit judges from several pools, cover last-minute drop-outs and send judge packs one by one
- set up Zoom meetings and breakout rooms by hand, and sometimes send links with the wrong date
- collect Word score sheets by email or Drive, add them up by hand and chase missing ones
- write 50–80 personalised emails per event, each drafted, checked and sent from a shared inbox

## What it does

| Area | Summary |
|---|---|
| Registration | One form for sign-up and availability; team, pair-me or solo; partner confirmation; duplicate handling |
| Team formation | Automatic pairing of solos by university and shared availability; withdrawal handling |
| Draw | A constraint solver for clashes, cross-institution matches, slot balance and judge capacity; drag a match to move it |
| Briefs | General and confidential briefs for each side, judge-only notes, scheduled release, secure links |
| Judges | Pools, slot sign-up, conflict checks, allocation, automatic judge packs, replacement flow |
| Scoring | A configurable rubric, mobile score sheets, blind scoring, a missing-score tracker, automatic totals |
| Live ops | Control panel for each slot, incident log, one-click change notices |
| Email | Merge templates, preview and approve before sending, sent from the society's own Gmail or Outlook, .ics invites |
| Zoom | One meeting per match created automatically, judges as co-hosts, pre-flight licence check, updates when a match moves |
| Results | Leaderboards, knockout progression, sponsor report, exports |
| Data protection | UK GDPR notice, retention limits, encrypted briefs and tokens |

The full spec is in [`docs/REQUIREMENTS.md`](docs/REQUIREMENTS.md) (with priorities P0, P1 and P2). The draft schema is in [`docs/DATA_MODEL.md`](docs/DATA_MODEL.md).

## Target users

- **Organisers**: competitions officers at university law, negotiation and mooting societies
- **Teams**: student competitors
- **Judges**: students in later years and practitioners from sponsoring firms
- **Sponsors**: law firms, who see read-only participation and results reports

## Business model (working hypothesis)

- A per-event licence (about £50–200), or a yearly society plan
- A sponsor-funded model, where firms pay for branding and the sponsor report

## Status

Requirements stage. See [`docs/ROADMAP.md`](docs/ROADMAP.md).
