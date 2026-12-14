# Competition Manager

Software for running student negotiation and mooting competitions, from registration to results. It replaces the usual mix of spreadsheets, email threads and shared drives.

## The problem

University law societies run negotiation and mooting competitions every term. Organisers keep doing the same manual work:

- collecting team registrations and payments
- pairing teams across rounds without repeat match-ups
- sending **confidential role briefs** so each side sees only its own instructions
- finding and allocating judges, and handling conflicts of interest
- collecting score sheets and adding up the results
- announcing results and progression

## MVP scope (winter 2026–27)

1. **Competition setup**: rounds, dates, format (negotiation or moot), scoring rubric
2. **Team registration**: a public sign-up form, team members, a cap on numbers, a waitlist
3. **Pairings**: random or seeded first round, power-paired later rounds, no repeat opponents
4. **Brief distribution**: upload a general brief plus confidential briefs per side, so each team can open only its own
5. **Judge management**: judge sign-up, availability, conflict flags (same college or institution), allocation per room
6. **Scoring**: a mobile-friendly score sheet for each judge, with automatic tallies and tie-breaks
7. **Results**: a leaderboard, progression to the next round, and an exportable CSV

## Out of scope for the MVP

- Payments (start with manual or Stripe payment links)
- Live video or hybrid rounds
- Sponsor and firm portals

## Target users

- **Organisers**: competitions officers at university law societies (CULS, Oxford, KCL and others)
- **Teams**: student competitors
- **Judges**: practitioners from sponsoring firms and students in later years

## Business model (working hypothesis)

- A per-event licence (about £50–200), or
- a sponsor-funded model, where firms pay for branding on the competition page

## Status

Idea and scoping stage. See [`docs/ROADMAP.md`](docs/ROADMAP.md).
