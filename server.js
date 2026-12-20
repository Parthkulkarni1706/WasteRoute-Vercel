import { resources } from "./resources.js";
import "dotenv/config";
import express from "express";
import { createServer } from "node:http";
import { Server } from "socket.io";
import cookieParser from "cookie-parser";
import { rateLimit } from "express-rate-limit";
import { randomBytes, randomInt, createHmac } from "node:crypto";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import nodemailer from "nodemailer";
import {
  init,
  read,
  save,
  local,
  folder,
  hosted,
  writeImage,
  readImage,
} from "./storage.js";
import {
  check,
  str,
  num,
  one,
  find,
  id,
  score,
  active,
  plan,
  depot,
  plant,
} from "./domain.js";
import fs from "node:fs";
import { network, privateIP } from "./network.js";
const env = process.env;
const mobile = process.argv.includes("--mobile");
const { port, origin, host, render, phones, phoneURLs, allowed, inviteURL } =
  network(env, mobile);
const keyFile = folder + "/session.key";
if (local && !fs.existsSync(keyFile))
  fs.writeFileSync(keyFile, randomBytes(48).toString("hex"), {
    flag: "wx",
    mode: 0o600,
  });
const secret = local ? fs.readFileSync(keyFile, "utf8") : env.JWT_SECRET;
const digest = (value) =>
  createHmac("sha256", secret).update(value).digest("hex");
const emailOf = (value) => {
  const v = str(value, 200).toLowerCase();
  check(
    !/[,;<>]/.test(v) && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v),
    "Invalid email",
  );
  return v;
};
function password(v) {
  check(
    typeof v === "string" && v.length >= 10 && Buffer.byteLength(v) <= 72,
    "Password needs at least 10 characters and at most 72 bytes",
  );
  return bcrypt.hash(v, 12);
}
if (!hosted) await init();
const adminMailbox = () => emailOf(env.ADMIN_EMAIL?.trim() || env.SMTP_USER);
const hasAdmin = (db) => db.users.some((u) => u.role === "ADMIN");
check(
  secret?.length >= 32,
  "Set JWT_SECRET to a random secret of at least 32 characters",
);
const terminalMail = local && !env.SMTP_HOST;
const mail = terminalMail
  ? null
  : nodemailer.createTransport({
      connectionTimeout: 10000,
      greetingTimeout: 10000,
      socketTimeout: 18000,
      host: env.SMTP_HOST,
      port: Number(env.SMTP_PORT || 587),
      secure: env.SMTP_PORT === "465",
      requireTLS: env.SMTP_PORT !== "465",
      auth: { user: env.SMTP_USER, pass: env.SMTP_PASS },
    });
async function challenge(user, kind) {
  const invite = kind === "activate";
  const code = invite
    ? randomBytes(32).toString("hex")
    : String(randomInt(100000, 1000000));
  user.challenge = {
    kind,
    hash: digest(code),
    until: Date.now() + (invite ? 86400000 : 600000),
    tries: 0,
  };
  const text = invite
    ? "Set your driver password within 24 hours at " +
      inviteURL +
      "/driver#activate=" +
      code +
      "\nOpen this link on a device that can reach WasteRoute. You can also copy the link and paste it under Activate driver account on the Driver login page."
    : kind === "admin"
      ? "Your WasteRoute admin code is " +
        code +
        "\nEnter this code on the Admin page within 10 minutes to create the first administrator. Do not share it. If you did not request this, ignore this email."
      : "Your WasteRoute " +
        kind +
        " code is " +
        code +
        "\nValid for 10 minutes.";
  if (terminalMail) console.log(user.email, text);
  else {
    check(env.SMTP_HOST && env.SMTP_FROM, "Configure SMTP first", 503);
    await mail
      .sendMail({
        from: env.SMTP_FROM,
        to: user.email,
        subject: "WasteRoute account • " + kind,
        text,
      })
      .catch((err) => {
        console.error("SMTP", err.code, err.message);
        check(false, "Mail delivery failed. Check SMTP settings.", 503);
      });
  }
}
const app = express(),
  server = hosted ? null : createServer(app),
  io = hosted
    ? null
    : new Server(server, {
        allowRequest: (req, cb) =>
          cb(
            null,
            (!req.headers.origin || allowed.has(req.headers.origin)) &&
              canConnect(req),
          ),
      });
function canConnect(req) {
  if (!mobile) return true;
  const ip = req.socket.remoteAddress;
  return (
    (privateIP(ip) || ip === "127.0.0.1") &&
    allowed.has("http://" + req.headers.host)
  );
}
if (render || hosted) app.set("trust proxy", 1);
app.use((req, res, next) => {
  if (!canConnect(req))
    return res
      .status(403)
      .send("Use the phone or laptop address printed by WasteRoute.");
  res.set("Referrer-Policy", "no-referrer");
  next();
});
if (hosted)
  app.use(async (req, res, next) => {
    if (req.get("host") !== new URL(origin).host)
      return res
        .status(403)
        .json({ error: "Open the production URL " + origin });
    try {
      await init();
      next();
    } catch (err) {
      console.error("Atlas connection error", err.name);
      res
        .status(503)
        .json({
          error:
            "Database unavailable. Check MONGO_URI and Atlas network access.",
        });
    }
  });
app.get("/healthz", (_, res) => res.json({ ok: true }));

app.disable("x-powered-by");
app.use(cookieParser());
app.use("/api", (req, res, next) => {
  res.set("Cache-Control", "no-store");
  if (
    req.method !== "GET" &&
    (req.get("X-WasteRoute") !== "1" ||
      !allowed.has(req.get("origin")) ||
      (mobile && req.get("origin") !== "http://" + req.get("host")))
  )
    return res.status(403).json({ error: "Open the app from " + origin });
  next();
});
app.use(
  "/api/auth",
  rateLimit({
    windowMs: 600000,
    limit: 40,
    message: { error: "Too many attempts. Retry in ten minutes." },
  }),
);
app.use(express.json({ limit: "3mb" }));
const portalOf = (req) =>
  one(req.get("X-Portal") || req.query.portal, ["admin", "citizen", "driver"]);
function current(req, db) {
  try {
    const portal = portalOf(req);
    const token = jwt.verify(req.cookies["wr_" + portal], secret, {
      algorithms: ["HS256"],
    });
    return db.users.find(
      (u) =>
        u.role === portal.toUpperCase() &&
        u.id === token.sub &&
        u.active &&
        u.verified &&
        u.session === token.jti,
    );
  } catch {
    return null;
  }
}
function profile(u) {
  const { hash, challenge, session, _id, ...safe } = u;
  return safe;
}
function record(report, text) {
  if (!report.events) report.events = [];
  report.events.push({ text, at: Date.now() });
}
function view(db, u) {
  const admin = u.role === "ADMIN",
    driver = u.role === "DRIVER";
  const routes = db.routes.filter((r) => admin || r.driver === u.id);
  const reports = db.reports
    .filter((r) => admin || r.citizen === u.id)
    .map((r) => {
      const route = db.routes.find(
        (t) =>
          active(t) &&
          t.stops.some((s) => s.id === r.bin && s.status === "Pending"),
      );
      return {
        ...r,
        pickup: r.status === "Verified" ? route?.scheduled : null,
        progress: r.status === "Verified" && route ? route.status : r.status,
      };
    });
  return {
    me: profile(u),
    depot,
    plant,
    routes,
    reports,
    users: admin ? db.users.map(profile) : [],
    vehicles: db.vehicles.filter(
      (v) => admin || routes.some((r) => r.vehicle === v.id),
    ),
    bins: db.bins
      .filter(
        (point) =>
          !point.temporary ||
          admin ||
          reports.some((r) => r.bin === point.id) ||
          routes.some((route) => route.stops.some((s) => s.id === point.id)),
      )
      .map((b) => ({
        ...score(b, db.reports),
        next: db.routes.find(
          (r) =>
            active(r) &&
            r.stops.some((s) => s.id === b.id && s.status === "Pending"),
        )?.scheduled,
      }))
      .sort((a, b) => b.score - a.score),
  };
}
app.get("/api/state", async (req, res) => {
  const db = await read(),
    u = current(req, db);
  res.json({
    terminalMail,
    adminSetup: req.get("X-Portal") === "admin" && !hasAdmin(db),

    ...(u ? view(db, u) : {}),
  });
});
app.get("/api/photos/:file", async (req, res) => {
  const db = await read(),
    u = current(req, db),
    key = req.params.file;
  check(u && /^[a-f0-9-]+\.jpg$/.test(key), "Forbidden", 403);
  const data = view(db, u);
  check(
    data.reports.some((r) => r.photo === key || r.proof === key) ||
      data.routes.some((r) =>
        r.stops.some((s) => s.before === key || s.after === key),
      ),
    "Forbidden",
    403,
  );
  if (hosted)
    return res
      .type("jpg")
      .set("X-Content-Type-Options", "nosniff")
      .send(await readImage(key));
  res
    .type("jpg")
    .set("X-Content-Type-Options", "nosniff")
    .sendFile(key, { root: folder });
});
async function photo(value) {
  if (!value) return;
  check(
    typeof value === "string" && value.startsWith("data:image/jpeg;base64,"),
    "JPEG required",
  );
  const buf = Buffer.from(value.split(",")[1], "base64");
  check(
    buf.length < 1000000 && buf[0] === 255 && buf[1] === 216,
    "Use a smaller JPEG",
  );
  const file = id() + ".jpg";
  await writeImage(file, buf);
  return file;
}
// A single writer keeps dispatch checks and status changes together.
let queue = Promise.resolve();
function enqueue(req, res, next) {
  queue = queue.then(() => mutate(req, res)).catch(next);
}
app.post("/api/auth/login/:portal", (req, res, next) => {
  req.params.action = "login";
  enqueue(req, res, next);
});
app.post("/api/auth/:action", enqueue);
for (const [action, [method, path]] of Object.entries(resources)) {
  app[method.toLowerCase()]("/api" + path, (req, res, next) => {
    req.params.action = action;
    enqueue(req, res, next);
  });
}
for (const [path, key] of Object.entries({
  points: "bins",
  reports: "reports",
  routes: "routes",
  vehicles: "vehicles",
  users: "users",
})) {
  app.get("/api/" + path, async (req, res) => {
    const db = await read(),
      u = current(req, db);
    check(u, "Sign in again", 401);
    if (key === "users") check(u.role === "ADMIN", "Forbidden", 403);
    res.json(view(db, u)[key]);
  });
}
async function mutate(req, res) {
  const db = await read(),
    u = current(req, db),
    b = req.body || {},
    a = req.params.action;
  const { users, reports, bins, vehicles, routes } = db;
  const now = Date.now(),
    running = routes.filter(active);
  const ok = async (extra = {}) => {
    await save(db);
    io?.emit("refresh");
    res.json({ ok: true, ...extra });
  };
  const userByEmail = () => {
    const email = emailOf(b.email);
    return users.find((x) => x.email === email);
  };
  const allow = (role) => check(u?.role === role, "Forbidden", 403);
  if (req.path.startsWith("/api/auth/")) {
    if (a === "setup") check(false, "Route unavailable", 404);
    if (a === "admin-code" || a === "admin-create") {
      check(portalOf(req) === "admin", "Open Admin login.", 403);
      check(
        !hasAdmin(db),
        "An admin already exists. Sign in or reset your password.",
        409,
      );
      check(
        !terminalMail &&
          env.SMTP_HOST &&
          env.SMTP_FROM &&
          (env.ADMIN_EMAIL || env.SMTP_USER),
        "Email delivery is required. Configure SMTP in .env and restart WasteRoute.",
        503,
      );
      const email = emailOf(b.email);
      check(
        email === adminMailbox(),
        "Use the admin email configured for this installation. By default this is the sender email.",
        403,
      );
      check(
        !userByEmail(),
        "This email already belongs to another account. Set ADMIN_EMAIL to a separate mailbox in .env and restart.",
        409,
      );
      const firstAdmin = db.firstAdmin;
      if (a === "admin-code") {
        check(
          !firstAdmin || now - firstAdmin.sent >= 30000,
          "Wait 30 seconds before requesting another code.",
          429,
        );
        const candidate = { email };
        await challenge(candidate, "admin");
        db.firstAdmin = { ...candidate.challenge, email, sent: Date.now() };
        await save(db);
        return res.json({ ok: true });
      }
      check(
        firstAdmin?.email === email &&
          firstAdmin.until > now &&
          firstAdmin.tries < 5,
        "Request a new admin code. Codes expire after 10 minutes or five attempts.",
      );
      firstAdmin.tries++;
      if (digest(str(b.code)) !== firstAdmin.hash) await save(db);
      check(
        digest(str(b.code)) === firstAdmin.hash,
        "Incorrect code. Use the latest email from WasteRoute.",
      );
      users.push({
        id: id(),
        email,
        role: "ADMIN",
        name: str(b.name),
        active: true,
        verified: true,
        hash: await password(b.password),
      });
      db.firstAdmin = null;
      return ok();
    }
    if (a === "register") {
      if (
        !hasAdmin(db) &&
        (env.ADMIN_EMAIL?.trim() || env.SMTP_USER || "")
          .trim()
          .toLowerCase() === emailOf(b.email)
      )
        check(
          false,
          "This address is reserved for admin setup. Use a different citizen email.",
          409,
        );
      const email = emailOf(b.email);
      let person = userByEmail();
      check(
        !person || (!person.verified && person.role === "CITIZEN"),
        "Email already registered",
      );
      if (!person) {
        person = {
          id: id(),
          email,
          role: "CITIZEN",
          active: true,
          verified: false,
        };
        users.push(person);
      }
      Object.assign(person, {
        name: str(b.name),
        phone: str(b.phone, 18, 10),
        ward: str(b.ward),
        address: str(b.address, 250),
        hash: await password(b.password),
      });
      await challenge(person, "verify");
      return ok();
    }
    if (a === "resend") {
      const person = userByEmail();
      if (person?.active && !person.verified && person.role === "CITIZEN")
        await challenge(person, "verify");
      return ok();
    }
    if (a === "forgot") {
      const person = userByEmail();
      if (
        person?.active &&
        person.verified &&
        person.role === portalOf(req).toUpperCase()
      )
        await challenge(person, "reset");
      return ok();
    }
    if (["activate", "verify", "reset"].includes(a)) {
      const code =
          a === "activate" ? str(b.code) : str(b.code).replace(/\.$/, ""),
        person =
          a === "activate"
            ? users.find((p) => p.challenge?.hash === digest(code))
            : userByEmail();
      if (a !== "activate")
        check(
          /^\d{6}$/.test(code),
          "Enter only the six digits from the newest code.",
        );
      const c = person?.challenge;
      check(
        person?.active && c?.kind === a && c.until > now && c.tries < 5,
        "Invalid or expired code",
      );
      if (c.hash !== digest(code)) {
        c.tries++;
        await save(db);
        check(false, "Invalid or expired code");
      }
      if (a !== "verify") person.hash = await password(b.password);
      person.verified = true;
      person.challenge = null;
      person.session = null;
      return ok();
    }
    if (a === "login") {
      const portal = one(req.params.portal, ["admin", "citizen", "driver"]);
      const person = userByEmail();
      check(
        person?.active &&
          person.role === portal.toUpperCase() &&
          person.verified &&
          typeof b.password === "string" &&
          Buffer.byteLength(b.password) <= 72 &&
          (await bcrypt.compare(b.password, person.hash)),
        "Check your portal, email and password. Your account must be active and verified.",
        401,
      );
      person.session = id();
      const seconds = b.remember ? 604800 : 28800;
      const token = jwt.sign({ sub: person.id, jti: person.session }, secret, {
        expiresIn: seconds,
      });
      res.cookie("wr_" + portal, token, {
        httpOnly: true,
        sameSite: "strict",
        secure: origin.startsWith("https:"),
        ...(b.remember ? { maxAge: seconds * 1000 } : {}),
      });
      return ok();
    }
    check(u, "Sign in again", 401);
    if (a === "logout") {
      u.session = null;
      res.clearCookie("wr_" + portalOf(req));
      return ok();
    }
    if (a === "change") {
      check(
        typeof b.old === "string" &&
          Buffer.byteLength(b.old) <= 72 &&
          (await bcrypt.compare(b.old, u.hash)),
        "Incorrect current password",
      );
      u.hash = await password(b.password);
      u.challenge = null;
      u.session = null;
      return ok();
    }
    check(false, "Unknown action", 404);
  }
  check(u, "Sign in again", 401);
  if (a === "profile") {
    u.name = str(b.name);
    u.phone = str(b.phone, 18, 10);
    u.address = str(b.address, 250);
    if (u.role === "CITIZEN") u.ward = str(b.ward);
  } else if (a === "report") {
    allow("CITIZEN");
    const bin = b.bin ? find(bins, b.bin) : null;
    check(
      !bin?.archived && !bin?.temporary,
      "Choose a public collection point or enter an address",
    );
    const address = b.address ? str(b.address, 180, 3) : "";
    check(
      bin || address || b.lat != null,
      "Enter a street or landmark, place a pin or select a bin.",
    );
    const coords =
      b.lat != null
        ? { lat: num(b.lat, 90, -90), lng: num(b.lng, 180, -180) }
        : {};
    reports.unshift({
      id: id(),
      citizen: u.id,
      created: now,
      status: "Submitted",
      bin: bin?.id || null,
      address,
      events: [{ text: "Report received", at: now }],
      type: str(b.type),
      description: str(b.description, 600),
      fill: num(b.fill, 100),
      photo: await photo(b.photo),
      ...coords,
    });
    return ok({ id: reports[0].id });
  } else if (a === "feedback" || a === "reopen") {
    allow("CITIZEN");
    const r = find(reports, b.id);
    check(r.citizen === u.id && r.status === "Resolved", "Unavailable", 403);
    if (a === "feedback") {
      r.rating = num(b.rating, 5, 1);
      r.feedback = str(b.feedback, 500);
      record(r, "Feedback received");
    } else {
      const original = find(bins, r.bin);
      if (original.archived) {
        r.address = r.address || original.name;
        r.lat ??= original.lat;
        r.lng ??= original.lng;
        r.bin = null;
      }
      r.proof = null;
      r.rating = null;
      r.feedback = null;
      r.status = "Submitted";
      r.reason = str(b.reason, 500);
      record(r, "Reopened · " + r.reason);
      r.resolved = null;
    }
  } else if (["start", "collect", "blocked"].includes(a)) {
    allow("DRIVER");
    const r = find(routes, b.id);
    check(r.driver === u.id && active(r), "Route unavailable", 403);
    if (a === "start") {
      check(r.status === "Assigned");
      r.status = "In progress";
      for (const t of reports)
        if (t.status === "Verified" && r.stops.some((s) => s.id === t.bin))
          record(t, "Driver started the route");
    } else {
      check(r.status === "In progress");
      const s = r.stops.find((x) => x.status === "Pending");
      check(s && s.id === b.bin, "Follow the assigned stop order");
      if (a === "blocked") {
        s.status = "Blocked";
        s.reason = str(b.reason, 500);
        for (const t of reports)
          if (t.status === "Verified" && t.bin === s.id)
            record(
              t,
              "Pickup delayed · " + s.reason + ". Waiting for a new route.",
            );
      } else {
        s.before = await photo(b.before);
        s.after = await photo(b.after);
        check(s.before && s.after, "Both photos required");
        s.status = "Collected";
        s.time = now;
        const bin = find(bins, s.id);
        bin.fill = 0;
        bin.last = now;
        if (bin.temporary) bin.archived = true;
        for (const t of reports)
          if (t.bin === s.id && t.status === "Verified") {
            t.status = "Resolved";
            t.resolved = now;
            t.proof = s.after;
            record(t, "Pickup completed");
          }
      }
      if (r.stops.every((x) => x.status !== "Pending")) {
        r.status = "Completed";
        r.finished = now;
      }
    }
  } else {
    allow("ADMIN");
    const busy = (field, key) => running.some((r) => r[field] === key);
    const reserved = (key) =>
      running.some((r) =>
        r.stops.some((s) => s.id === key && s.status === "Pending"),
      );
    switch (a) {
      case "review": {
        const r = find(reports, b.id);
        check(r.status === "Submitted");
        r.status = one(b.status, ["Verified", "Rejected"]);
        if (r.status === "Verified") {
          if (!r.bin) {
            if (b.bin) {
              const point = find(bins, b.bin);
              check(
                !point.archived && !point.temporary,
                "Choose an available public bin",
              );
              r.bin = point.id;
            } else {
              const point = {
                id: id(),
                name: str(b.name, 180),
                lat: num(b.lat, 90, -90),
                lng: num(b.lng, 180, -180),
                capacity: num(b.capacity, 100000, 1),
                importance: num(b.importance, 100),
                temporary: !b.permanent,
              };
              bins.push(point);
              r.bin = point.id;
            }
          }
          check(
            !reserved(r.bin),
            "This point is on an active route. Review again after pickup.",
          );
          const point = find(bins, r.bin);
          check(!point.archived, "Point retired");
          point.fill = num(b.fill, 100);
          record(r, "Verified for collection at " + point.name);
        } else {
          r.reason = str(b.reason, 500);
          record(r, "Rejected · " + r.reason);
        }

        break;
      }
      case "driver": {
        const email = emailOf(b.email),
          employee = str(b.employee);
        check(
          !userByEmail() && !users.some((x) => x.employee === employee),
          "Duplicate email or employee ID",
        );
        const d = {
          id: id(),
          name: str(b.name),
          employee,
          email,
          phone: str(b.phone, 18, 10),
          address: str(b.address, 250),
          licence: str(b.licence),
          role: "DRIVER",
          active: true,
          verified: false,
        };
        if (b.preferred) {
          check(!find(vehicles, b.preferred).archived);
          d.preferred = b.preferred;
        }
        users.push(d);
        await challenge(d, "activate");
        break;
      }
      case "invite": {
        const d = find(users, b.id);
        check(d.role === "DRIVER" && !d.verified && d.active);
        await challenge(d, "activate");
        break;
      }
      case "toggle": {
        const d = find(users, b.id);
        check(
          d.role !== "ADMIN" && !busy("driver", d.id),
          "Account unavailable or on route",
        );
        d.active = !d.active;
        d.session = null;
        d.challenge = null;
        break;
      }
      case "bin": {
        const item = b.id ? find(bins, b.id) : { id: id() };
        check(
          !reserved(item.id) && !item.archived,
          "Point is assigned or retired",
        );
        Object.assign(item, {
          name: str(b.name),
          lat: num(b.lat, 90, -90),
          lng: num(b.lng, 180, -180),
          capacity: num(b.capacity, 100000, 1),
          fill: num(b.fill, 100),
          importance: num(b.importance, 100),
        });
        if (!b.id) bins.push(item);
        break;
      }
      case "vehicle": {
        const v = b.id ? find(vehicles, b.id) : { id: id() };
        check(!busy("vehicle", v.id) && !v.archived, "Vehicle unavailable");
        const number = str(b.number).toUpperCase();
        check(
          !vehicles.some(
            (x) => x.id !== v.id && x.number === number && !x.archived,
          ),
          "Duplicate vehicle",
        );
        Object.assign(v, {
          number,
          capacity: num(b.capacity, 1000000, 1),
          maintenance: !!b.maintenance,
        });
        if (!b.id) vehicles.push(v);
        break;
      }
      case "retire": {
        if (b.kind === "bin") {
          check(
            !reserved(b.id) &&
              !reports.some(
                (r) =>
                  r.bin === b.id &&
                  ["Verified", "Submitted"].includes(r.status),
              ),
            "Point still has open work",
          );
          find(bins, b.id).archived = true;
        } else {
          check(!busy("vehicle", b.id), "Vehicle busy");
          find(vehicles, b.id).archived = true;
        }
        break;
      }
      case "cancel": {
        const r = find(routes, b.id);
        check(active(r));
        r.status = "Cancelled";
        for (const t of reports)
          if (
            t.status === "Verified" &&
            r.stops.some((s) => s.id === t.bin && s.status === "Pending")
          )
            record(t, "Route cancelled. Waiting for reassignment.");
        break;
      }
      case "preview":
      case "dispatch": {
        const d = find(users, b.driver),
          v = find(vehicles, b.vehicle);
        check(
          d.active &&
            d.verified &&
            d.role === "DRIVER" &&
            !busy("driver", d.id) &&
            !v.archived &&
            !v.maintenance &&
            !busy("vehicle", v.id),
          "Choose an available driver and vehicle",
        );
        const points = bins
          .filter((x) => !x.archived && !reserved(x.id))
          .map((x) => score(x, reports))
          .filter((x) => x.fill >= 50 || x.count > 0);
        const chosen =
          b.points === undefined
            ? points
            : points.filter(
                (point) =>
                  Array.isArray(b.points) && b.points.includes(point.id),
              );
        if (b.points !== undefined)
          check(
            chosen.length && chosen.length === b.points.length,
            "Selection changed. Check available stops.",
          );
        const p = plan([...chosen], v.capacity);
        p.omitted = chosen
          .filter((x) => !p.stops.some((s) => s.id === x.id))
          .map((x) => x.name);
        for (const stop of p.stops)
          stop.issues = reports
            .filter((t) => t.bin === stop.id && t.status === "Verified")
            .map((t) => t.type);

        check(p.stops.length, "No eligible points fit this vehicle");
        const token = digest(JSON.stringify([d.id, v.id, p]));
        if (a === "preview") return res.json({ ...p, token });
        check(b.token === token, "Plan changed. Preview again.");
        const scheduled = b.scheduled
          ? num(b.scheduled, now + 31536000000, now - 60000)
          : now;
        for (const t of reports)
          if (t.status === "Verified" && p.stops.some((s) => s.id === t.bin))
            record(t, "Assigned to a driver");
        delete p.omitted;
        routes.unshift({
          ...p,
          scheduled,
          id: id(),
          driver: d.id,
          vehicle: v.id,
          status: "Assigned",
          created: now,
        });
        break;
      }
      default:
        check(false, "Unknown operation", 404);
    }
  }
  return ok();
}
app.use("/api", (req, res) =>
  res.status(404).json({ error: "Unknown endpoint" }),
);
if (!hosted) app.use(express.static("dist"));
if (!hosted)
  app.get("/{*path}", (req, res) =>
    res.sendFile("index.html", { root: "dist" }),
  );
app.use((err, req, res, next) => {
  if (!err.status) console.error(err);
  res.status(err.status || 500).json({
    error:
      err.status === 413
        ? "Images too large"
        : err.status
          ? err.message
          : "Server error",
  });
});
export default app;
if (!hosted)
  server.on("error", (err) => {
    if (err.code !== "EADDRINUSE") throw err;
    console.error(
      "Port " +
        port +
        " is occupied. Stop the old server or use a different PORT. ",
    );
    process.exit(1);
  });
if (!hosted)
  server.listen(port, host, () => {
    if (mobile) {
      console.log(
        "Private Wi-Fi testing only. HTTP is unencrypted. Use test accounts. Stop with Ctrl+C.",
      );
      phoneURLs.forEach((url, i) =>
        console.log("Phone (" + phones[i].name + ")  " + url),
      );
      console.log(
        "If multiple addresses appear, use Wi-Fi. Set LAN_IP in .env to select the address for invitations.",
      );
    }
    console.log(
      "WasteRoute • " +
        origin +
        (terminalMail ? " • Local OTPs and activation links appear here." : ""),
    );
    console.log(
      "Open /citizen, /driver or /admin. First admin setup is available on the Admin login page.",
    );
  });
