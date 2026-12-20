import { resources } from "./resources.js";
import bcrypt from "bcryptjs";
import test from "node:test";
import assert from "node:assert/strict";
import { plan, score, depot, distance } from "./domain.js";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { once } from "node:events";
test("weighted priority uses verified reports and caps complaints at ten", () => {
  const bin = { id: "x", fill: 90, importance: 80 };
  const r = { bin: "x", status: "Verified" };
  assert.equal(
    score(bin, [...Array(8).fill(r), { ...r, status: "Submitted" }]).score,
    85,
  );
  assert.equal(score(bin, Array(20).fill(r)).score, 91);
});
test("capacity and priority tiers precede distance", () => {
  const a = { ...depot, capacity: 200, fill: 100, score: 60 },
    b = { ...a, score: 92, lat: 17 };
  assert.equal(distance(a, a), 0);
  assert.deepEqual(
    plan([a, b], 250).stops.map((s) => s.score),
    [92],
  );
  assert.equal(plan([a, b], 100).stops.length, 0);
  assert.equal(plan([b, { ...a, score: 88 }], 400).stops[0].score, 88);
});
test(
  "accounts, permissions and dispatch lifecycle",
  { timeout: 30000 },
  async (t) => {
    const cwd = mkdtempSync(join(tmpdir(), "wr-test-"));
    const port = 20000 + Math.floor(Math.random() * 20000),
      origin = "http://localhost:" + port;
    mkdirSync(join(cwd, "local-data"));
    writeFileSync(
      join(cwd, "local-data", "city.json"),
      JSON.stringify({
        users: [
          {
            id: "operator",
            email: "operator@example.org",
            role: "ADMIN",
            name: "Operator",
            verified: true,
            active: true,
            hash: await bcrypt.hash("TestingOnly!26", 10),
          },
        ],
        reports: [],
        bins: [],
        routes: [],
        vehicles: [],
      }),
    );
    const child = spawn(process.execPath, [resolve("server.js"), "--local"], {
      cwd,
      env: {
        ...process.env,
        PORT: port,
        SMTP_HOST: "",
        DATA_DIR: "",
        APP_URL: "",
        RENDER: "false",
        ADMIN_EMAIL: "",
        SMTP_USER: "",
      },
      stdio: ["ignore", "pipe", "inherit"],
    });
    t.after(async () => {
      if (child.exitCode === null) {
        child.kill();
        await once(child, "exit");
      }
      rmSync(cwd, { recursive: true, force: true });
    });
    let output = "";
    child.stdout.on("data", (chunk) => (output += chunk));
    for (let i = 0; i < 100 && !output.includes(origin); i++)
      await new Promise((resolve) => setTimeout(resolve, 50));
    async function call(path, data, cookie = "", expected = 200) {
      const [method, url] = resources[path] || [
        data ? "POST" : "GET",
        "/" + path,
      ];
      const response = await fetch(origin + "/api" + url, {
        method,
        headers: {
          origin,
          cookie,
          "X-Portal": cookie.split("=")[0].slice(3) || "citizen",
          "X-WasteRoute": "1",
          "Content-Type": "application/json",
        },
        body: JSON.stringify(data),
      });
      const result = await response.json();
      assert.equal(
        response.status,
        expected,
        path + " " + (result.error || ""),
      );
      return response.headers.get("set-cookie")?.split(";")[0] || result;
    }
    const password = "TestingOnly!26";
    const login = (email, portal = "citizen") =>
      call("auth/login/" + portal, { email, password });
    const state = (c) => call("state", undefined, c);
    const account = "operator@example.org";
    await call("auth/setup", {}, "", 404);
    await call(
      "auth/login/admin",
      { email: account, password: "Incorrect!!" },
      "",
      401,
    );
    for (const portal of ["citizen", "driver"])
      await call("auth/login/" + portal, { email: account, password }, "", 401);
    const admin = await login(account, "admin");
    assert.equal((await state(admin)).adminSetup, false);
    await call("auth/admin-code", { email: account }, admin, 409);
    await call("auth/admin-create", { email: account }, admin, 409);
    const empty = await state(admin);
    assert.equal(empty.users.length, 1);
    for (const field of ["reports", "vehicles", "bins", "routes"])
      assert.deepEqual(empty[field], []);
    const email = "resident@example.org";
    await call("auth/register", {
      email,
      role: "ADMIN",
      name: "Resident",
      phone: "1234567890",
      address: "Ward A",
      ward: "1",
      password,
    });
    await call("auth/login/citizen", { email, password }, "", 401);
    await call("auth/verify", {
      email,
      code: output.match(/verify code is (\d+)/)[1],
    });
    const citizen = await login(email);
    const issue = {
      type: "Illegal dumping",
      description: "Clear this street",
      fill: 75,
    };
    await call("report", issue, citizen, 400);
    const direct = await call(
      "report",
      { ...issue, address: "Library entrance" },
      citizen,
    );
    assert.equal((await state(citizen)).bins.length, 0);
    assert.ok(direct.id);
    for (const portal of ["admin", "driver"])
      await call("auth/login/" + portal, { email, password }, "", 401);
    await call(
      "driver",
      {
        email: "driver@example.org",
        name: "Driver",
        phone: "1234567890",
        employee: "EMP002",
        licence: "ABCD",
        address: "Sangli",
      },
      admin,
    );
    await call("auth/activate", {
      code: output.match(/#activate=(\w+)/)[1],
      password,
    });
    for (const portal of ["admin", "citizen"])
      await call(
        "auth/login/" + portal,
        { email: "driver@example.org", password },
        "",
        401,
      );
    const driver = await login("driver@example.org", "driver");
    await call("vehicle", { number: "Truck One", capacity: 2000 }, admin);
    await call(
      "bin",
      {
        name: "First point",
        lat: 16.85,
        lng: 74.55,
        capacity: 500,
        fill: 90,
        importance: 80,
      },
      admin,
    );
    const db = await state(admin),
      d = db.users.find((u) => u.role === "DRIVER");
    assert.equal(JSON.stringify(db).includes("passwordHash"), false);
    assert.equal(d.hash, undefined);
    await call("vehicle", {}, citizen, 403);
    await call("users", undefined, citizen, 403);
    assert.equal((await call("points", undefined, citizen)).length, 1);
    await call("vehicle", { number: "Test vehicle", capacity: 400 }, admin);
    await call(
      "bin",
      {
        name: "Test point",
        lat: 16.85,
        lng: 74.55,
        capacity: 500,
        fill: 10,
        importance: 50,
      },
      admin,
    );
    const added = (await state(admin)).bins.find(
      (b) => b.name === "Test point",
    );
    await call("retire", { id: added.id, kind: "bin" }, admin);
    assert.ok(
      (await state(admin)).bins.find((b) => b.id === added.id).archived,
    );
    await call("report", {}, driver, 403);
    await call("auth/register", {
      email: "test@example.org",
      role: "ADMIN",
      name: "Test",
      phone: "1234567890",
      address: "Test",
      ward: "1",
      password,
    });
    const code = [...output.matchAll(/verify code is (\d+)/g)].at(-1)[1];
    await call("auth/verify", { email: "test@example.org", code });
    const another = await login("test@example.org");
    assert.equal((await state(another)).me.role, "CITIZEN");
    assert.equal((await state(another)).reports.length, 0);
    await call("auth/forgot", { email: "test@example.org" });
    await call("auth/reset", {
      email: "test@example.org",
      code: output.match(/reset code is (\d+)/)[1],
      password,
    });
    assert.equal((await state(another)).me, undefined);
    await call(
      "driver",
      {
        email: "driver2@example.org",
        name: "Sam",
        phone: "1234567890",
        employee: "EMP001",
        licence: "ABCD",
        address: "Sangli",
      },
      admin,
    );
    const key = [...output.matchAll(/#activate=(\w+)/g)].at(-1)[1];
    await call("auth/activate", { code: key, password });
    await call("auth/activate", { code: key, password }, "", 400);
    const otherDriver = await login("driver2@example.org", "driver");
    const bin = db.bins[0].id;
    await call(
      "report",
      { bin, description: "Test pickup", type: "Overflowing bin", fill: 100 },
      citizen,
    );
    const report = (await state(citizen)).reports[0];
    await call(
      "review",
      { id: report.id, status: "Verified", fill: 100 },
      admin,
    );
    const params = { driver: d.id, vehicle: db.vehicles[0].id };
    const p = await call("preview", params, admin);
    await call("dispatch", { ...params, token: p.token }, admin);
    await call("dispatch", { ...params, token: p.token }, admin, 400);
    const r = (await state(driver)).routes[0];
    assert.equal((await state(otherDriver)).routes.length, 0);
    await call("start", { id: r.id }, otherDriver, 403);
    await call("start", { id: r.id }, driver);
    const photo = "data:image/jpeg;base64,/9j/2Q==";
    for (const s of r.stops)
      await call(
        "collect",
        { id: r.id, bin: s.id, before: photo, after: photo },
        driver,
      );
    assert.equal((await state(driver)).routes[0].status, "Completed");
    assert.equal((await state(citizen)).reports[0].status, "Resolved");
    await call(
      "feedback",
      { id: report.id, rating: 5, feedback: "Good" },
      citizen,
    );
    await call("reopen", { id: report.id, reason: "Please recheck" }, citizen);
    assert.equal((await state(citizen)).reports[0].status, "Submitted");
    await call("change" /* invalid endpoint */, {}, driver, 404);
    await call(
      "auth/change",
      { old: password, password: "NextTestPass!27" },
      driver,
    );
    assert.equal((await state(driver)).me, undefined);
    const fresh = await call("auth/login/driver", {
      email: "driver@example.org",
      password: "NextTestPass!27",
    });
    // Replanning, skipping, maintenance, and cancellation.
    await call("bin", { ...db.bins[0], fill: 85 }, admin);
    const routeInput = {
      ...params,
      token: (await call("preview", params, admin)).token,
    };
    await call("dispatch", routeInput, admin);
    const assigned = (await state(fresh)).routes[0];
    await call("start", { id: assigned.id }, fresh);
    await call(
      "blocked",
      { id: assigned.id, bin, reason: "Road closed" },
      fresh,
    );
    assert.equal((await state(fresh)).routes[0].stops[0].status, "Blocked");
    assert.equal((await state(citizen)).reports[0].status, "Submitted");
    await call(
      "dispatch",
      { ...params, token: (await call("preview", params, admin)).token },
      admin,
    );
    const cancelled = (await state(fresh)).routes[0];
    await call("cancel", { id: cancelled.id }, admin);
    await call("start", { id: cancelled.id }, fresh, 403);
    await call("vehicle", { ...db.vehicles[0], maintenance: true }, admin);
    await call("preview", params, admin, 400);
    await call(
      "review",
      { id: report.id, status: "Rejected", reason: "Already cleared" },
      admin,
    );
    assert.equal((await state(citizen)).reports[0].status, "Rejected");
    await call(
      "profile",
      {
        name: "Resident two",
        phone: "1234567890",
        ward: "2",
        address: "Sangli",
      },
      citizen,
    );
    assert.equal((await state(citizen)).me.ward, "2");
    const neighbor = await login("test@example.org");
    await call(
      "review",
      {
        id: direct.id,
        status: "Verified",
        name: "Library entrance",
        lat: 16.84,
        lng: 74.55,
        importance: 80,
        capacity: 300,
        fill: 75,
      },
      admin,
    );
    const now = await state(admin);
    const spot = now.bins.find((x) => x.temporary);
    assert.ok(spot);
    for (const session of [neighbor, otherDriver])
      assert.ok(!(await state(session)).bins.some((x) => x.id === spot.id));
    const choice = {
      driver: d.id,
      vehicle: now.vehicles.find((v) => !v.maintenance && !v.archived).id,
      points: [spot.id],
    };
    const preview = await call("preview", choice, admin);
    assert.deepEqual(
      preview.stops.map((x) => x.id),
      choice.points,
    );
    await call("dispatch", { ...choice, token: preview.token }, admin);
    const trip = (await state(fresh)).routes[0];
    await call("start", { id: trip.id }, fresh);
    await call(
      "collect",
      { id: trip.id, bin: spot.id, before: photo, after: photo },
      fresh,
    );
    const ticket = async () =>
      (await state(citizen)).reports.find((t) => t.id === direct.id);
    const closed = await ticket();
    assert.ok(closed.proof && closed.events.length >= 4);
    assert.equal(closed.status, "Resolved");
    assert.ok((await state(admin)).bins.find((x) => x.id === spot.id).archived);
    await call(
      "reopen",
      { id: direct.id, reason: "Remaining rubbish" },
      citizen,
    );
    assert.equal((await ticket()).bin, null);
    await call(
      "review",
      { id: direct.id, bin, status: "Verified", fill: 90 },
      admin,
    );
    assert.equal((await ticket()).bin, bin);
    await call("toggle", { id: d.id }, admin);
    assert.equal((await state(fresh)).me, undefined);
    assert.equal((await state(driver)).me, undefined);
    await call("auth/logout", {}, admin);
    assert.equal((await state(admin)).me, undefined);
  },
);
