# NNN — <Feature title>: Requirements

**Status:** draft · **Spec:** NNN · **Updated:** YYYY-MM-DD
**Author:** architect (via `/spec`) · **Approver:** <user>

## 1. Context
What problem is this solving, for whom, and why now? Link the PLAN.md phase and any issue or conversation.

## 2. Goals and non-goals
- **Goals:** …
- **Non-goals:** … (things a reader might assume are included but are not)

## 3. Actors
Which of `security`, `ta`, `admin`, candidate, interviewer, operator (whoever deploys and runs the system) are involved.

## 4. User stories and acceptance criteria

IDs continue the global numbering in [docs/SDD.md §3](../../docs/SDD.md#3-requirements-traceability). Criteria use EARS:
`WHEN <trigger> THE SYSTEM SHALL …` · `WHILE <state> …` · `IF <unwanted condition> THEN THE SYSTEM SHALL …` · `WHERE <option> …` · `THE SYSTEM SHALL …`

### FR-n — <short name>
**Story:** As a <role>, I want <capability>, so that <benefit>.

| ID | Acceptance criterion |
|---|---|
| AC-n.1 | WHEN … THE SYSTEM SHALL … |
| AC-n.2 | IF … THEN THE SYSTEM SHALL … |

## 5. Non-functional requirements
Reference existing `NFR-n` IDs from the SDD, or add new ones with a measurable target.

| ID | Requirement | Target |
|---|---|---|
| NFR-n | … | … |

## 6. Privacy and data
New personal data collected? Its class (see SDD §5.5), purpose, retention, who can see it. "None" is a valid answer.

## 7. Open questions
Numbered. The architect stops here until the user answers them.
1. …

## 8. Approval
- [ ] Requirements approved by the user (date, name)
