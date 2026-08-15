# Bug Report — The Untested API

All bugs below were discovered through tests, not by guessing. Each entry
records the expected behavior, what actually happens, how it was found, the
root cause in the code, and what a fix would look like.

Status legend:
- **DISCOVERED** — proven by a failing/​documenting test, not yet fixed.
- **FIXED** — fixed on Day 2 Part B, test now green.

---

## Bug 1 — Pagination is off by one page (1-indexed API treated as 0-indexed)

**Status:** FIXED (Day 2 Part B)

**Location:** `src/services/taskService.js`, `getPaginated()`

```js
const getPaginated = (page, limit) => {
  const offset = page * limit;          // <-- bug is here
  return tasks.slice(offset, offset + limit);
};
```

**Expected behavior:**
The API exposes pagination as `?page=1&limit=10`, where `page=1` is the first
page. `getPaginated(1, limit)` should return the first `limit` tasks.

**Actual behavior:**
With 3 tasks and `getPaginated(1, 2)`, the function returns 1 task, and it is
the *third* task, not the first two. Page 1 skips the entire first page of
results.

**How it was discovered:**
Unit test `getPaginated() page 1 returns the first N tasks` created 3 tasks and
asserted page 1 (limit 2) returns the first 2. It failed:
`Expected length: 2, Received length: 1`, and the single returned item was the
last task. A second test documents that page 2 (limit 2) returns an empty
array instead of the third task.

**Root cause:**
`offset = page * limit` assumes pages are 0-indexed. For a 1-indexed API,
`page=1` produces `offset = 1 * limit`, so the first `limit` items are skipped.

Trace with `page=1, limit=2`, tasks at indexes 0,1,2:
- `offset = 1 * 2 = 2`
- `tasks.slice(2, 4)` → index 2 only → the third task.

**What the fix looks like:**
```js
const offset = (page - 1) * limit;
```
Check: `(1-1)*2 = 0` → `slice(0,2)` → first two tasks. Page 2 → `(2-1)*2 = 2`
→ `slice(2,4)` → third task. Correct.

**Fix applied:** changed `offset` to `(page - 1) * limit` in `getPaginated()`.
The page-1 unit test (which already asserted the correct behavior) now passes,
the page-2 test was updated to assert the remaining task, and the route-level
pagination test now asserts the first two tasks. Full suite is green.

---

## Bug 2 — Completing a task silently overwrites its priority

**Status:** DISCOVERED (reported, not fixed — Day 2 fixes only Bug 1)

**Location:** `src/services/taskService.js`, `completeTask()`

```js
const completeTask = (id) => {
  const task = findById(id);
  if (!task) return null;

  const updated = {
    ...task,
    priority: 'medium',   // <-- unexpected: resets priority on completion
    status: 'done',
    completedAt: new Date().toISOString(),
  };
  ...
};
```

**Expected behavior:**
Completing a task should set `status='done'` and stamp `completedAt`. It should
NOT change unrelated fields. A task created with `priority='high'` should still
be `high` after completion.

**Actual behavior:**
`completeTask()` hardcodes `priority: 'medium'`, so completing any task resets
its priority to medium and loses the original value.

**How it was discovered:**
Integration test `PATCH /tasks/:id/complete overwrites priority to medium` created
a `high` priority task, completed it, and observed `priority` came back as
`medium`. The test asserts the current (buggy) behavior on purpose so it stands
as documentation.

**Root cause:**
An explicit `priority: 'medium'` in the object spread inside `completeTask()`.
Almost certainly a copy-paste or leftover default; nothing in the brief says
completion should touch priority.

**What the fix would look like:**
Remove the `priority: 'medium'` line so the spread preserves the existing value:
```js
const updated = {
  ...task,
  status: 'done',
  completedAt: new Date().toISOString(),
};
```

**Why we are NOT fixing this one:** Day 2 Part B asks for exactly one fix. We
chose Bug 1 (pagination) because it breaks a core documented API contract. Bug 2
is reported here with its fix described, as the brief allows.

---

## Other observations (not bugs)

- `getByStatus()` uses `t.status.includes(status)` (substring match) instead of
  exact equality. Confirmed by test to behave correctly for the valid status
  values (`todo`, `in_progress`, `done`), since none is a substring of another.
  It is a latent flaw (a future status like `progress` could over-match), not an
  active bug. Noted for awareness; safest fix would be `t.status === status`.
- README documents status values as `pending | in-progress | completed`, but the
  code and ASSIGNMENT.md use `todo | in_progress | done`. Documentation mismatch,
  not a runtime bug.

_Two bugs discovered through testing. Bug 1 (pagination) is fixed on Day 2 Part B; Bug 2 (priority reset) is reported with a described fix._
