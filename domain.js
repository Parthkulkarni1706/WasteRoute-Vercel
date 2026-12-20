import { randomUUID } from "node:crypto";
export const id = randomUUID;
export function check(condition, message = "Invalid input", status = 400) {
  if (!condition) throw Object.assign(new Error(message), { status });
}
export function str(v, max = 120, min = 1) {
  check(
    typeof v === "string" && v.trim().length >= min && v.trim().length <= max,
    "Check required text fields and lengths",
  );
  return v.trim();
}
export function num(v, max, min = 0) {
  check(
    v !== "" && v != null && Number.isFinite(+v) && +v >= min && +v <= max,
    "Number outside allowed range",
  );
  return +v;
}
export const one = (v, list) => {
  check(list.includes(v), "Invalid option");
  return v;
};
export const find = (list, key) => {
  const x = list.find((o) => o.id === key);
  check(x, "Record unavailable", 404);
  return x;
};
export const active = (r) => !["Completed", "Cancelled"].includes(r.status);
export const depot = { name: "Municipal depot", lat: 16.853, lng: 74.57 };
export const plant = { name: "Processing centre", lat: 16.879, lng: 74.552 };
export function score(b, reports) {
  const count = reports.filter(
    (r) => r.bin === b.id && r.status === "Verified",
  ).length;
  return {
    ...b,
    count,
    score:
      Math.round(
        (0.5 * b.fill + 0.3 * Math.min(100, count * 10) + 0.2 * b.importance) *
          10,
      ) / 10,
  };
}
export const tier = (b) => (b.score >= 80 ? 2 : b.score >= 50 ? 1 : 0);
export function distance(a, b) {
  const rad = Math.PI / 180;
  const h =
    Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 +
    Math.cos(a.lat * rad) *
      Math.cos(b.lat * rad) *
      Math.sin(((b.lng - a.lng) * rad) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(Math.min(1, h)));
}
export function plan(points, capacity) {
  let pos = depot,
    km = 0,
    load = 0;
  const stops = [];
  while (points.length) {
    points.sort(
      (a, b) =>
        tier(b) - tier(a) ||
        distance(pos, a) - distance(pos, b) ||
        b.score - a.score,
    );
    const next = points.shift(),
      litres = Math.ceil((next.capacity * next.fill) / 100);
    if (load + litres > capacity) continue;
    load += litres;
    km += distance(pos, next);
    pos = next;
    stops.push({ ...next, litres, status: "Pending" });
  }
  return { stops, load, km: +(km + distance(pos, plant)).toFixed(2) };
}
