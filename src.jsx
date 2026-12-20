import { resources } from "./resources.js";
import React, { useEffect, useState as state, useRef } from "react";
import { createRoot } from "react-dom/client";
import { io } from "socket.io-client";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import {
  Search,
  Bell,
  X,
  CircleHelp,
  ArrowLeft,
  ShieldCheck,
  History,
  Route,
  Truck,
  Users,
  LayoutDashboard,
  ClipboardList,
  MapPinned,
  LogOut,
  UserRound,
  ChartColumn,
  Recycle,
  ArrowRight,
  LocateFixed,
  Check,
  Plus,
  Eye,
  EyeOff,
  Trash2,
  Navigation,
} from "lucide-react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import "./style.css";
const socket = __HOSTED__ ? null : io({ autoConnect: false });
function endpoint(path) {
  if (!__HOSTED__) return path;
  const [route, params] = path.split("?");
  return (
    "/api/gateway?route=" +
    encodeURIComponent(route) +
    (params ? "&" + params : "")
  );
}
const date = (t) =>
  t
    ? new Date(t).toLocaleString("en-IN", {
        day: "numeric",
        month: "short",
        hour: "numeric",
        minute: "2-digit",
      })
    : "—";
const by = (list, id) => list.find((x) => x.id === id) || {};
const active = (r) => !["Completed", "Cancelled"].includes(r.status);
const visible = (list) => list.filter((x) => !x.archived);
const level = (p) =>
  p.score >= 80 ? "High" : p.score >= 50 ? "Medium" : "Low";
let context = {},
  db,
  me,
  admin,
  driver,
  go,
  notify,
  reload;
async function post(path, data = {}) {
  const [method, url] = resources[path] || ["POST", "/" + path];
  const r = await fetch(endpoint("/api" + url), {
    method,
    headers: {
      "Content-Type": "application/json",
      "X-WasteRoute": "1",
      "X-Portal": portal,
    },
    body: JSON.stringify(data),
  });
  const result = await r.json();
  if (!r.ok) {
    if (r.status === 401 && me) await reload();
    throw new Error(result.error);
  }
  await reload();
  return result;
}
function Brand() {
  return (
    <div className="brand">
      <i>
        <Route size={25} />
      </i>
      WasteRoute
    </div>
  );
}
function Badge({ children }) {
  return (
    <span className={"badge " + String(children).split(" ")[0]}>
      {children}
    </span>
  );
}
function F({
  name,
  label = name[0].toUpperCase() + name.slice(1),
  type = "text",
  value,
  ...props
}) {
  const [show, set] = state(false),
    [preview, previewFile] = state(null);
  const input = useRef();
  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview);
    },
    [preview],
  );
  useEffect(() => {
    if (type !== "file") return;
    const form = input.current?.form;
    const clear = () => previewFile(null);
    form?.addEventListener("reset", clear);
    return () => form?.removeEventListener("reset", clear);
  }, []);

  return (
    <label>
      {label}
      <span className="field">
        <input
          name={name}
          type={show ? "text" : type}
          ref={input}
          onChange={
            type === "file"
              ? (event) => {
                  const file = event.target.files[0];
                  previewFile(file ? URL.createObjectURL(file) : null);
                }
              : undefined
          }
          defaultValue={value}
          required
          {...props}
        />
        {preview && (
          <img className="filepreview" src={preview} alt={label + " preview"} />
        )}
        {type === "password" && (
          <button
            aria-label="Toggle password"
            className="eye"
            type="button"
            onClick={() => set(!show)}
          >
            {show ? <EyeOff /> : <Eye />}
          </button>
        )}
      </span>
    </label>
  );
}
function Select({
  name,
  label = name[0].toUpperCase() + name.slice(1),
  items,
  value,
}) {
  return (
    <label>
      {label}
      <select required name={name} defaultValue={value || ""}>
        <option value="" disabled>
          Choose {label}
        </option>
        {items.map((x) => (
          <option key={x.id || x} value={x.id || x}>
            {x.name || x.number || x}
          </option>
        ))}
      </select>
    </label>
  );
}
function Form({ children, submit, button = "Save", reset = true }) {
  const [busy, set] = state(false),
    [error, fail] = state("");
  return (
    <form
      onInput={() => fail("")}
      onSubmit={async (e) => {
        e.preventDefault();
        const form = e.currentTarget;
        fail("");
        set(true);
        try {
          const data = Object.fromEntries(new FormData(form));
          if (data.confirm !== undefined && data.password !== data.confirm)
            throw Error("Passwords do not match");
          for (const key in data)
            if (data[key] instanceof File)
              data[key] = data[key].size ? await compress(data[key]) : null;
          await submit(data);
          if (reset) form.reset();
        } catch (err) {
          fail(err.message);
        } finally {
          set(false);
        }
      }}
    >
      {children}
      {error && (
        <div className="problem" role="alert">
          {error}
        </div>
      )}
      <button disabled={busy}>
        {busy ? "Please wait…" : button}
        <ArrowRight size={16} />
      </button>
    </form>
  );
}
async function compress(file) {
  const img = await createImageBitmap(file),
    c = document.createElement("canvas"),
    scale = Math.min(1, 1100 / Math.max(img.width, img.height));
  c.width = img.width * scale;
  c.height = img.height * scale;
  c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL("image/jpeg", 0.75);
}
function Action({ path, data, children, ask, style = "soft" }) {
  const [busy, set] = state(false);
  return (
    <button
      className={style}
      disabled={busy}
      onClick={async () => {
        if (ask && !confirm(ask)) return;
        set(true);
        try {
          const user = me.id;
          await post(path, data);
          if (path === "auth/logout")
            sessionStorage.removeItem("pickup-" + user);
          if (path !== "auth/logout")
            notify(
              path === "start"
                ? "Route started. Head to the first stop."
                : "Changes saved",
            );
        } catch (e) {
          notify(e.message);
        } finally {
          set(false);
        }
      }}
    >
      {children}
    </button>
  );
}
const Password = () => (
  <>
    <F
      name="password"
      label="New password"
      type="password"
      minLength={10}
      placeholder="At least 10 characters"
    />
    <F name="confirm" label="Confirm password" type="password" />
  </>
);
const Details = ({ u = {}, ward = true }) => (
  <>
    <F name="name" label="Full name" value={u.name} />
    <F name="phone" type="tel" minLength={10} maxLength={18} value={u.phone} />
    <F name="address" value={u.address} />
    {ward && <F name="ward" value={u.ward} />}
  </>
);
const portals = {
  citizen: {
    title: "Citizen",
    Icon: UserRound,
    heading: "My neighbourhood",
    intro:
      "Report waste, find nearby bins and track your requests through collection.",
    note: "New residents can register here using their email.",
  },
  driver: {
    title: "Driver",
    Icon: Truck,
    heading: "On the road",
    intro:
      "View assigned stops, navigate your route and upload collection photos.",
    note: "Sign in with your invited email and the password you chose.",
  },
  admin: {
    title: "Admin",
    Icon: ShieldCheck,
    heading: "Collection operations",
    intro:
      "Review reports, manage the fleet and assign priority pickups to drivers.",
    note: "Sign in with your municipal admin email and password.",
  },
};
const portal = location.pathname.split("/")[1].toLowerCase();
const selected = Object.hasOwn(portals, portal) ? portals[portal] : null;
document.title = selected
  ? selected.title + " | WasteRoute"
  : "WasteRoute • Sangli";
function Landing() {
  return (
    <main className="landing">
      <header>
        <Brand />
        <span className="row">
          <MapPinned size={17} /> Sangli, Maharashtra
        </span>
      </header>
      <div className="arrival">
        <div>
          <small>Waste collection in Sangli</small>
          <h1>
            Cleaner streets,
            <br />
            <em>one pickup at a time.</em>
          </h1>
          <p>
            Spotted waste in your area? Tell us where it is and follow your
            report until the crew collects it.
          </p>
          <a href="/citizen">
            Report waste <ArrowRight />
          </a>
        </div>
      </div>
      <div className="pick">
        <h2>Choose your portal</h2>
        <a href="#guide">
          How it works <CircleHelp />
        </a>
      </div>
      <section className="choices">
        {Object.entries(portals).map(([key, { Icon, title, intro }]) => (
          <a key={key} className={"choice " + key} href={"/" + key}>
            <div className="cover">
              <img src={"/" + key + ".jpg"} alt="" />
            </div>
            <div className="info">
              <i>
                <Icon />
              </i>
              <h2>{title}</h2>
              <p>{intro}</p>
              <span>
                {title} login <ArrowRight />
              </span>
            </div>
          </a>
        ))}
      </section>
      <section id="guide" className="guide">
        <h2>How it works</h2>
        {[
          [
            "How do I report waste?",
            "Open Citizen login and create an account or sign in. Choose an issue, add a landmark or pin, estimate the amount and send your report.",
          ],
          [
            "What happens after I report it?",
            "An administrator checks your report and assigns a truck. Open My reports for updates and a photo after collection. You can reopen the report if waste remains.",
          ],
          [
            "How do drivers get access?",
            "Ask your administrator for an invitation. Open the link in your email to set your password, then use Driver login to see your route.",
          ],
        ].map(([q, a]) => (
          <details key={q}>
            <summary>{q}</summary>
            <p>{a}</p>
          </details>
        ))}
      </section>
    </main>
  );
}
function Auth() {
  const [mode, set] = state(
      portal === "driver" && location.hash.startsWith("#activate=")
        ? "activate"
        : "login",
    ),
    [email, setEmail] = state("");
  const { title, intro, Icon, note } = selected;
  const titles = {
    "admin-code": "Create admin account",
    "admin-create": "Verify your admin email",
    "driver-invite": "Activate driver account",
    login: title + " login",
    register: "Create citizen account",
    forgot: "Recover your account",
    reset: "Reset password",
    verify: "Verify your email",
    activate: "Activate driver account",
  };
  const login = mode === "login";
  async function submit(b) {
    if (mode === "driver-invite") {
      const token = b.invite
        .trim()
        .match(/(?:^|#activate=)([0-9a-f]{64})$/i)?.[1];
      if (!token)
        throw Error(
          "Paste the full activation link from your invitation email.",
        );
      b.code = token;
      delete b.invite;
    }
    if (mode === "activate") b.code = location.hash.slice(10);
    await post(
      "auth/" +
        (login
          ? "login/" + portal
          : mode === "driver-invite"
            ? "activate"
            : mode),
      b,
    );
    if (mode === "admin-code") {
      setEmail(b.email);
      set("admin-create");
      return;
    }
    setEmail(b.email || "");
    if (mode === "register" || mode === "forgot") {
      set(mode === "register" ? "verify" : "reset");
      return;
    }
    if (!login) {
      history.replaceState(null, "", "/" + portal);
      set("login");
      await reload();
      notify(
        mode === "admin-create"
          ? "Admin account created. Sign in below."
          : mode === "activate" || mode === "driver-invite"
            ? "Your driver account is ready. Sign in with your invitation email."
            : "Success. Sign in to continue.",
      );
    }
  }
  return (
    <main className={"auth " + portal}>
      <section
        style={{
          backgroundImage:
            "linear-gradient(180deg,#09272199,transparent 37%,#082b26f7),url(/" +
            portal +
            ".jpg)",
        }}
      >
        <a href="/">
          <Brand />
        </a>
        <div>
          <small>SANGLI &nbsp; / &nbsp; {title.toUpperCase()} SERVICES</small>
          <h1>{selected.heading}</h1>
          <p>{intro}</p>
        </div>
      </section>
      <article>
        <div>
          <a className="row back" href="/">
            <ArrowLeft /> All portals
          </a>
          <i>
            <Icon />
          </i>
          <h2>{titles[mode]}</h2>
          <p>
            {mode === "admin-code"
              ? "Use the email set for the first admin. By default, this is the Gmail address WasteRoute uses to send mail."
              : mode === "admin-create"
                ? "Enter the code we emailed you. It expires in 10 minutes. Choose a new password for WasteRoute."
                : mode === "driver-invite"
                  ? "Paste the link your admin sent by email. Then choose a password for Driver login."
                  : login
                    ? note
                    : mode === "activate"
                      ? "Choose a password to accept your driver invitation."
                      : mode === "register"
                        ? "Use an email address that is not registered to another account."
                        : mode === "forgot"
                          ? "Enter the email for your " +
                            title.toLowerCase() +
                            " account."
                          : db.terminalMail
                            ? "Find the six-digit code in the VS Code server terminal."
                            : "Check your inbox and spam folder for the latest six-digit code."}
          </p>
          {login && portal === "admin" && db.adminSetup && (
            <div className="staffBox">
              <b>First time here?</b>
              <p>
                No admin account exists yet. Verify your email to set one up.
              </p>
              <button
                onClick={() => {
                  setEmail("");
                  set("admin-code");
                }}
              >
                <ShieldCheck />
                Create admin account
              </button>
            </div>
          )}
          <Form
            key={mode}
            submit={submit}
            button={
              login
                ? "Sign in"
                : mode === "admin-code"
                  ? "Email me a code"
                  : mode === "admin-create"
                    ? "Create admin account"
                    : mode === "driver-invite"
                      ? "Activate account"
                      : mode === "forgot"
                        ? "Send code"
                        : "Continue"
            }
          >
            {mode === "register" && <Details />}
            {mode === "driver-invite" && (
              <F name="invite" label="Activation link" autoComplete="off" />
            )}
            {mode === "admin-create" && <F name="name" label="Full name" />}
            {mode !== "activate" && mode !== "driver-invite" && (
              <F
                name="email"
                type="email"
                label="Email address"
                value={email}
                readOnly={mode === "admin-create"}
                onChange={(e) => setEmail(e.target.value)}
              />
            )}
            {["verify", "reset", "admin-create"].includes(mode) && (
              <F
                name="code"
                label="Six-digit code"
                autoComplete="one-time-code"
                inputMode="numeric"
                pattern="[0-9]{6}"
                onInput={(e) =>
                  (e.currentTarget.value = e.currentTarget.value
                    .replace(/[^0-9]/g, "")
                    .slice(0, 6))
                }
              />
            )}
            {login ? (
              <>
                <F name="password" type="password" />
                <div className="row between">
                  <label>
                    <input type="checkbox" name="remember" /> Remember me
                  </label>
                  <button
                    type="button"
                    className="link"
                    onClick={() => set("forgot")}
                  >
                    Forgot password?
                  </button>
                </div>
              </>
            ) : (
              mode !== "admin-code" &&
              mode !== "forgot" &&
              mode !== "verify" && <Password />
            )}
          </Form>
          {mode === "admin-create" && (
            <button
              className="soft mt-3"
              onClick={async () => {
                try {
                  await post("auth/admin-code", { email });
                  notify("New admin code sent. Use the latest email.");
                } catch (err) {
                  notify(err.message);
                }
              }}
            >
              Resend admin code
            </button>
          )}
          {["reset", "verify"].includes(mode) && (
            <>
              <button
                className="soft mt-3"
                onClick={async () => {
                  try {
                    await post(
                      mode === "reset" ? "auth/forgot" : "auth/resend",
                      { email },
                    );
                    notify(
                      "If your account matches, use the newest code within 10 minutes.",
                    );
                  } catch (e) {
                    notify(e.message);
                  }
                }}
              >
                Resend code
              </button>
              <p>
                Use the latest code within 10 minutes.{" "}
                {mode === "reset"
                  ? "Only verified " +
                    title.toLowerCase() +
                    " accounts receive reset codes. Check that you chose the right portal."
                  : "Only pending citizen accounts can receive a verification code."}
              </p>
            </>
          )}
          {(!login || portal === "citizen") && (
            <button
              className="link my-4"
              onClick={() => {
                history.replaceState(null, "", "/" + portal);
                set(login ? "register" : "login");
              }}
            >
              {login ? "Create a citizen account" : "Back to sign in"}
            </button>
          )}
          {login && portal === "admin" && !db.adminSetup && (
            <p className="mt-4">
              An admin account already exists. Use the registered admin email or
              choose Forgot password.
            </p>
          )}
          {login && portal === "driver" && (
            <div className="staffBox">
              <b>New driver?</b>
              <p>
                Ask the admin to invite you under Drivers &amp; citizens. Open
                the email link on your device or paste it here.
              </p>
              <button onClick={() => set("driver-invite")}>
                Activate driver account <ArrowRight />
              </button>
              <p>
                Already activated? Sign in above. Your admin assigns the truck
                and stops. Open My tasks to start collecting.
              </p>
            </div>
          )}
          {login && portal === "citizen" && (
            <button className="link" onClick={() => set("verify")}>
              Finish email verification
            </button>
          )}
        </div>
      </article>
    </main>
  );
}
function MapView({ points, route = false, pick, report = false }) {
  const [road, estimate] = state(null);
  const ref = useRef(),
    [offline, setOffline] = state(false);
  useEffect(() => {
    estimate(null);
    setOffline(false);
    const map = L.map(ref.current, {
      scrollWheelZoom: false,
      zoomAnimation: false,
      fadeAnimation: false,
      trackResize: false,
    }).setView([16.855, 74.58], 13);
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution:
        '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      maxZoom: 19,
    })
      .on("tileerror", () => setOffline(true))
      .on("tileload", () => setOffline(false))
      .addTo(map);
    const list = route ? [db.depot, ...points, db.plant] : points;
    const coords = list.map((p, i) => {
      const pos = [p.lat, p.lng],
        label = document.createElement("b");
      label.textContent =
        (p.name || "New collection point") +
        (p.fill != null ? " · " + p.fill + "% full" : "");
      if (report) {
        const action = document.createElement("button");
        action.type = "button";
        action.textContent = "Report waste here";
        action.className = "mt-3";
        action.onclick = () => go("Report waste", { bin: p.id });
        label.append(action);
      }
      L.marker(pos, {
        icon: L.divIcon({
          html: String(
            route && i === 0
              ? "D"
              : route && i === list.length - 1
                ? "P"
                : i + (route ? 0 : 1),
          ),
          className: "pin " + level(p),
          iconSize: [30, 30],
        }),
      })
        .addTo(map)
        .bindPopup(label);
      return pos;
    });
    if (coords.length)
      map.fitBounds(coords, { animate: false, padding: [32, 32], maxZoom: 15 });
    let disposed = false;
    const observer = new ResizeObserver(() => {
      if (disposed) return;
      map.invalidateSize();
      if (coords.length)
        map.fitBounds(coords, {
          animate: false,
          padding: [32, 32],
          maxZoom: 15,
        });
    });
    observer.observe(ref.current);
    const ctrl = new AbortController();
    if (route) {
      const line = L.polyline(coords, {
        color: "#167658",
        dashArray: "6 6",
      }).addTo(map);
      fetch(
        "https://router.project-osrm.org/route/v1/driving/" +
          coords.map((p) => p[1] + "," + p[0]).join(";") +
          "?overview=full&geometries=geojson",
        { signal: ctrl.signal },
      )
        .then((r) => r.json())
        .then((d) => {
          if (!ctrl.signal.aborted && d.routes?.length) {
            line
              .setLatLngs(
                d.routes[0].geometry.coordinates.map(([x, y]) => [y, x]),
              )
              .setStyle({ dashArray: null });
            const info = d.routes[0];
            if (
              Number.isFinite(info.distance) &&
              Number.isFinite(info.duration)
            )
              estimate(
                (info.distance / 1000).toFixed(1) +
                  " km by road · About " +
                  Math.ceil(info.duration / 60) +
                  " min driving, excluding pickup time",
              );
            map.fitBounds(line.getBounds(), {
              animate: false,
              padding: [24, 24],
            });
          }
        })
        .catch(() => {});
    }
    if (pick) map.on("click", (e) => pick(e.latlng));
    return () => {
      disposed = true;
      observer.disconnect();
      ctrl.abort();
      map.stop();
      map.remove();
    };
  }, [JSON.stringify(points), route]);
  return (
    <>
      <div ref={ref} className={offline ? "map gridmap" : "map"} />
      {road && <div className="loadbox">{road}</div>}
      {offline && (
        <p>
          The street map could not load. Markers still show relative positions.
        </p>
      )}
      {route && (
        <p>
          D · Depot → numbered stops → P · Processing centre. Dashed lines show
          straight-line estimates.
        </p>
      )}
    </>
  );
}
function Photo({ file, label }) {
  return file ? (
    <a
      href={endpoint("/api/photos/" + file + "?portal=" + portal)}
      target="_blank"
      rel="noreferrer"
    >
      <img
        alt={label}
        src={endpoint("/api/photos/" + file + "?portal=" + portal)}
      />
      {label}
    </a>
  ) : null;
}
function Empty({
  icon: Icon = ClipboardList,
  title,
  children,
  action,
  target,
}) {
  return (
    <section className="card empty">
      <i>
        <Icon />
      </i>
      <h3>{title}</h3>
      <p>{children}</p>
      {action && (
        <button className="soft" onClick={() => go(target)}>
          {action}
          <ArrowRight />
        </button>
      )}
    </section>
  );
}
function Points() {
  const [edit, set] = state(null);
  return (
    <>
      <div className="row between">
        <p>
          {publicBins().length
            ? "Tap a marker to see the collection point."
            : "Collection locations"}
        </p>
        {admin && (
          <button onClick={() => set({})}>
            <Plus /> Add point
          </button>
        )}
      </div>
      {edit && (
        <section className="card">
          <h3>{edit.id ? "Edit" : "New"} collection point</h3>
          <p>
            Click the location on the map or enter its coordinates. Use 100 for
            a hospital, 90 for a market or 60 for a residential area.
          </p>
          <button
            className="soft mt-3"
            onClick={() => getGPS((pos) => set({ ...edit, ...pos }))}
          >
            Use my location
          </button>
          <MapView
            points={edit.lat != null ? [edit] : []}
            pick={({ lat, lng }) => set({ ...edit, lat, lng })}
          />
          <Form
            key={edit.id}
            submit={async (b) => {
              await post("bin", { ...b, id: edit.id });
              set(null);
            }}
          >
            <div className="cols">
              <F name="name" value={edit.name} />
              <F
                name="capacity"
                label="Capacity (L)"
                type="number"
                min="1"
                value={edit.capacity}
              />
              <F
                name="fill"
                label="Fill (%)"
                type="number"
                max="100"
                min="0"
                value={edit.fill}
              />
              <F
                name="importance"
                label="Location priority (0–100)"
                type="number"
                min="0"
                max="100"
                value={edit.importance}
              />
              {["lat", "lng"].map((k) => (
                <F
                  key={k + edit[k]}
                  name={k}
                  type="number"
                  step="any"
                  value={edit[k]}
                />
              ))}
            </div>
          </Form>
          <button className="link mt-3" onClick={() => set(null)}>
            Cancel
          </button>
        </section>
      )}
      <PointTable edit={admin ? set : null} />
    </>
  );
}
function PointTable({ edit }) {
  const [search, setSearch] = state(""),
    [tier, setTier] = state("");
  const [origin, locate] = state(null);
  const distance = (p) => L.latLng(origin).distanceTo(L.latLng(p.lat, p.lng));
  const all = admin ? visible(db.bins) : publicBins();
  if (origin) all.sort((a, b) => distance(a) - distance(b));
  const points = all.filter(
    (p) =>
      (!tier || level(p) === tier) &&
      p.name.toLowerCase().includes(search.toLowerCase()),
  );
  if (!all.length)
    return (
      <Empty
        icon={MapPinned}
        action={admin ? null : "Report by address"}
        target="Report waste"
        title="No public bins listed yet"
      >
        {admin
          ? "Add a point with its coordinates to start planning pickups."
          : "You can still request collection using a street, landmark or map pin."}
      </Empty>
    );
  return (
    <section className="card">
      <h3>{admin ? "Collection priority" : "Public bins and pickup times"}</h3>
      <p>
        {admin
          ? "Scores use 50% fill level, 30% verified complaints and 20% location priority."
          : "Find a bin on the map or report a problem from the list."}
      </p>
      {!admin && (
        <button
          className="soft mt-3"
          onClick={() => (origin ? locate(null) : getGPS(locate))}
        >
          {origin ? "Clear distance sorting" : "Find nearest bins"}
        </button>
      )}
      {origin && <p>Nearest first. Distances are straight-line estimates.</p>}
      <div className="cols mt-4">
        <input
          placeholder="Find a collection point"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <select
          aria-label="Priority"
          value={tier}
          onChange={(e) => setTier(e.target.value)}
        >
          <option value="">All priorities</option>
          {["High", "Medium", "Low"].map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
      </div>
      {points.length ? (
        <MapView points={points} report={!admin} />
      ) : (
        <p>
          No points match.{" "}
          <button
            className="link"
            onClick={() => {
              setSearch("");
              setTier("");
            }}
          >
            Clear filters
          </button>
        </p>
      )}
      <div className="overflow-x-auto">
        <table>
          <thead>
            <tr>
              {[
                "Point",
                "Fill",
                "Reports",
                "Priority",
                "Last pickup",
                "Assignment",
                "",
              ].map((t) => (
                <th key={t}>{t}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {points.map((p, i) => (
              <tr key={p.id}>
                <td>
                  {i + 1}. {p.name}
                  {origin && <p>{(distance(p) / 1000).toFixed(2)} km away</p>}
                  <p>
                    {p.capacity} L {p.temporary ? "· One-time pickup" : ""}
                  </p>
                  {!admin && (
                    <button
                      className="link"
                      onClick={() => go("Report waste", { bin: p.id })}
                    >
                      Report here
                    </button>
                  )}
                </td>
                <td>
                  {p.fill}%<progress max={100} value={p.fill} />
                </td>
                <td>{p.count}</td>
                <td>
                  <Badge>{level(p)}</Badge> {p.score}
                </td>
                <td>{date(p.last)}</td>
                <td>
                  {db.routes.some(
                    (r) =>
                      active(r) &&
                      r.stops.some(
                        (s) => s.id === p.id && s.status === "Pending",
                      ),
                  )
                    ? date(p.next)
                    : "—"}
                </td>
                <td>
                  {edit && (
                    <div className="row">
                      <button
                        className="soft"
                        onClick={() => {
                          edit(p);
                          window.scrollTo({ top: 0, behavior: "smooth" });
                        }}
                      >
                        Edit
                      </button>
                      <Action
                        path="retire"
                        ask="Retire point?"
                        data={{ kind: "bin", id: p.id }}
                      >
                        <Trash2 />
                      </Action>
                    </div>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
const issueList = [
  "Overflowing bin",
  "Illegal dumping",
  "Missed collection",
  "Damaged bin",
  "Plastic waste",
  "Other",
];
const publicBins = () => visible(db.bins).filter((p) => !p.temporary);
const place = (r) => by(db.bins, r.bin).name || r.address || "Pinned location";
const ticket = (r) => "WR-" + r.id.slice(0, 8).toUpperCase();
const capacityLabels = ["25", "50", "75", "100"];
function getGPS(done) {
  if (!window.isSecureContext) {
    notify("GPS needs HTTPS. Enter a landmark or place a pin on the map.");
    return;
  }
  if (!navigator.geolocation) {
    notify("GPS unavailable. Use the map or enter an address.");
    return;
  }
  navigator.geolocation.getCurrentPosition(
    ({ coords }) => done({ lat: coords.latitude, lng: coords.longitude }),
    () =>
      notify(
        "Location unavailable. Type a landmark or select a spot on the map.",
      ),
    { timeout: 10000 },
  );
}
function Pin({ value, onChange, required = false }) {
  const [open, show] = state(required || !!value);
  return (
    <div className="pinBox">
      <div className="row">
        <button
          type="button"
          className="soft"
          onClick={() =>
            getGPS((pos) => {
              onChange(pos);
              show(true);
            })
          }
        >
          <LocateFixed /> Use my location
        </button>
        <button className="soft" type="button" onClick={() => show(!open)}>
          <MapPinned />
          {open ? "Hide map" : "Choose on map"}
        </button>
        {value && !required && (
          <button type="button" className="link" onClick={() => onChange(null)}>
            Remove pin
          </button>
        )}
      </div>
      {open && (
        <>
          <p>Click the pickup location to place or move the pin.</p>
          <MapView
            points={value ? [{ ...value, name: "Pickup location" }] : []}
            pick={({ lat, lng }) => onChange({ lat, lng })}
          />
        </>
      )}
      {required ? (
        <div className="cols">
          <F
            name="lat"
            label="Latitude"
            key={"lat" + value?.lat}
            value={value?.lat}
            type="number"
            step="any"
            min="-90"
            max="90"
          />
          <F
            name="lng"
            label="Longitude"
            key={"lng" + value?.lng}
            value={value?.lng}
            type="number"
            step="any"
            min="-180"
            max="180"
          />
        </div>
      ) : (
        value && (
          <p>
            Pin attached · {value.lat.toFixed(5)}, {value.lng.toFixed(5)}
          </p>
        )
      )}
    </div>
  );
}
function NewReport() {
  const [draft] = state(() => (context.resume ? readDraft() : null));
  const [description, describe] = state(draft?.description || "");
  const key = "pickup-" + me.id;
  function saveDraft() {
    try {
      sessionStorage.setItem(
        key,
        JSON.stringify({ description, issue, point, pos, address, fill }),
      );
      go("Overview");
      notify("Saved in this tab. Add your photo again before sending.");
    } catch {
      notify("This browser could not save your draft.");
    }
  }

  const [pos, set] = state(draft?.pos || null),
    [point, choose] = state(
      context.bin || publicBins().find((p) => p.id === draft?.point)?.id || "",
    ),
    [issue, change] = state(context.issue || draft?.issue || ""),
    [fill, amount] = state(draft?.fill || ""),
    [address, type] = state(draft?.address || "");
  const points = publicBins();
  return (
    <div className="requestGrid">
      <section className="card">
        <h3>Request a waste pickup</h3>
        <p>
          You can report a street, an open area or a public bin. No bin
          registration is needed.
        </p>
        <Form
          button="Send report"
          submit={async (b) => {
            if (!point && !pos && !address.trim())
              throw Error("Enter a landmark or select a location.");
            const data = await post("report", {
              ...b,
              bin: point,
              address,
              ...(point ? {} : pos),
            });
            if (draft) sessionStorage.removeItem(key);
            notify("Report sent. The municipality will review your request.");
            go("My reports", { focus: data.id });
          }}
        >
          <fieldset>
            <legend>1 · What needs attention?</legend>
            <div className="options">
              {issueList.map((x, i) => (
                <label key={x} className={issue === x ? "chosen" : ""}>
                  <input
                    required
                    type="radio"
                    name="type"
                    value={x}
                    checked={issue === x}
                    onChange={() => change(x)}
                  />
                  {x}
                </label>
              ))}
            </div>
          </fieldset>
          <fieldset>
            <legend>2 · Where is the waste?</legend>
            {points.length > 0 && (
              <label>
                Location
                <select value={point} onChange={(e) => choose(e.target.value)}>
                  <option value="">Street address or map pin</option>
                  {points.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {!point && (
              <>
                <label>
                  Street, area or landmark
                  <input
                    required={!pos}
                    value={address}
                    maxLength={180}
                    minLength={3}
                    onChange={(e) => type(e.target.value)}
                    placeholder="e.g. Outside the east gate of WCE, Vishrambag"
                  />
                </label>
                <p>
                  A landmark is enough. A pin helps the driver find the exact
                  spot.
                </p>
                <Pin value={pos} onChange={set} />
              </>
            )}
          </fieldset>
          <fieldset>
            <legend>3 · How much waste is there?</legend>
            <div className="options amounts">
              {capacityLabels.map((x, i) => (
                <label key={x} className={fill === x ? "chosen" : ""}>
                  <input
                    type="radio"
                    name="fill"
                    value={x}
                    required
                    checked={fill === x}
                    onChange={() => amount(x)}
                  />
                  <span>
                    {["Small", "Half full", "Nearly full", "Overflowing"][i]}
                    <small>{x}%</small>
                  </span>
                </label>
              ))}
            </div>
            <label>
              Describe the problem
              <textarea
                name="description"
                value={description}
                onChange={(e) => describe(e.target.value)}
                required
                maxLength={600}
                placeholder="What should the crew look for?"
              />
            </label>
            <F
              name="photo"
              label="Add a photo (optional)"
              type="file"
              accept="image/*"
              required={false}
            />
          </fieldset>
        </Form>
        <button className="link mt-4" onClick={saveDraft}>
          Save draft
        </button>
        <p>
          Keeps one draft in this tab until you sign out. Photos are excluded.
        </p>
      </section>
      <div className="stack">
        <section className="card">
          <h3>Check your request</h3>
          <progress
            value={
              [
                issue,
                point || pos || address.trim().length >= 3,
                fill,
                description.trim(),
              ].filter(Boolean).length
            }
            max="4"
          />
          <div className="summaryLine">
            <small>PROBLEM</small>
            {issue || "Choose a waste issue"}
          </div>
          <div className="summaryLine">
            <small>PICKUP LOCATION</small>
            {point
              ? by(points, point).name
              : address || (pos ? "Pinned on map" : "Add a landmark or a pin")}
          </div>
          <div className="summaryLine">
            <small>ESTIMATED AMOUNT</small>
            {fill ? fill + "%" : "Choose an amount"}
          </div>
        </section>
        <Steps />
      </div>
    </div>
  );
}
function Review({ r }) {
  const [method, choose] = state(r.bin || ""),
    [pos, set] = state(r.lat != null ? { lat: r.lat, lng: r.lng } : null);
  const options = publicBins().filter((x) => !x.next);
  return (
    <div className="review">
      <h3>Review this report</h3>
      <Form
        button="Verify for pickup"
        submit={async (b) => {
          await post("review", {
            ...b,
            id: r.id,
            bin: method,
            status: "Verified",
          });
          notify("Verified. Plan a route to assign this pickup.");
        }}
      >
        {!r.bin && (
          <>
            <label>
              Where should the crew go?
              <select value={method} onChange={(e) => choose(e.target.value)}>
                <option value="">
                  Create a pickup at the reported location
                </option>
                {options.map((p) => (
                  <option key={p.id} value={p.id}>
                    Link to {p.name}
                  </option>
                ))}
              </select>
            </label>
            {!method && (
              <>
                <F
                  name="name"
                  label="Stop name for the driver"
                  maxLength={180}
                  value={r.address || "Pickup " + ticket(r)}
                />
                <p>
                  {pos
                    ? "Check the pin before you verify this stop."
                    : "Find the landmark on the map and click it, or enter its coordinates below."}{" "}
                  Use your location only if you are at the pickup site.
                </p>
                <Pin value={pos} onChange={set} required />
                <div className="cols">
                  <F
                    name="capacity"
                    label="Full load estimate (litres)"
                    type="number"
                    min={1}
                    value={500}
                  />
                  <label>
                    Location priority
                    <select name="importance" defaultValue="60">
                      <option value="100">Hospital · 100</option>
                      <option value="90">Market · 90</option>
                      <option value="80">School or college · 80</option>
                      <option value="60">Residential · 60</option>
                      <option value="40">Park · 40</option>
                    </select>
                  </label>
                </div>
                <label>
                  <input type="checkbox" name="permanent" /> Add as a permanent
                  public collection point
                </label>
                <p>
                  Leave unchecked for a one-time stop. One-time locations stay
                  off the public bin map.
                </p>
              </>
            )}
          </>
        )}
        <F
          name="fill"
          label="Confirmed fill (%)"
          type="number"
          min="0"
          max="100"
          value={r.fill}
        />
      </Form>
      <details>
        <summary>Reject this report</summary>
        <Form
          button="Reject report"
          submit={async (b) => {
            await post("review", { ...b, id: r.id, status: "Rejected" });
            notify("Reason sent to the citizen");
          }}
        >
          <F name="reason" label="Reason shown to the citizen" />
        </Form>
      </details>
    </div>
  );
}
const progressLabels = [
  "Submitted",
  "Verified",
  "Assigned",
  "In progress",
  "Resolved",
];
function ReportCard({ r }) {
  const [expanded, expand] = state(context.focus === r.id);
  const next = {
    Submitted: admin
      ? "Confirm the pickup location and fill level, or explain why the report cannot be accepted."
      : "Your request is with the municipality. You do not need to submit it again.",
    Verified: admin
      ? "Ready to assign. Select a driver and truck in Routes."
      : "The municipality verified your request. A driver has not yet been assigned.",
    Assigned: "A driver has been assigned. Planned start · " + date(r.pickup),
    "In progress": "The driver has started the route.",
    Resolved: "Collected · " + date(r.resolved),
    Rejected: "This report was declined. See the reason below.",
  }[r.progress];
  return (
    <section className="card complaint">
      <div className="row between">
        <small>
          {ticket(r)} · {date(r.created)}
        </small>
        <Badge>{r.progress}</Badge>
      </div>
      <h3>{r.type}</h3>
      <div className="row">
        <MapPinned size={17} />
        {place(r)}{" "}
        {r.address && r.address !== place(r) ? " · " + r.address : ""}
      </div>
      <p>
        Reported fill · {r.fill}%{" "}
        {admin && " · " + by(db.users, r.citizen).name}
      </p>
      <div className="my-3">{r.description}</div>
      <div className="row">
        <Photo file={r.photo} label="Reported waste" />
        <Photo file={r.proof} label="After collection" />
        {r.lat != null && (
          <a
            href={
              "https://www.openstreetmap.org/?mlat=" + r.lat + "&mlon=" + r.lng
            }
            target="_blank"
            rel="noreferrer"
          >
            View reported pin
          </a>
        )}
      </div>
      {r.progress !== "Rejected" && (
        <ol className="timeline">
          {progressLabels.map((s, i) => (
            <li
              key={s}
              className={
                i <= progressLabels.indexOf(r.progress) ? "reached" : ""
              }
            >
              {s}
            </li>
          ))}
        </ol>
      )}
      <div className="advice">
        {next}
        {r.reason && (
          <p>
            {r.status === "Rejected" ? "Reason" : "Reopening note"} · {r.reason}
          </p>
        )}
        {r.events?.at(-1)?.text.startsWith("Pickup delayed") && (
          <p>{r.events.at(-1).text}</p>
        )}
      </div>
      {admin && r.status === "Submitted" && (
        <>
          <button className="mt-3" onClick={() => expand(!expanded)}>
            {expanded ? "Close review" : "Review report"}
          </button>
          {expanded && <Review r={r} />}
        </>
      )}
      {admin && r.progress === "Verified" && (
        <button className="mt-3" onClick={() => go("Routes", { bin: r.bin })}>
          Assign this pickup <ArrowRight />
        </button>
      )}
      {r.events?.length > 0 && (
        <details>
          <summary>Activity history</summary>
          {[...r.events].reverse().map((e, i) => (
            <p key={i}>
              {date(e.at)} · {e.text}
            </p>
          ))}
        </details>
      )}
      {r.rating && (
        <p>
          ★ {r.rating}/5 · {r.feedback}
        </p>
      )}
      {!admin && r.status === "Resolved" && (
        <>
          <details>
            <summary>
              {r.rating ? "Update feedback" : "Rate this collection"}
            </summary>
            <Form
              button="Save feedback"
              submit={async (b) => {
                await post("feedback", { ...b, id: r.id });
                notify("Thank you. Your feedback was saved.");
              }}
            >
              <Select
                name="rating"
                label="Rating out of 5"
                items={["5", "4", "3", "2", "1"]}
              />
              <F name="feedback" />
            </Form>
          </details>
          <details>
            <summary>Still not clean? Reopen report</summary>
            <Form
              button="Reopen report"
              submit={async (b) => {
                await post("reopen", { ...b, id: r.id });
                notify("Reopened for review");
              }}
            >
              <F name="reason" label="What still needs attention?" />
            </Form>
          </details>
        </>
      )}
    </section>
  );
}
function Reports() {
  const [query, q] = state(""),
    [status, filter] = state(context.status || ""),
    [day, setDay] = state("");
  const list = db.reports
    .filter(
      (r) =>
        (!day || new Date(r.created).toLocaleDateString("sv-SE") === day) &&
        (!status || r.progress === status) &&
        [place(r), r.address, r.type, ticket(r)]
          .join(" ")
          .toLowerCase()
          .includes(query.toLowerCase()),
    )
    .sort(
      (a, b) => Number(b.id === context.focus) - Number(a.id === context.focus),
    );
  return (
    <div className="stack">
      <section className="card">
        <div className="row between">
          <h3>
            {list.length} {list.length === 1 ? "report" : "reports"}
          </h3>
          {!admin && (
            <button onClick={() => go("Report waste")}>
              <Plus />
              New report
            </button>
          )}
        </div>
        <div className="chips">
          {["", ...progressLabels, "Rejected"].map((s) => (
            <button
              key={s}
              aria-pressed={status === s}
              onClick={() => filter(s)}
            >
              {s || "All"}
              <b>{db.reports.filter((r) => !s || r.progress === s).length}</b>
            </button>
          ))}
        </div>
        <div className="filters">
          <input
            placeholder="Search area, issue or report ID"
            value={query}
            onChange={(e) => q(e.target.value)}
          />
          <input
            aria-label="Report date"
            type="date"
            value={day}
            onChange={(e) => setDay(e.target.value)}
          />
          <button
            className="link"
            onClick={() => {
              q("");
              filter("");
              setDay("");
            }}
          >
            Clear
          </button>
        </div>
      </section>
      {!list.length && (
        <Empty title={db.reports.length ? "No matches" : "No reports yet"}>
          {db.reports.length
            ? "Clear the filters to see all reports."
            : admin
              ? "New citizen reports appear here automatically."
              : "Use New report to tell the municipality where you need a pickup."}
        </Empty>
      )}
      {list.map((r) => (
        <ReportCard key={r.id} r={r} />
      ))}
    </div>
  );
}
const busy = (k, id) => db.routes.some((r) => active(r) && r[k] === id);
const drivers = () => db.users.filter((u) => u.role === "DRIVER");
function Fleet() {
  const [edit, set] = state({});
  return (
    <div className="split">
      <section className="card">
        <h3>{edit.id ? "Edit" : "Add"} vehicle</h3>
        <Form
          key={edit.id}
          submit={async (b) => {
            await post("vehicle", { ...b, id: edit.id });
            set({});
            notify("Vehicle saved");
          }}
        >
          <F name="number" label="Registration number" value={edit.number} />
          <F
            name="capacity"
            type="number"
            label="Capacity in litres"
            min="1"
            value={edit.capacity}
          />
          <label>
            <input
              type="checkbox"
              name="maintenance"
              defaultChecked={edit.maintenance}
            />{" "}
            Under maintenance
          </label>
        </Form>
        {edit.id && (
          <button className="link mt-3" onClick={() => set({})}>
            Cancel
          </button>
        )}
      </section>
      <div className="stack">
        {!visible(db.vehicles).length && (
          <Empty icon={Truck} title="Your fleet is empty">
            Add a vehicle to make it available for dispatch.
          </Empty>
        )}
        {visible(db.vehicles).map((v) => (
          <section className="card" key={v.id}>
            <div className="row between">
              <h3>{v.number}</h3>
              <Badge>
                {v.maintenance
                  ? "Maintenance"
                  : busy("vehicle", v.id)
                    ? "On route"
                    : "Available"}
              </Badge>
            </div>
            <p>{v.capacity} L</p>
            <div className="row mt-4">
              <button className="soft" onClick={() => set(v)}>
                Edit
              </button>
              <Action path="retire" data={{ id: v.id }} ask="Retire vehicle?">
                Retire
              </Action>
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
function People() {
  const [term, search] = state(""),
    [role, filterRole] = state("");
  return (
    <div className="split">
      <section className="card">
        <h3>Invite driver</h3>
        <p>
          Use a separate email for each driver.{" "}
          {db.terminalMail
            ? "The activation link will appear in the server terminal."
            : "The driver will receive a link by email."}{" "}
          The link lasts 24 hours. Once the driver sets a password, click Assign
          task beside their name. A preferred vehicle alone does not assign
          work.
        </p>
        <Form
          button="Send activation link"
          submit={async (b) => {
            await post("driver", b);
            notify(
              db.terminalMail
                ? "Activation link in terminal"
                : "Invitation sent",
            );
          }}
        >
          <Details ward={false} />
          <F name="email" type="email" />
          <F name="licence" label="Driving licence" />
          <F name="employee" label="Employee ID" />
          <label>
            Preferred vehicle (optional)
            <select name="preferred">
              <option value="">No preference</option>
              {visible(db.vehicles).map((v) => (
                <option key={v.id} value={v.id}>
                  {v.number}
                </option>
              ))}
            </select>
          </label>
        </Form>
      </section>
      <div className="stack">
        {db.users.length === 1 ? (
          <Empty icon={Users} title="No team members or citizens yet">
            Invite a driver here. Citizens register from the sign-in page.
          </Empty>
        ) : (
          <div className="cols">
            <input
              value={term}
              placeholder="Find by name or email"
              onChange={(e) => search(e.target.value)}
            />
            <select value={role} onChange={(e) => filterRole(e.target.value)}>
              <option value="">All users</option>
              <option value="CITIZEN">Citizens</option>
              <option value="DRIVER">Drivers</option>
            </select>
          </div>
        )}
        {db.users
          .filter(
            (u) =>
              u.role !== "ADMIN" &&
              (!role || role === u.role) &&
              (u.name + " " + u.email)
                .toLowerCase()
                .includes(term.toLowerCase()),
          )
          .map((u) => (
            <section className="card" key={u.id}>
              <div className="row between">
                <h3>{u.name}</h3>
                <Badge>{u.role}</Badge>
              </div>
              <p>
                {u.email} · {u.phone} {u.employee}{" "}
                {by(db.vehicles, u.preferred).number}
              </p>
              <p>
                {!u.active
                  ? "Deactivated"
                  : !u.verified
                    ? "Pending verification"
                    : busy("driver", u.id)
                      ? "On route"
                      : "Verified"}
              </p>
              <div className="row mt-4">
                {u.role === "DRIVER" &&
                  u.active &&
                  u.verified &&
                  (busy("driver", u.id) ? (
                    <button
                      onClick={() =>
                        go("Routes", {
                          active: true,
                          route: db.routes.find(
                            (r) => r.driver === u.id && active(r),
                          ).id,
                        })
                      }
                    >
                      View assignment
                    </button>
                  ) : (
                    <button onClick={() => go("Routes", { driver: u.id })}>
                      <Truck />
                      Assign task
                    </button>
                  ))}
                <Action
                  path="toggle"
                  data={{ id: u.id }}
                  ask="Change account access?"
                >
                  {u.active ? "Deactivate" : "Activate"}
                </Action>
                {!u.verified && u.active && u.role === "DRIVER" && (
                  <Action path="invite" data={{ id: u.id }}>
                    Resend invite
                  </Action>
                )}
              </div>
            </section>
          ))}
      </div>
    </div>
  );
}
function Run({ r }) {
  const focus = useRef();
  useEffect(() => {
    if (context.route === r.id && r.id)
      focus.current?.scrollIntoView({ block: "start" });
  }, [r.id]);

  const pending = r.stops.find((x) => x.status === "Pending");
  return (
    <section ref={focus} className="card">
      <div className="row between">
        <h3>
          {by(db.vehicles, r.vehicle).number} ·{" "}
          {admin ? by(db.users, r.driver).name : me.name}
        </h3>
        <Badge>{r.status || "Preview"}</Badge>
      </div>
      <p>
        {r.stops.length} {r.stops.length === 1 ? "stop" : "stops"} · {r.km} km
        straight-line estimate · {r.load} L planned ·{" "}
        {r.scheduled ? "Start " + date(r.scheduled) : "Start on assignment"}
      </p>
      {r.id && (
        <>
          <progress
            className="routeMeter"
            max={r.stops.length}
            value={r.stops.filter((s) => s.status !== "Pending").length}
          />
          <p>
            {r.stops.filter((s) => s.status === "Collected").length} collected ·{" "}
            {r.stops.filter((s) => s.status === "Blocked").length} skipped ·{" "}
            {r.stops.filter((s) => s.status === "Pending").length} pending
          </p>
        </>
      )}
      {driver && active(r) && pending && (
        <div className="staffBox">
          <b>
            Stop {r.stops.indexOf(pending) + 1} of {r.stops.length} ·{" "}
            {pending.name}
          </b>
          <p>
            {r.status === "Assigned"
              ? "Start your route to unlock directions and photo uploads."
              : "Use Navigate for directions. Take one photo before collection and another after. If you cannot collect, select Unable to collect and enter a reason."}
          </p>
        </div>
      )}
      {driver && r.status === "Assigned" && (
        <Action path="start" data={{ id: r.id }} style="mt-3">
          Start route
        </Action>
      )}
      {driver && r.status === "In progress" && (
        <div className="advice">
          Next stop · {pending?.name}. Take a photo before clearing the waste
          and another when finished.
        </div>
      )}
      {driver && pending && active(r) && (
        <button
          className="soft mt-3"
          onClick={(e) =>
            e.currentTarget
              .closest("section")
              .querySelector(".nextPickup")
              ?.scrollIntoView({ block: "center" })
          }
        >
          Go to stop {r.stops.indexOf(pending) + 1} · {pending.name}
          <ArrowRight />
        </button>
      )}
      {active(r) && <MapView route points={r.stops} />}
      {r.stops.map((s, i) => (
        <div className={s === pending ? "stop nextPickup" : "stop"} key={s.id}>
          <div className="row between">
            <b>
              {i + 1}. {s.name}
            </b>
            <Badge>{s.status}</Badge>
          </div>
          <p>
            {s.litres} L · {level(s)} priority · {s.reason || date(s.time)}
          </p>
          {!!s.issues?.length && (
            <p>Reported issues · {[...new Set(s.issues)].join(", ")}</p>
          )}
          <div className="row">
            <Photo file={s.before} label="Before" />
            <Photo file={s.after} label="After" />
          </div>
          {driver && r.status === "In progress" && s === pending && (
            <>
              <a
                className="row my-3 directions"
                href={
                  "https://www.google.com/maps/dir/?api=1&destination=" +
                  s.lat +
                  "," +
                  s.lng
                }
                target="_blank"
                rel="noreferrer"
              >
                <Navigation /> Navigate
              </a>
              <Form
                button="Confirm collection"
                submit={async (b) => {
                  await post("collect", { ...b, id: r.id, bin: s.id });
                  notify("Pickup saved");
                  if (
                    r.stops.filter((x) => x.status === "Pending").length === 1
                  )
                    go("History");
                }}
              >
                <div className="cols">
                  <F
                    name="before"
                    label="Before photo"
                    type="file"
                    accept="image/*"
                  />
                  <F
                    name="after"
                    label="After photo"
                    type="file"
                    accept="image/*"
                  />
                </div>
              </Form>
              <details>
                <summary>Unable to collect?</summary>
                <Form
                  button="Skip stop"
                  submit={async (b) => {
                    await post("blocked", { ...b, id: r.id, bin: s.id });
                    notify("Skip reason sent to the administrator");
                    if (
                      r.stops.filter((x) => x.status === "Pending").length === 1
                    )
                      go("History");
                  }}
                >
                  <F name="reason" />
                </Form>
              </details>
            </>
          )}
        </div>
      ))}
      {admin && r.id && active(r) && (
        <Action
          path="cancel"
          data={{ id: r.id }}
          ask="Release remaining stops and cancel this route?"
        >
          Cancel route
        </Action>
      )}
    </section>
  );
}
function Routes({ only = "" }) {
  const [picked, choose] = state(context.active ? "Active" : ""),
    [custom, configure] = state(context.bin ? [context.bin] : null);
  const eligible = readyPoints();
  const preset = freeDrivers().find((d) => d.id === context.driver);
  const preferred = freeTrucks().find((v) => v.id === preset?.preferred)?.id;
  const [truck, selectTruck] = state(preferred || "");
  const filter = only || picked;
  const missing = !eligible.length
    ? db.reports.some((r) => r.status === "Submitted")
      ? ["Verify a citizen report", "Reports"]
      : ["Check collection points", "Points"]
    : !freeTrucks().length
      ? ["Add or free a vehicle", "Fleet"]
      : !freeDrivers().length
        ? ["Invite or activate a driver", "People"]
        : null;
  const [preview, set] = state(null);
  return (
    <>
      {admin && (
        <section className="card">
          <h3>
            {preset
              ? "Assign a task to " + preset.name
              : "Assign a collection task"}
          </h3>
          <p>
            A task is one route with one or more stops. Choose stops, a driver
            and a truck. Preview the route, then click Assign route to send it
            to the driver's My tasks page.
          </p>
          {missing && (
            <div className="staffBox">
              <b>Before you can assign this task</b>
              {!eligible.length && (
                <p>
                  Verify a citizen report or update a collection point to at
                  least 50% full.
                </p>
              )}
              {!freeTrucks().length && (
                <p>
                  Add an available vehicle or wait for a truck to finish its
                  route.
                </p>
              )}
              {!freeDrivers().length && (
                <p>
                  Invite a driver and wait for activation, or wait for a driver
                  to finish a route.
                </p>
              )}
            </div>
          )}
          <p>
            Includes points at least 50% full or with verified reports. The
            planner visits the nearest stop in each priority group, starting
            with high priority.
          </p>
          {eligible.length > 0 && (
            <div className="selection">
              <div className="row between">
                <b>1 · Choose stops</b>
                <button
                  type="button"
                  className="link"
                  onClick={() => {
                    configure(null);
                    set(null);
                  }}
                >
                  Select all eligible
                </button>
              </div>
              {eligible.map((point) => (
                <label key={point.id}>
                  <input
                    type="checkbox"
                    checked={!custom || custom.includes(point.id)}
                    onChange={(e) => {
                      set(null);
                      const ids = custom || eligible.map((p) => p.id);
                      configure(
                        e.target.checked
                          ? [...ids, point.id]
                          : ids.filter((x) => x !== point.id),
                      );
                    }}
                  />
                  <span>
                    {point.name}
                    <p>
                      {point.fill}% full ·{" "}
                      {Math.ceil((point.capacity * point.fill) / 100)} L ·{" "}
                      {point.count} verified reports
                    </p>
                  </span>
                  <Badge>{level(point)}</Badge>
                </label>
              ))}
            </div>
          )}
          {!missing && (
            <LoadMeter
              truck={truck}
              points={eligible.filter((p) => !custom || custom.includes(p.id))}
            />
          )}
          {missing ? (
            <button className="soft mt-4" onClick={() => go(missing[1])}>
              {missing[0]}
              <ArrowRight />
            </button>
          ) : (
            <Form
              button="Preview route"
              reset={false}
              submit={async (b) =>
                set({
                  ...b,
                  points: custom || undefined,
                  scheduled: b.scheduled ? Date.parse(b.scheduled) : null,
                  ...(await post("preview", {
                    ...b,
                    points: custom || undefined,
                  })),
                })
              }
            >
              <b>2 · Choose an available driver and vehicle</b>
              <div
                className="cols"
                onChange={(e) => {
                  set(null);
                  if (e.target.name === "driver") {
                    const v = by(db.users, e.target.value).preferred;
                    if (v && freeTrucks().some((x) => x.id === v))
                      e.target.form.elements.vehicle.value = v;
                  }
                  selectTruck(e.target.form.elements.vehicle.value);
                }}
              >
                <F
                  type="datetime-local"
                  name="scheduled"
                  label="Start time (leave blank to start now)"
                  required={false}
                />
                <Select
                  name="driver"
                  value={preset?.id}
                  items={drivers().filter(
                    (d) => d.active && d.verified && !busy("driver", d.id),
                  )}
                />
                <Select
                  name="vehicle"
                  value={preferred}
                  items={freeTrucks().map((v) => ({
                    ...v,
                    name: v.number + " · " + v.capacity + " L",
                  }))}
                />
              </div>
            </Form>
          )}
          {!missing && preview && (
            <div className="mt-4">
              <h3>3 · Check the stop order</h3>
              <p>Check the stops below, then click Assign route.</p>
              {preview.omitted?.length > 0 && (
                <div className="problem">
                  Over capacity. Left for another trip ·{" "}
                  {preview.omitted.join(", ")}
                </div>
              )}
              <Run r={preview} />
              <button
                className="mt-4"
                onClick={async () => {
                  try {
                    await post("dispatch", preview);
                    set(null);
                    configure(null);
                    selectTruck("");
                    choose("Active");
                    notify("Task assigned. The driver can open My tasks now.");
                  } catch (e) {
                    notify(e.message);
                  }
                }}
              >
                Assign route
              </button>
            </div>
          )}
        </section>
      )}
      {only ? (
        !db.routes.some((r) => active(r) === (only === "Active")) && (
          <Empty
            icon={Route}
            title={
              only === "Active" ? "No assigned tasks yet" : "No past routes"
            }
          >
            {only === "Active"
              ? "The admin assigns a truck and stops in Routes. Once assigned, click Start route, navigate to each stop and confirm collection with before and after photos."
              : "Completed and cancelled routes will appear here."}
          </Empty>
        )
      ) : !db.routes.length ? (
        <Empty icon={Route} title="No routes assigned yet">
          {driver
            ? "Your stops will appear automatically once a route is assigned."
            : "Assigned routes and collection proof will appear here."}
        </Empty>
      ) : (
        <div className="row">
          {["", "Active", "History"].map((x) => (
            <button
              key={x}
              className={filter === x ? "" : "soft"}
              onClick={() => choose(x)}
            >
              {x || "All routes"} ·{" "}
              {
                db.routes.filter((r) => !x || active(r) === (x === "Active"))
                  .length
              }
            </button>
          ))}
        </div>
      )}
      {db.routes
        .filter((r) => !filter || active(r) === (filter === "Active"))
        .map((r) => (
          <Run key={r.id} r={r} />
        ))}
    </>
  );
}
function Analytics() {
  const [period, set] = state("month");
  if (!db.reports.length && !db.routes.length)
    return (
      <Empty
        title="No activity to analyse"
        icon={ChartColumn}
        action="View routes"
        target="Routes"
      >
        Charts and exports become available after the first report or assigned
        route.
      </Empty>
    );
  const now = new Date(),
    start = +new Date(
      now.getFullYear(),
      now.getMonth(),
      period === "day" ? now.getDate() : 1,
    );
  const stops = db.routes.flatMap((r) =>
    r.stops
      .filter((s) => s.time >= start)
      .map((s) => ({ ...s, driver: by(db.users, r.driver).name })),
  );
  const stats = db.bins.map((b) => ({
    area: b.name,
    litres: stops
      .filter((s) => s.id === b.id)
      .reduce((n, s) => n + s.litres, 0),
    overflows: db.reports.filter(
      (r) =>
        r.bin === b.id &&
        r.created >= start &&
        r.type === "Overflowing bin" &&
        r.status !== "Rejected",
    ).length,
  }));
  const closed = db.reports.filter((x) => x.resolved >= start);
  function csv() {
    const rows = [
      ["Area", "Estimated litres", "Overflow reports"],
      ...stats.map(Object.values),
      [],
      ["Driver", "Point", "Estimated litres", "Collection time"],
      ...stops.map((s) => [
        s.driver,
        s.name,
        s.litres,
        new Date(s.time).toISOString(),
      ]),
    ];
    const file = rows
      .map((row) =>
        row
          .map(
            (x) =>
              '"' +
              String(x)
                .replace(/^([\s]*[=+@-])/, "'$1")
                .replaceAll('"', '""') +
              '"',
          )
          .join(","),
      )
      .join("\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([file], { type: "text/csv" }));
    a.download = "WasteRoute-" + period + ".csv";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  return (
    <section className="card">
      <div className="row between">
        <select
          style={{ width: "auto" }}
          value={period}
          onChange={(e) => set(e.target.value)}
        >
          <option value="month">This month</option>
          <option value="day">Today</option>
        </select>
        <button onClick={csv}>Export CSV</button>
      </div>
      <h3 className="mt-5">Estimated waste collected (L)</h3>
      <p>
        {stops.length} pickups · {closed.length} reports resolved · Average
        resolution{" "}
        {closed.length
          ? (
              closed.reduce((n, r) => n + r.resolved - r.created, 0) /
              3600000 /
              closed.length
            ).toFixed(1) + " h"
          : "—"}
      </p>
      <Chart data={stats} field="litres" />
      <h3>Daily collection and report trends</h3>
      <ResponsiveContainer width="100%" height={220}>
        <BarChart
          data={Array.from(
            { length: period === "day" ? 1 : now.getDate() },
            (_, i) => {
              const day = period === "day" ? now.getDate() : i + 1;
              return {
                day,
                pickups: stops.filter((s) => new Date(s.time).getDate() === day)
                  .length,
                reports: db.reports.filter(
                  (r) =>
                    r.created >= start && new Date(r.created).getDate() === day,
                ).length,
              };
            },
          )}
        >
          <XAxis dataKey="day" />
          <YAxis width={32} allowDecimals={false} />
          <Tooltip />
          <Bar dataKey="pickups" fill="#168563" />
          <Bar dataKey="reports" fill="#d49533" />
        </BarChart>
      </ResponsiveContainer>
      <p>Green · pickups &nbsp; Gold · reports</p>
      <h3>Overflow reports by area</h3>
      <Chart data={stats} field="overflows" />
      <h3>Driver performance</h3>
      {drivers().map((d) => (
        <div key={d.id} className="stop">
          {d.name} ·{" "}
          {
            db.routes
              .filter((r) => r.driver === d.id)
              .flatMap((r) => r.stops)
              .filter((s) => s.time >= start).length
          }{" "}
          pickups
        </div>
      ))}
    </section>
  );
}
function Chart({ data, field }) {
  return (
    <ResponsiveContainer width="100%" height={220}>
      <BarChart data={data} margin={{ top: 20, right: 15 }}>
        <XAxis dataKey="area" fontSize={11} />
        <YAxis width={38} fontSize={12} />
        <Tooltip />
        <Bar dataKey={field} fill="#168563" radius={[5, 5, 0, 0]} />
      </BarChart>
    </ResponsiveContainer>
  );
}
function Profile() {
  return (
    <div className="cols">
      <section className="card">
        <h3>{me.email}</h3>
        <Form
          reset={false}
          submit={async (b) => {
            await post("profile", b);
            notify("Profile updated");
          }}
        >
          <Details u={me} ward={me.role === "CITIZEN"} />
        </Form>
      </section>
      <section className="card">
        <h3>Change password</h3>
        <Form
          submit={async (b) => {
            await post("auth/change", b);
            notify("Sign in with your new password");
          }}
        >
          <F name="old" label="Current password" type="password" />
          <Password />
        </Form>
      </section>
    </div>
  );
}
const instructions = {
  citizen: [
    [
      "Report waste",
      "Describe the issue and add a landmark, GPS pin or public bin. Add a photo if you can.",
      "Report waste",
    ],
    [
      "Track the pickup",
      "Open My reports to see the review, assignment and collection status.",
      "My reports",
    ],
    [
      "Confirm the result",
      "Open a resolved report to see the photo, rate the service or reopen the request.",
      "My reports",
      { status: "Resolved" },
    ],
  ],
  admin: [
    [
      "Review requests",
      "Open a report. Check its location and fill estimate, then verify it or explain why you declined it.",
      "Reports",
      { status: "Submitted" },
    ],
    [
      "Prepare a crew",
      "Register a vehicle in Vehicles. Invite a driver from Drivers & citizens. They must activate their account.",
      "People",
    ],
    [
      "Assign and monitor",
      "Select stops, choose an available driver and vehicle, preview the route, then assign it. Follow progress in Routes.",
      "Routes",
    ],
    [
      "Review results",
      "Check completed routes for proof, then open Analytics for totals and CSV downloads.",
      "Analytics",
    ],
  ],
  driver: [
    [
      "Start your route",
      "Check your assigned truck and pickup time, then tap Start route.",
      "My route",
    ],
    [
      "Visit each stop",
      "Use Navigate to open directions. Take a photo before and after collection, then confirm. If you cannot collect, record the reason.",
      "My route",
    ],
    [
      "Check your work",
      "After the last stop, the route moves to History. Skipped stops return to the administrator.",
      "History",
    ],
  ],
};
function Steps() {
  return (
    <section className="card steps">
      <h3>
        {admin
          ? "How to manage pickups"
          : driver
            ? "How to complete a route"
            : "How collection works"}
      </h3>
      {instructions[portal].map(([title, desc, to, arg], i) => (
        <button type="button" key={title} onClick={() => go(to, arg)}>
          <b>{i + 1}</b>
          <span>
            {title}
            <p>{desc}</p>
          </span>
          <ArrowRight />
        </button>
      ))}
    </section>
  );
}
function Help() {
  return (
    <div className="cols">
      <Steps />
      <section className="card">
        <h3>Common questions</h3>
        {admin ? (
          <>
            <details open>
              <summary>What if there are no bins?</summary>
              <p>
                Citizens can still report by address. Open a report, confirm the
                pickup pin and verify it. The default is a one-time stop. Add
                permanent public bins in Collection points.
              </p>
            </details>
            <details>
              <summary>Why is a route unavailable?</summary>
              <p>
                A stop must be at least 50% full or have a verified report. A
                stop, vehicle or driver already assigned to an active route
                cannot be assigned again. Check vehicle capacity in litres.
              </p>
            </details>
            <details>
              <summary>How do drivers get access?</summary>
              <p>
                Invite them in Drivers & citizens. Use a unique email for each
                account. A driver must set a password with their invitation
                before appearing in the available list.
              </p>
            </details>
          </>
        ) : driver ? (
          <>
            <details open>
              <summary>Why is my route empty?</summary>
              <p>
                An administrator must assign a route to your account. A
                preferred vehicle alone does not assign work. This screen
                updates automatically.
              </p>
            </details>
            <details>
              <summary>What if the road is blocked?</summary>
              <p>
                Open the current stop, choose Unable to collect, explain the
                issue and skip it. The administrator can schedule a new attempt.
              </p>
            </details>
          </>
        ) : (
          <>
            <details open>
              <summary>There is no bin on my street.</summary>
              <p>
                Use Report waste and enter a landmark. You can also mark the
                location on the map without sharing your current GPS position.
              </p>
            </details>
            <details>
              <summary>Why is my request still pending?</summary>
              <p>
                The municipality reviews each request before scheduling it. Your
                report ID and activity history are in My reports.
              </p>
            </details>
            <details>
              <summary>Can I report the same issue again?</summary>
              <p>
                If the service was marked complete but waste remains, open the
                resolved report and select Reopen report.
              </p>
            </details>
          </>
        )}
        <details>
          <summary>Where are codes and invitations sent?</summary>
          <p>
            {db.terminalMail
              ? "Local development mode is on. Check the terminal running npm start. No email is sent until SMTP is configured."
              : "Check the inbox and spam folder for the email registered in this portal. Codes expire after 10 minutes. Only the latest code works."}
          </p>
        </details>
        <details>
          <summary>How do I switch roles?</summary>
          <p>
            All portals opens the role selector. Use a separate email for each
            role. Sign out of each portal when you finish on a shared computer.
          </p>
        </details>
      </section>
    </div>
  );
}
function Hero({ heading, sub, label, target, arg }) {
  return (
    <section className="welcome guided">
      <small>
        {new Date().toLocaleDateString("en-IN", {
          weekday: "long",
          day: "numeric",
          month: "long",
        })}
      </small>
      <h3>{heading}</h3>
      <p>{sub}</p>
      <button onClick={() => go(target, arg)}>
        {label}
        <ArrowRight />
      </button>
    </section>
  );
}
function Jump({ items }) {
  return (
    <div className="jump">
      {items.map(([Icon, label, hint, target, arg]) => (
        <button className="card" key={label} onClick={() => go(target, arg)}>
          <i>
            <Icon />
          </i>
          <span>
            {label}
            <p>{hint}</p>
          </span>
          <ArrowRight />
        </button>
      ))}
    </div>
  );
}
function Recent({ items, title }) {
  return (
    <section className="card recent">
      <div className="row between">
        <h3>{title}</h3>
        <button className="link" onClick={() => go("Reports")}>
          View all <ArrowRight />
        </button>
      </div>
      {items.length ? (
        items.slice(0, 4).map((r) => (
          <button
            className="entry"
            key={r.id}
            onClick={() => go("Reports", { focus: r.id })}
          >
            <span>
              {r.type}
              <p>
                {place(r)} · {date(r.created)}
              </p>
            </span>
            <Badge>{r.progress}</Badge>
            <ArrowRight />
          </button>
        ))
      ) : (
        <p className="mt-3">
          {admin
            ? "New requests will appear here for review. You can prepare the vehicles and driver accounts now."
            : "Your first request will appear here with a tracking ID."}
        </p>
      )}
    </section>
  );
}
function CitizenHome() {
  const open = db.reports.filter(
    (r) => !["Rejected", "Resolved"].includes(r.status),
  );
  return (
    <>
      <Hero
        heading="Where do you need a pickup?"
        sub="Enter a street or landmark, or drop a pin on the map."
        label="Report waste"
        target="Report waste"
      />
      <Jump
        items={[
          [
            ClipboardList,
            "Track my reports",
            open.length
              ? open.length + " awaiting collection"
              : "Status, photos and feedback",
            "My reports",
          ],
          [
            MapPinned,
            "Find public bins",
            publicBins().length
              ? publicBins().length + " locations and pickup times"
              : "Check local availability",
            "Points",
          ],
          [
            Check,
            "Rate a pickup",
            "See completed requests",
            "My reports",
            { status: "Resolved" },
          ],
        ]}
      />
      <div className="workgrid">
        <div className="stack">
          <DraftLink />
          <section className="card">
            <h3>What did you notice?</h3>
            <p>Choose an issue to start a report.</p>
            <div className="quick">
              {issueList.map((issue, i) => {
                const Icon = [Trash2, MapPinned, History, Recycle, Truck, Plus][
                  i
                ];
                return (
                  <button
                    key={issue}
                    onClick={() => go("Report waste", { issue })}
                  >
                    <Icon />
                    {issue}
                  </button>
                );
              })}
            </div>
          </section>
          <Recent
            items={[...open, ...db.reports.filter((r) => !open.includes(r))]}
            title="My latest reports"
          />
        </div>
        <Steps />
      </div>
    </>
  );
}
const readyPoints = () =>
  visible(db.bins).filter((p) => (p.fill >= 50 || p.count > 0) && !p.next);
const freeDrivers = () =>
  drivers().filter((d) => d.verified && d.active && !busy("driver", d.id));
const freeTrucks = () =>
  visible(db.vehicles).filter((v) => !v.maintenance && !busy("vehicle", v.id));
function AdminHome() {
  const pending = db.reports.filter((r) => r.status === "Submitted"),
    runs = db.routes.filter(active),
    stops = readyPoints();
  const task = pending.length
    ? [
        "Review new reports",
        pending.length +
          " waiting for a decision. Check each location and confirm the waste level.",
        "Review reports",
        "Reports",
        { status: "Submitted" },
      ]
    : stops.length && freeTrucks().length && freeDrivers().length
      ? [
          "Plan the next pickup",
          stops.length +
            " stops are ready. Choose a driver and vehicle, then check the proposed route.",
          "Plan a route",
          "Routes",
        ]
      : runs.length
        ? [
            "Follow collections in progress",
            "See the status of each stop, review proof and check any delays.",
            "View routes",
            "Routes",
            { active: true },
          ]
        : !freeTrucks().length
          ? [
              "Prepare a collection vehicle",
              "Register a truck with its capacity in litres, or return a vehicle from maintenance.",
              "Manage vehicles",
              "Fleet",
            ]
          : !freeDrivers().length
            ? [
                "Invite a driver",
                "Send an activation link. Your driver can sign in after setting a password.",
                "Manage drivers",
                "People",
              ]
            : [
                "Add public bins or review requests",
                "A bin is ready for collection at 50% full or after a report is verified.",
                "Manage collection points",
                "Points",
              ];
  return (
    <>
      <Hero
        heading={task[0]}
        sub={task[1]}
        label={task[2]}
        target={task[3]}
        arg={task[4]}
      />
      <section className="card">
        <h3>Assign work to a driver</h3>
        <p>
          Invite the driver once. For each route, choose a truck and stops, then
          send the task to the driver.
        </p>
        <div className="row mt-3">
          {[
            [
              "Drivers & citizens",
              "People",
              freeDrivers().length + " available",
            ],
            ["Vehicles", "Fleet", freeTrucks().length + " available"],
            [
              "Pickup stops",
              stops.length ? "Routes" : "Reports",
              stops.length + " ready",
            ],
            ["Assign task", "Routes", ""],
          ].map(([label, target, count]) => (
            <button
              key={label}
              className={count ? "soft" : ""}
              onClick={() => go(target)}
            >
              {label} {count && " · " + count}
              <ArrowRight />
            </button>
          ))}
        </div>
      </section>
      <Jump
        items={[
          [
            ClipboardList,
            "Review reports",
            pending.length + " awaiting verification",
            "Reports",
          ],
          [
            Route,
            "Plan pickups",
            stops.length + " ready · " + runs.length + " active routes",
            "Routes",
          ],
          [
            Truck,
            "Available crew",
            freeDrivers().length +
              " drivers · " +
              freeTrucks().length +
              " vehicles",
            "People",
          ],
        ]}
      />
      <div className="workgrid">
        <div className="stack">
          <Recent
            items={[
              ...pending,
              ...db.reports.filter((r) => r.status !== "Submitted"),
            ]}
            title="Citizen requests"
          />
          <section className="card">
            <div className="row between">
              <h3>Ready for collection</h3>
              <button className="link" onClick={() => go("Points")}>
                All locations <ArrowRight />
              </button>
            </div>
            {stops.length ? (
              stops.slice(0, 5).map((p) => (
                <button
                  className="entry"
                  key={p.id}
                  onClick={() => go("Routes", { bin: p.id })}
                >
                  <span>
                    {p.name}
                    <p>
                      {p.fill}% full · {p.count} verified reports
                    </p>
                  </span>
                  <Badge>{level(p)}</Badge>
                  <ArrowRight />
                </button>
              ))
            ) : (
              <p>
                Verified requests and bins at least half full appear here until
                assigned.
              </p>
            )}
          </section>
          {runs.map((r) => (
            <button
              className="card entry"
              key={r.id}
              onClick={() => go("Routes", { active: true })}
            >
              <span>
                {by(db.vehicles, r.vehicle).number} ·{" "}
                {by(db.users, r.driver).name}
                <p>
                  {r.stops.filter((s) => s.status !== "Pending").length} of{" "}
                  {r.stops.length} stops processed
                </p>
              </span>
              <Badge>{r.status}</Badge>
            </button>
          ))}
        </div>
        <section className="card steps">
          <h3>Manage the service</h3>
          {[
            [
              MapPinned,
              "Collection points",
              publicBins().length + " public bins · add or update a location",
              "Points",
            ],
            [
              Truck,
              "Vehicles",
              visible(db.vehicles).length +
                " vehicles · capacity and maintenance",
              "Fleet",
            ],
            [
              Users,
              "Drivers & citizens",
              drivers().length +
                " drivers · " +
                db.users.filter((u) => u.role === "CITIZEN").length +
                " citizens · invite or manage access",
              "People",
            ],
            [
              ChartColumn,
              "Analytics",
              "View daily totals and download a CSV",
              "Analytics",
            ],
          ].map(([Icon, title, desc, target]) => (
            <button key={target} onClick={() => go(target)}>
              <i>
                <Icon />
              </i>
              <span>
                {title}
                <p>{desc}</p>
              </span>
              <ArrowRight />
            </button>
          ))}
        </section>
      </div>
      {!!visible(db.bins).length && (
        <section className="card">
          <h3>Fill levels by area (%)</h3>
          <Chart
            data={visible(db.bins).map((b) => ({ area: b.name, fill: b.fill }))}
            field="fill"
          />
        </section>
      )}
    </>
  );
}
function DriverHome() {
  const run = db.routes.find(active),
    last = db.routes.find((r) => !active(r)),
    next = run?.stops.find((s) => s.status === "Pending");
  return (
    <>
      <Hero
        heading={
          run
            ? run.status === "Assigned"
              ? "Your route is ready"
              : "Next stop · " + next?.name
            : "Waiting for an assignment"
        }
        sub={
          run
            ? by(db.vehicles, run.vehicle).number +
              " · " +
              date(run.scheduled) +
              " · " +
              run.stops.filter((s) => s.status === "Pending").length +
              " stops remaining"
            : "Your admin chooses your truck and pickup locations. Your task will appear here automatically. You don’t need to select a route."
        }
        label={run ? "Open my tasks" : "How to collect waste"}
        target={run ? "My route" : "Help"}
      />
      <div className="workgrid">
        <div className="stack">
          {run ? (
            <Run r={run} />
          ) : (
            <section className="card">
              <h3>{last ? "Last route" : "How do I get a task?"}</h3>
              {last ? (
                <>
                  <p>
                    {by(db.vehicles, last.vehicle).number} · {last.status} ·{" "}
                    {last.stops.filter((s) => s.status === "Collected").length}{" "}
                    collected ·{" "}
                    {last.stops.filter((s) => s.status === "Blocked").length}{" "}
                    skipped
                  </p>
                  <button className="soft mt-3" onClick={() => go("History")}>
                    See collection photos
                  </button>
                </>
              ) : (
                <>
                  <p>
                    Check your phone number and address. Ask the municipal
                    administrator to choose your name in Routes and assign a
                    vehicle.
                  </p>
                  <button className="soft mt-3" onClick={() => go("Profile")}>
                    Check my profile
                  </button>
                </>
              )}
            </section>
          )}
        </div>
        <Steps />
      </div>
    </>
  );
}
function Home() {
  return admin ? <AdminHome /> : driver ? <DriverHome /> : <CitizenHome />;
}
const labels = {
  "My route": "My tasks",
  Overview: "Home",
  Points: "Collection points",
  Reports: "Review reports",
  Fleet: "Vehicles",
  People: "Drivers & citizens",
  Help: "How to use",
  Routes: "Routes",
  History: "Route history",
};
const pages = {
  Help: [Help, CircleHelp],
  "My route": [() => <Routes only="Active" />, Route],
  History: [() => <Routes only="History" />, History],
  "Report waste": [NewReport, Plus],
  "My reports": [Reports, ClipboardList],
  Overview: [Home, LayoutDashboard],
  Reports: [Reports, ClipboardList],
  Points: [Points, MapPinned],
  Routes: [Routes, Route],
  Fleet: [Fleet, Truck],
  People: [People, Users],
  Analytics: [Analytics, ChartColumn],
  Profile: [Profile, UserRound],
};
function Tools({ allowed }) {
  const ref = useRef(),
    [mode, open] = state(""),
    [term, search] = state("");
  const items = allowed.map((p) => [labels[p] || p, "Open page", p, {}, 0]);
  const updates = [];
  for (const r of db.reports) {
    const event = r.events?.at(-1);
    updates.push([
      ticket(r) + " · " + r.type,
      place(r) + " · " + (event?.text || r.progress),
      "Reports",
      { focus: r.id },
      event?.at || r.created,
    ]);
  }
  for (const r of db.routes) {
    updates.push([
      by(db.vehicles, r.vehicle).number + " · " + r.status,
      r.stops.map((s) => s.name).join(" → "),
      admin ? "Routes" : active(r) ? "My route" : "History",
      { active: active(r), route: r.id },
      r.finished || r.created,
    ]);
  }
  updates.sort((a, b) => b[4] - a[4]);
  const results =
    mode === "Updates"
      ? updates
      : [...items, ...updates].filter(([name, detail]) =>
          (name + " " + detail)
            .toLowerCase()
            .includes(term.trim().toLowerCase()),
        );
  function launch(t) {
    open(t);
    search("");
    ref.current.showModal();
    ref.current.scrollTop = 0;
  }
  useEffect(() => {
    if (mode === "Search") ref.current.querySelector("input")?.focus();
  }, [mode]);
  return (
    <div className="tools row">
      <button
        aria-label="Search"
        title="Search"
        onClick={() => launch("Search")}
      >
        <Search />
        <span>Search</span>
      </button>
      <button
        aria-label="Updates"
        title="Latest updates"
        onClick={() => launch("Updates")}
      >
        <Bell />
      </button>
      <button
        title={me.name}
        aria-label="My profile"
        className="initials"
        onClick={() => go("Profile")}
      >
        {me.name
          .split(/\s+/)
          .slice(0, 2)
          .map((x) => x[0])
          .join("")
          .toUpperCase()}
      </button>
      <dialog
        ref={ref}
        aria-label={mode}
        onClose={() => open("")}
        onClick={(e) => {
          if (e.target === ref.current) ref.current.close();
        }}
      >
        <div className="panel">
          <div className="row between">
            <h3>{mode}</h3>
            <button aria-label="Close" onClick={() => ref.current.close()}>
              <X />
            </button>
          </div>
          {mode === "Search" ? (
            <input
              placeholder="Search pages, reports or routes"
              aria-label="Search here"
              value={term}
              onChange={(e) => search(e.target.value)}
            />
          ) : (
            <p>Latest activity for each report and route</p>
          )}
          {!results.length && (
            <p>
              {mode === "Search"
                ? "No results. Try a shorter search."
                : "Your first update will appear here."}
            </p>
          )}
          {results.map(([name, detail, p, args, time], i) => (
            <button
              className="entry"
              key={i}
              onClick={() => {
                ref.current.close();
                go(p, args);
              }}
            >
              <span>
                {name}
                <p>{detail}</p>
                {time > 0 && <small>{date(time)}</small>}
              </span>
              <ArrowRight />
            </button>
          ))}
        </div>
      </dialog>
    </div>
  );
}
function readDraft() {
  try {
    return JSON.parse(sessionStorage.getItem("pickup-" + me.id));
  } catch {
    return null;
  }
}
function DraftLink() {
  const [draft, set] = state(readDraft);
  return draft ? (
    <div className="draft row between">
      <div>
        <b>Unsent report</b>
        <p>
          {draft.issue || "Waste pickup"} ·{" "}
          {draft.address || "Location not entered"}
        </p>
      </div>
      <div className="row">
        <button
          className="link"
          onClick={() => {
            sessionStorage.removeItem("pickup-" + me.id);
            set(null);
          }}
        >
          Discard
        </button>
        <button onClick={() => go("Report waste", { resume: true })}>
          Continue draft
        </button>
      </div>
    </div>
  ) : null;
}
function LoadMeter({ points, truck }) {
  const litres = points.reduce(
    (n, p) => n + Math.ceil((p.capacity * p.fill) / 100),
    0,
  );
  const limit = by(db.vehicles, truck).capacity;
  return (
    <div className={"loadbox " + (limit && litres > limit ? "full" : "")}>
      <div className="row between">
        <b>
          {points.length} {points.length === 1 ? "stop" : "stops"} selected
        </b>
        <b>
          {litres} L {limit ? " / " + limit + " L" : "estimated"}
        </b>
      </div>
      {limit && (
        <>
          <progress max={limit} value={litres} />
          <p>
            {litres > limit
              ? "Over by " +
                (litres - limit) +
                " L. Check which stops fit in the preview."
              : limit - litres + " L of space left"}
          </p>
        </>
      )}
    </div>
  );
}

function App() {
  const [connectionError, showError] = state("");
  const [data, set] = state(null),
    [page, to] = state("Overview"),
    [params, parameters] = state({}),
    [toast, msg] = state(""),
    timer = useRef(),
    seq = useRef(0);
  notify = (t) => {
    msg(t);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => msg(""), 3000);
  };
  context = params;
  go = (p, args = {}) => {
    parameters(args);
    to(p === "Reports" && !admin ? "My reports" : p);
    window.scrollTo(0, 0);
  };
  reload = async () => {
    const n = ++seq.current;
    const r = await fetch(endpoint("/api/state"), {
      headers: { "X-Portal": portal },
    });
    if (!r.ok)
      throw Error(
        (await r.json().catch(() => ({}))).error || "Cannot load data",
      );
    const next = await r.json();
    if (n === seq.current) {
      if (next.me?.id !== data?.me?.id) {
        parameters({});
        to("Overview");
        msg("");
      } else if (next.me) {
        if (next.me.role === "CITIZEN") {
          const changed = next.reports.find((r) =>
            data.reports.some(
              (x) => x.id === r.id && x.progress !== r.progress,
            ),
          );
          if (changed) notify(ticket(changed) + " • " + changed.progress);
        }
        if (
          next.me.role === "DRIVER" &&
          next.routes[0]?.id !== data.routes[0]?.id
        )
          notify("New route assigned");
        if (
          next.me.role === "ADMIN" &&
          next.reports.length > data.reports.length
        )
          notify("New citizen report");
      }
      set(next);
    }
  };
  useEffect(() => {
    const refresh = () =>
      reload().catch((e) => (me ? notify(e.message) : showError(e.message)));
    refresh();
    if (__HOSTED__) {
      const sync = () => {
        if (!document.hidden && me) refresh();
      };
      const poll = setInterval(sync, 12000);
      document.addEventListener("visibilitychange", sync);
      window.addEventListener("focus", sync);
      return () => {
        clearInterval(poll);
        document.removeEventListener("visibilitychange", sync);
        window.removeEventListener("focus", sync);
      };
    }
    socket.on("refresh", refresh);
    socket.on("connect", refresh);
    socket.connect();
    const interval = setInterval(refresh, 60000);
    return () => {
      socket.off("refresh", refresh);
      socket.off("connect", refresh);
      clearInterval(interval);
    };
  }, []);
  db = data;
  me = db?.me;
  admin = me?.role === "ADMIN";
  driver = me?.role === "DRIVER";
  const allowed = admin
    ? [
        "Overview",
        "Reports",
        "Points",
        "Routes",
        "Fleet",
        "People",
        "Analytics",
        "Profile",
      ]
    : driver
      ? ["Overview", "My route", "History", "Profile"]
      : ["Overview", "Report waste", "My reports", "Points", "Profile"];
  allowed.push("Help");
  const [Screen] = pages[allowed.includes(page) ? page : "Overview"];
  return (
    <>
      {toast && (
        <div role="status" className="toast" onClick={() => msg("")}>
          {toast}
        </div>
      )}
      {!data ? (
        connectionError ? (
          <section className="card m-6">
            <h3>Could not connect to WasteRoute</h3>
            <p role="alert">{connectionError}</p>
            <button onClick={() => location.reload()}>Try again</button>
          </section>
        ) : (
          <p className="p-8">Connecting to WasteRoute…</p>
        )
      ) : !me ||
        (portal === "driver" && location.hash.startsWith("#activate=")) ? (
        <Auth />
      ) : (
        <div className="layout">
          <aside>
            <Brand />
            <small>{selected.title} menu</small>
            <nav>
              {allowed.map((p) => {
                const Icon = pages[p][1];
                return (
                  <button
                    className={page === p ? "selected" : ""}
                    key={p}
                    onClick={() => go(p)}
                  >
                    <Icon />
                    {labels[p] || p}
                  </button>
                );
              })}
            </nav>
            <a
              href="/"
              className="switcher row"
              title="Go to role selection. Your session stays signed in."
            >
              <ArrowLeft /> All portals
            </a>
            <Action path="auth/logout" style="exit">
              <LogOut /> Sign out
            </Action>
          </aside>
          <main className="content">
            <header className="row between">
              <div>
                <small>Sangli · {selected.title} portal</small>
                <h2>
                  {page === "Overview"
                    ? "Hello, " + me.name.split(" ")[0]
                    : labels[page] || page}
                </h2>
              </div>
              <Tools allowed={allowed} />
            </header>
            <div className="stack">
              <Screen key={me.id + page + JSON.stringify(params)} />
            </div>
          </main>
        </div>
      )}
    </>
  );
}
createRoot(document.getElementById("root")).render(
  selected ? <App /> : <Landing />,
);
