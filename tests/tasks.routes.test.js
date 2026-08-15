const request = require("supertest");
const app = require("../src/app");
const taskService = require("../src/services/taskService");

// app.js exports the app without calling listen(), so supertest drives it
// in-process. Reset the store before each test for isolation.
beforeEach(() => {
  taskService._reset();
});

describe("Tasks API", () => {
  test("GET /tasks returns an empty array initially", async () => {
    const res = await request(app).get("/tasks");

    expect(res.status).toBe(200);
    expect(res.body).toEqual([]);
  });

  test("POST /tasks creates a task and returns 201", async () => {
    const res = await request(app)
      .post("/tasks")
      .send({ title: "Write tests", priority: "high" });

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      title: "Write tests",
      priority: "high",
      status: "todo",
      completedAt: null,
    });
    expect(typeof res.body.id).toBe("string");
  });

  test("POST /tasks without a title returns 400", async () => {
    const res = await request(app).post("/tasks").send({ priority: "high" });

    expect(res.status).toBe(400);
    expect(res.body).toHaveProperty("error");
  });

  test("POST /tasks with an invalid status returns 400", async () => {
    const res = await request(app)
      .post("/tasks")
      .send({ title: "x", status: "not_a_status" });

    expect(res.status).toBe(400);
    expect(res.body).toHaveProperty("error");
  });

  test("GET /tasks?status=todo returns only todo tasks", async () => {
    await request(app).post("/tasks").send({ title: "a", status: "todo" });
    await request(app)
      .post("/tasks")
      .send({ title: "b", status: "in_progress" });
    await request(app).post("/tasks").send({ title: "c", status: "done" });

    const res = await request(app).get("/tasks?status=todo");

    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(1);
    expect(res.body.every((t) => t.status === "todo")).toBe(true);
  });

  test("GET /tasks?status=in_progress returns only in_progress tasks", async () => {
    await request(app).post("/tasks").send({ title: "a", status: "todo" });
    await request(app)
      .post("/tasks")
      .send({ title: "b", status: "in_progress" });

    const res = await request(app).get("/tasks?status=in_progress");

    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(1);
    expect(res.body[0].status).toBe("in_progress");
  });

  test("PUT /tasks/:id updates an existing task", async () => {
    const created = await request(app).post("/tasks").send({ title: "old" });
    const id = created.body.id;

    const res = await request(app)
      .put(`/tasks/${id}`)
      .send({ title: "new", priority: "high" });

    expect(res.status).toBe(200);
    expect(res.body.title).toBe("new");
    expect(res.body.priority).toBe("high");
  });

  test("PUT /tasks/:id returns 404 for an unknown id", async () => {
    const res = await request(app)
      .put("/tasks/does-not-exist")
      .send({ title: "x" });

    expect(res.status).toBe(404);
    expect(res.body).toHaveProperty("error");
  });

  test("PUT /tasks/:id returns 400 for an invalid body", async () => {
    // Validation runs before the not-found check.
    const created = await request(app).post("/tasks").send({ title: "ok" });
    const id = created.body.id;

    const res = await request(app)
      .put(`/tasks/${id}`)
      .send({ status: "bogus" });

    expect(res.status).toBe(400);
    expect(res.body).toHaveProperty("error");
  });

  test("DELETE /tasks/:id removes a task and returns 204", async () => {
    const created = await request(app)
      .post("/tasks")
      .send({ title: "delete me" });
    const id = created.body.id;

    const res = await request(app).delete(`/tasks/${id}`);

    expect(res.status).toBe(204);
    expect(res.body).toEqual({});

    const list = await request(app).get("/tasks");
    expect(list.body).toHaveLength(0);
  });

  test("DELETE /tasks/:id returns 404 for an unknown id", async () => {
    const res = await request(app).delete("/tasks/does-not-exist");

    expect(res.status).toBe(404);
  });

  test("PATCH /tasks/:id/complete marks a task done", async () => {
    const created = await request(app)
      .post("/tasks")
      .send({ title: "finish me" });
    const id = created.body.id;

    const res = await request(app).patch(`/tasks/${id}/complete`);

    expect(res.status).toBe(200);
    expect(res.body.status).toBe("done");
    expect(typeof res.body.completedAt).toBe("string");
  });

  test("PATCH /tasks/:id/complete returns 404 for an unknown id", async () => {
    const res = await request(app).patch("/tasks/does-not-exist/complete");

    expect(res.status).toBe(404);
  });

  test("PATCH /tasks/:id/complete currently resets priority to medium", async () => {
    // Completing a high-priority task unexpectedly drops it to medium.
    // Asserting current behavior so this stands as a record of the bug.
    const created = await request(app)
      .post("/tasks")
      .send({ title: "urgent", priority: "high" });
    const id = created.body.id;

    const res = await request(app).patch(`/tasks/${id}/complete`);

    expect(res.status).toBe(200);
    expect(res.body.status).toBe("done");
    expect(res.body.priority).toBe("medium");
  });

  test("GET /tasks/stats returns counts by status and overdue", async () => {
    await request(app).post("/tasks").send({ title: "a", status: "todo" });
    await request(app).post("/tasks").send({ title: "b", status: "todo" });
    await request(app).post("/tasks").send({ title: "c", status: "done" });
    await request(app).post("/tasks").send({
      title: "late",
      status: "todo",
      dueDate: "2000-01-01T00:00:00.000Z",
    });

    const res = await request(app).get("/tasks/stats");

    expect(res.status).toBe(200);
    expect(res.body.todo).toBe(3);
    expect(res.body.done).toBe(1);
    expect(res.body.in_progress).toBe(0);
    expect(res.body.overdue).toBe(1);
  });

  test("GET /tasks?page=1&limit=2 returns the first two tasks", async () => {
    await request(app).post("/tasks").send({ title: "1" });
    await request(app).post("/tasks").send({ title: "2" });
    await request(app).post("/tasks").send({ title: "3" });

    const res = await request(app).get("/tasks?page=1&limit=2");

    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(2);
    expect(res.body[0].title).toBe("1");
    expect(res.body[1].title).toBe("2");
  });

  test("POST /tasks rejects invalid priority and invalid dueDate", async () => {
    const badPriority = await request(app)
      .post("/tasks")
      .send({ title: "x", priority: "urgent" });
    expect(badPriority.status).toBe(400);

    const badDate = await request(app)
      .post("/tasks")
      .send({ title: "x", dueDate: "not-a-date" });
    expect(badDate.status).toBe(400);
  });

  test("PATCH /tasks/:id/assign sets the assignee and returns the task", async () => {
    const created = await request(app)
      .post("/tasks")
      .send({ title: "review PR" });
    const id = created.body.id;

    const res = await request(app)
      .patch(`/tasks/${id}/assign`)
      .send({ assignee: "Vanika" });

    expect(res.status).toBe(200);
    expect(res.body.id).toBe(id);
    expect(res.body.assignee).toBe("Vanika");
  });

  test("PATCH /tasks/:id/assign returns 404 for an unknown id", async () => {
    const res = await request(app)
      .patch("/tasks/does-not-exist/assign")
      .send({ assignee: "Vanika" });

    expect(res.status).toBe(404);
  });

  test("PATCH /tasks/:id/assign returns 400 when assignee is empty", async () => {
    const created = await request(app).post("/tasks").send({ title: "task" });
    const id = created.body.id;

    const res = await request(app)
      .patch(`/tasks/${id}/assign`)
      .send({ assignee: "" });

    expect(res.status).toBe(400);
    expect(res.body).toHaveProperty("error");
  });

  test("PATCH /tasks/:id/assign returns 400 when assignee is missing or not a string", async () => {
    const created = await request(app).post("/tasks").send({ title: "task" });
    const id = created.body.id;

    const noBody = await request(app).patch(`/tasks/${id}/assign`).send({});
    expect(noBody.status).toBe(400);

    const notString = await request(app)
      .patch(`/tasks/${id}/assign`)
      .send({ assignee: 123 });
    expect(notString.status).toBe(400);
  });

  test("PATCH /tasks/:id/assign allows reassignment to a new person", async () => {
    const created = await request(app).post("/tasks").send({ title: "task" });
    const id = created.body.id;

    await request(app).patch(`/tasks/${id}/assign`).send({ assignee: "Alice" });
    const res = await request(app)
      .patch(`/tasks/${id}/assign`)
      .send({ assignee: "Bob" });

    expect(res.status).toBe(200);
    expect(res.body.assignee).toBe("Bob");
  });

  test("assign() sets the assignee, or returns null for unknown id", () => {
    const created = taskService.create({ title: "task" });

    const updated = taskService.assign(created.id, "Vanika");
    expect(updated.assignee).toBe("Vanika");
    expect(taskService.findById(created.id).assignee).toBe("Vanika");

    expect(taskService.assign("nope", "Vanika")).toBeNull();
  });
});
