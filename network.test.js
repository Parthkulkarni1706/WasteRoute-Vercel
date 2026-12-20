import { test } from "node:test";
import assert from "node:assert/strict";
import { network, phoneAddresses, privateIP } from "./network.js";
test("loopback is the default, mobile mode accepts specific phone and laptop URLs", () => {
  const base = network({}, false);
  assert.equal(base.host, "127.0.0.1");
  assert.equal(base.allowed.size, 1);
  const lan = network({ LAN_IP: "192.168.1.8", PORT: "4050" }, true);
  assert.equal(lan.inviteURL, "http://192.168.1.8:4050");
  assert.ok(lan.allowed.has("http://localhost:4050"));
  assert.ok(!lan.allowed.has("http://192.168.1.9:4050"));
  assert.throws(() => network({ LAN_IP: "8.8.8.8" }, true));
  assert.equal(privateIP("172.32.0.1"), false);
  assert.equal(
    phoneAddresses({
      virtual: [{ address: "172.16.0.2" }],
      "Wi-Fi": [{ address: "10.1.1.5" }],
    })[0].address,
    "10.1.1.5",
  );
});
test("hosted mode uses HTTPS, the platform port and a persistent data folder", () => {
  const env = {
    RENDER: "true",
    PORT: "10000",
    APP_URL: "http://localhost:4000",
    RENDER_EXTERNAL_URL: "https://example.onrender.com",
    DATA_DIR: "/var/data",
    SMTP_HOST: "smtp.example.org",
    SMTP_FROM: "test@example.org",
    SMTP_USER: "test",
    SMTP_PASS: "test",
  };
  const live = network(env, false);
  assert.equal(live.inviteURL, env.RENDER_EXTERNAL_URL);
  assert.equal(live.port, 10000);
  assert.equal(live.host, "0.0.0.0");
  assert.throws(() => network({ ...env, DATA_DIR: "" }, false));
  assert.throws(() => network({ ...env, SMTP_PASS: "" }, false));
  assert.throws(() => network(env, true));
});
test("Vercel selects its public HTTPS origin and rejects missing database settings", () => {
  const config = {
    VERCEL: "1",
    VERCEL_PROJECT_PRODUCTION_URL: "demo.vercel.app",
    MONGO_URI: "mongodb://example.invalid/waste",
    SMTP_HOST: "smtp.example.org",
    SMTP_PORT: "587",
    SMTP_USER: "test",
    SMTP_PASS: "test",
    SMTP_FROM: "test@example.org",
  };
  assert.equal(network(config, false).origin, "https://demo.vercel.app");
  assert.equal(
    network({ ...config, APP_URL: "https://custom.example.org" }, false)
      .inviteURL,
    "https://custom.example.org",
  );
  assert.throws(() => network({ ...config, MONGO_URI: "" }, false));
  assert.throws(() =>
    network({ ...config, APP_URL: "http://localhost:4000" }, false),
  );
});
