const taskService = require("../src/services/taskService");

// Store is a shared in-memory array, so reset before each test for isolation.
beforeEach(() => {
  taskService._reset();
});

describe("taskService", () => {
  test("starts with an empty task list", () => {
    expect(taskService.getAll()).toEqual([]);
  });

  test("create() applies defaults when only a title is given", () => {
    const task = taskService.create({ title: "Write tests" });

    expect(task).toMatchObject({
      title: "Write tests",
      description: "",
      status: "todo",
      priority: "medium",
      dueDate: null,
      completedAt: null,
    });
    expect(typeof task.id).toBe("string");
    expect(task.id.length).toBeGreaterThan(0);
    expect(isNaN(Date.parse(task.createdAt))).toBe(false);
    expect(taskService.getAll()).toHaveLength(1);
  });

  test("create() uses provided values over defaults", () => {
    const task = taskService.create({
      title: "Ship feature",
      description: "details",
      status: "in_progress",
      priority: "high",
      dueDate: "2030-01-01T00:00:00.000Z",
    });

    expect(task).toMatchObject({
      title: "Ship feature",
      description: "details",
      status: "in_progress",
      priority: "high",
      dueDate: "2030-01-01T00:00:00.000Z",
    });
  });

  test("findById() returns the task, or undefined if not found", () => {
    const created = taskService.create({ title: "Find me" });

    expect(taskService.findById(created.id)).toEqual(created);
    expect(taskService.findById("does-not-exist")).toBeUndefined();
  });

  test("update() merges fields and keeps the rest intact", () => {
    const created = taskService.create({ title: "Old title" });

    const updated = taskService.update(created.id, {
      title: "New title",
      priority: "high",
    });

    expect(updated.title).toBe("New title");
    expect(updated.priority).toBe("high");
    expect(updated.id).toBe(created.id);
    expect(updated.status).toBe("todo");
    expect(taskService.findById(created.id).title).toBe("New title");
  });

  test("update() returns null for an unknown id", () => {
    expect(taskService.update("nope", { title: "x" })).toBeNull();
  });

  test("remove() deletes a task and returns true", () => {
    const created = taskService.create({ title: "Delete me" });

    expect(taskService.remove(created.id)).toBe(true);
    expect(taskService.getAll()).toHaveLength(0);
  });

  test("remove() returns false for an unknown id", () => {
    expect(taskService.remove("nope")).toBe(false);
  });
});

describe("taskService — query & lifecycle", () => {
  test("getByStatus() returns only tasks with that status", () => {
    taskService.create({ title: "a", status: "todo" });
    taskService.create({ title: "b", status: "in_progress" });
    taskService.create({ title: "c", status: "done" });

    const todos = taskService.getByStatus("todo");

    expect(todos).toHaveLength(1);
    expect(todos.every((t) => t.status === "todo")).toBe(true);
  });

  test("getPaginated() page 1 returns the first N tasks", () => {
    // Page 1 (limit 2) of 3 tasks should return the first two.
    const t1 = taskService.create({ title: "1" });
    const t2 = taskService.create({ title: "2" });
    taskService.create({ title: "3" });

    const pageOne = taskService.getPaginated(1, 2);

    expect(pageOne).toHaveLength(2);
    expect(pageOne[0].id).toBe(t1.id);
    expect(pageOne[1].id).toBe(t2.id);
  });

  test("getStats() counts tasks by status", () => {
    taskService.create({ title: "a", status: "todo" });
    taskService.create({ title: "b", status: "todo" });
    taskService.create({ title: "c", status: "done" });

    const stats = taskService.getStats();

    expect(stats.todo).toBe(2);
    expect(stats.done).toBe(1);
    expect(stats.in_progress).toBe(0);
  });

  test("getStats() counts a past-due, not-done task as overdue", () => {
    taskService.create({
      title: "overdue",
      status: "todo",
      dueDate: "2000-01-01T00:00:00.000Z",
    });
    // Done task past its due date should NOT count as overdue.
    taskService.create({
      title: "done-old",
      status: "done",
      dueDate: "2000-01-01T00:00:00.000Z",
    });

    expect(taskService.getStats().overdue).toBe(1);
  });

  test("completeTask() sets status done and stamps completedAt", () => {
    const created = taskService.create({
      title: "finish me",
      priority: "high",
    });

    const done = taskService.completeTask(created.id);

    expect(done.status).toBe("done");
    expect(isNaN(Date.parse(done.completedAt))).toBe(false);
  });

  test("completeTask() returns null for an unknown id", () => {
    expect(taskService.completeTask("nope")).toBeNull();
  });

  test("getPaginated() page 2 currently returns empty (documents the bug)", () => {
    // With offset = page * limit, page 2 (limit 2) skips too far and returns [].
    // A correct 1-indexed pager would return the 3rd task here.
    taskService.create({ title: "1" });
    taskService.create({ title: "2" });
    taskService.create({ title: "3" });

    expect(taskService.getPaginated(2, 2)).toHaveLength(0);
  });
});
