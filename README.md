# Task API — Submission

Solution for the "Untested API" take-home. This covers the tests, a bug report,
one bug fix, and a new `PATCH /tasks/:id/assign` feature.

**Live API:** https://the-untested-api-2j7q.onrender.com

> Hosted on Render's free tier, which spins the service down after ~15 minutes
> of inactivity. The first request after idle may take up to ~50 seconds to wake
> the server; subsequent requests are fast. Visiting the root URL (`/`) returns a
> small health-check JSON so you can confirm the service is up.

See [BUG_REPORT.md](./BUG_REPORT.md) for the full bug write-ups.

## Setup

Requires Node.js 18+.

```bash
npm install
npm start          # http://localhost:3000
npm test           # run the test suite
npm run coverage   # run tests with a coverage report
```

The data store is in-memory and resets on every restart.

## Project structure

```
src/
  app.js                  # Express app setup (exported for tests)
  routes/tasks.js         # Route handlers
  services/taskService.js # Business logic + in-memory store
  utils/validators.js     # Input validation helpers
tests/
  taskService.test.js     # Unit tests for the service
  tasks.routes.test.js    # Integration tests for the routes (supertest)
BUG_REPORT.md             # Bugs found through testing
```

## API

| Method   | Path                    | Description                                        |
|----------|-------------------------|----------------------------------------------------|
| `GET`    | `/tasks`                | List tasks. Supports `?status=`, `?page=`, `?limit=` |
| `POST`   | `/tasks`                | Create a task                                      |
| `PUT`    | `/tasks/:id`            | Update a task                                      |
| `DELETE` | `/tasks/:id`            | Delete a task (204)                               |
| `PATCH`  | `/tasks/:id/complete`   | Mark a task complete                              |
| `PATCH`  | `/tasks/:id/assign`     | Assign a task to a person                          |
| `GET`    | `/tasks/stats`          | Counts by status + overdue count                  |

### Task shape

```json
{
  "id": "uuid",
  "title": "string",
  "description": "string",
  "status": "todo | in_progress | done",
  "priority": "low | medium | high",
  "dueDate": "ISO string | null",
  "completedAt": "ISO string | null",
  "createdAt": "ISO string",
  "assignee": "string (present once assigned)"
}
```

Note: the original root README listed statuses as `pending | in-progress | completed`,
but the actual code uses `todo | in_progress | done`. The values above match the
code and ASSIGNMENT.md.

## Testing approach

- **Unit tests** (`taskService.test.js`) call the service functions directly to
  check business logic in isolation.
- **Integration tests** (`tasks.routes.test.js`) drive the Express app with
  supertest to check status codes and JSON responses end to end.
- The in-memory store is reset before each test so tests stay independent.
- Every endpoint has a happy path plus edge cases (not found, invalid input).

Coverage is above 95% on statements and lines. The only uncovered lines are the
`app.listen()` block and the generic error handler, which are not meaningfully
testable without forcing an artificial crash.

## Bugs

Two bugs were found through testing (details in [BUG_REPORT.md](./BUG_REPORT.md)):

1. **Pagination off-by-one** (fixed) — `getPaginated` used `offset = page * limit`,
   treating a 1-indexed API as 0-indexed, so page 1 skipped the first page of
   results. Fixed to `(page - 1) * limit`.
2. **Priority reset on complete** (reported, not fixed) — `completeTask` hardcodes
   `priority: 'medium'`, silently overwriting the task's priority. Reported with a
   suggested fix; left unfixed because the brief asks for a single fix.

## Feature: `PATCH /tasks/:id/assign`

Assigns a task to a person.

**Request**
```bash
curl -X PATCH http://localhost:3000/tasks/<id>/assign \
  -H "Content-Type: application/json" \
  -d '{"assignee": "Vanika"}'
```

**Responses**
- `200` with the updated task on success.
- `404` if the task does not exist.
- `400` if `assignee` is missing, not a string, or empty/whitespace-only.

### Design decisions

- **Empty or whitespace-only `assignee` is rejected (400).** An empty name is not
  a meaningful assignment, so it is treated as invalid input rather than silently
  storing a blank value. Validation lives in `validators.js` alongside the other
  validators, and the stored value is trimmed.
- **Missing or non-string `assignee` is rejected (400).** Keeps the field type
  predictable.
- **Reassignment is allowed.** Assigning an already-assigned task simply overwrites
  the previous assignee and returns the updated task. This is the simplest,
  least surprising behavior; a stricter `409 Conflict` was considered but not
  required by the brief and would make the endpoint harder to use.
- **Validation runs before the not-found check**, matching the existing pattern in
  the `PUT` and `complete` routes.

## Final note

**What I would test next with more time**
- Concurrency and ordering assumptions in the in-memory store (the API returns
  tasks in insertion order; a real datastore would not guarantee that).
- More pagination edge cases: `page`/`limit` of 0 or negative, non-numeric values,
  and pages beyond the end.
- Validation of `dueDate` formats more strictly (the current check accepts anything
  `Date.parse` can read, which is fairly loose).

**What surprised me in the codebase**
- `getByStatus` uses `status.includes(status)` (a substring match) rather than an
  equality check. It happens to work for the current valid statuses because none is
  a substring of another, but it is a latent bug waiting for a future status value.
- `completeTask` quietly resets `priority` to `medium`, which is easy to miss and
  only surfaced through a test.

**Questions I would ask before shipping to production**
- Should `assignee` reference a real user (an ID that is validated) rather than a
  free-text name?
- Should completing a task really be allowed to change other fields, or is the
  priority reset a genuine mistake?
- What is the expected behavior for pagination when parameters are out of range,
  and should the API return pagination metadata (total count, total pages)?
- Does the data need to persist across restarts? The in-memory store loses
  everything on restart.
