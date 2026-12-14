# Data model (draft)

```
Organisation ─┬─< Organiser (User)
              ├─< Integration (zoom | gmail | m365 | resend …, encrypted tokens)
              └─< CompetitionHost >─ Competition      (many-to-many: co-hosting)

Competition ─┬─< Round ─< Slot ─< Match >─┬─ Team (side A)
             │                            ├─ Team (side B, nullable: bye)
             │                            ├─< MatchJudge >─ Judge
             │                            ├── Room (physical | MeetingLink)
             │                            ├─< ScoreSheet ─< CriterionScore
             │                            └─< Incident
             ├─< BriefSet ─< BriefFile (general | side_a | side_b | judge_only, release_at)
             ├── Rubric ─< Criterion (part, max_points, descriptors)
             ├─< Registration ─> Person
             ├─< Team ─< TeamMember ─> Person
             ├─< JudgeAvailability (judge, slot)
             ├─< EmailTemplate
             └─< Message ─< MessageRecipient (status, provider_message_id, thread_id)

Person:    name, email, institution, college, student_id, year, experience,
           dietary, accessibility, consents, retention_until
Judge:     person, type (student|practitioner|sponsor|external), firm,
           gift_eligible, pool_consent
Availability: person × slot (registration form)
MeetingLink: provider, external_id, join_url, host_url, start, duration, settings
```

## Key constraints
- A team's members share at least one slot with the match slot.
- Judge ∉ conflicts(team A ∪ team B) (same college or institution, or competing in the event).
- One active judge assignment per judge per slot.
- BriefFile access: `side_a` only for team A members and judges; `judge_only` only for judges and organisers.
- Score sheets are hidden from co-judges until both are submitted (when blind scoring is on).
