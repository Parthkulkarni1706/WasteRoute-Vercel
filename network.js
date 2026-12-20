import { networkInterfaces } from "node:os";
import { isIPv4 } from "node:net";

export function privateIP(ip) {
  return isIPv4(ip) && /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(ip);
}
export function phoneAddresses(interfaces) {
  return Object.entries(interfaces)
    .flatMap(([name, list]) =>
      (list || [])
        .filter((x) => !x.internal && privateIP(x.address))
        .map((x) => ({ name, address: x.address })),
    )
    .sort(
      (a, b) =>
        Number(/wi-?fi|wlan|wireless/i.test(b.name)) -
        Number(/wi-?fi|wlan|wireless/i.test(a.name)),
    );
}
export function network(env, mobile) {
  const port = Number(env.PORT || 4000);
  const render = env.RENDER === "true";
  if (render && mobile)
    throw Error("Start hosted WasteRoute with npm run serve.");
  const laptop = "http://localhost:" + port;
  const vercel = env.VERCEL === "1";
  const configured = vercel
    ? env.APP_URL ||
      (env.VERCEL_PROJECT_PRODUCTION_URL &&
        "https://" + env.VERCEL_PROJECT_PRODUCTION_URL)
    : render
      ? env.RENDER_EXTERNAL_URL
      : env.APP_URL;
  if (
    vercel &&
    (!configured?.startsWith("https://") ||
      !env.MONGO_URI ||
      !env.SMTP_HOST ||
      !env.SMTP_USER ||
      !env.SMTP_PASS ||
      !env.SMTP_FROM)
  )
    throw Error("Set the production URL, Atlas and email credentials.");
  const origin = mobile ? laptop : new URL(configured || laptop).origin;
  if (
    render &&
    (!origin.startsWith("https://") ||
      !env.DATA_DIR ||
      !env.SMTP_HOST ||
      !env.SMTP_USER ||
      !env.SMTP_PASS ||
      !env.SMTP_FROM)
  )
    throw Error(
      "Render needs its HTTPS URL, a persistent DATA_DIR and SMTP settings.",
    );
  let phones = [];
  if (mobile) {
    if (env.LAN_IP) {
      if (!privateIP(env.LAN_IP))
        throw Error("LAN_IP must be your laptop's private Wi-Fi IPv4 address.");
      phones = [{ name: "Wi-Fi", address: env.LAN_IP }];
    } else {
      try {
        phones = phoneAddresses(networkInterfaces());
      } catch {}
    }
    if (!phones.length)
      throw Error(
        "Connect to Wi-Fi or set LAN_IP in .env to your Wi-Fi IPv4 address from ipconfig.",
      );
  }
  const phoneURLs = phones.map((p) => "http://" + p.address + ":" + port);
  const allowed = new Set([origin, ...phoneURLs]);
  return {
    port,
    origin,
    render,
    phones,
    phoneURLs,
    allowed,
    host: render || mobile ? "0.0.0.0" : "127.0.0.1",
    inviteURL: phoneURLs[0] || origin,
  };
}
