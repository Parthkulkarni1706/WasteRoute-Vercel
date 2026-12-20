import mongoose from "mongoose";
import fs from "node:fs";

import { check } from "./domain.js";
export const hosted = process.env.VERCEL === "1";
export const local =
  !hosted && (process.argv.includes("--local") || !process.env.MONGO_URI);
const empty = { users: [], reports: [], bins: [], routes: [], vehicles: [] };
const schema = new mongoose.Schema(
  {
    revision: Number,
    firstAdmin: Object,
    users: [
      {
        id: String,
        name: String,
        role: String,
        email: String,
        hash: String,
        active: Boolean,
        verified: Boolean,
        phone: String,
        address: String,
        ward: String,
        licence: String,
        preferred: String,
        employee: String,
        session: String,
        challenge: Object,
      },
    ],
    bins: [
      {
        id: String,
        name: String,
        lat: Number,
        lng: Number,
        fill: Number,
        importance: Number,
        capacity: Number,
        temporary: Boolean,
        last: Number,
        archived: Boolean,
      },
    ],
    reports: [
      {
        id: String,
        bin: String,
        address: String,
        events: [Object],
        proof: String,
        citizen: String,
        type: { type: String },
        description: String,
        created: Number,
        status: String,
        photo: String,
        fill: Number,
        feedback: String,
        rating: Number,
        reason: String,
        resolved: Number,
        lat: Number,
        lng: Number,
      },
    ],
    vehicles: [
      {
        id: String,
        number: String,
        capacity: Number,
        maintenance: Boolean,
        archived: Boolean,
      },
    ],
    routes: [
      {
        id: String,
        scheduled: Number,
        created: Number,
        driver: String,
        vehicle: String,
        status: String,
        km: Number,
        load: Number,
        stops: [Object],
        finished: Number,
      },
    ],
  },
  { versionKey: false },
);
const City = mongoose.model("City", schema);
export const folder =
  (process.env.DATA_DIR ? process.env.DATA_DIR + "/" : "") +
  (local ? "local-data" : "private-data");
if (!hosted) fs.mkdirSync(folder, { recursive: true });
const path = folder + "/city.json";
let connection;
export async function init() {
  if (local) {
    if (!fs.existsSync(path)) await save(empty);
    return;
  }
  if (!connection)
    connection = connect().catch((err) => {
      connection = null;
      throw err;
    });
  return connection;
}
async function connect() {
  check(process.env.MONGO_URI, "Missing MONGO_URI", 503);
  await mongoose.connect(process.env.MONGO_URI, {
    maxPoolSize: 4,
    serverSelectionTimeoutMS: 9000,
  });
  // Use a deterministic id for new projects. Preserve existing single-city records.
  if (!(await City.exists({}))) {
    const _id = new mongoose.Types.ObjectId("000000000000000000000001");
    await City.updateOne(
      { _id },
      { $setOnInsert: { ...empty, revision: 0 } },
      { upsert: true },
    );
  }
}
export async function read() {
  return local
    ? JSON.parse(fs.readFileSync(path, "utf8"))
    : City.findOne().lean();
}
export async function save(data) {
  if (!local) {
    const revision = data.revision ?? 0;
    const saved = await City.replaceOne(
      { _id: data._id, revision: data.revision ?? { $exists: false } },
      { ...data, revision: revision + 1 },
      { runValidators: true },
    );
    check(
      saved.matchedCount === 1,
      "Another update just arrived. Refresh and retry.",
      409,
    );
    data.revision = revision + 1;
    return;
  }
  fs.writeFileSync(path + ".tmp", JSON.stringify(data));
  fs.renameSync(path + ".tmp", path);
}
export async function writeImage(file, buf) {
  if (!hosted) return fs.writeFileSync(folder + "/" + file, buf);
  await mongoose.connection.db
    .collection("photos")
    .insertOne({ _id: file, bytes: buf, created: new Date() });
}
export async function readImage(file) {
  const item = await mongoose.connection.db
    .collection("photos")
    .findOne({ _id: file });
  check(item, "Photo unavailable", 404);
  return Buffer.from(item.bytes.buffer);
}
