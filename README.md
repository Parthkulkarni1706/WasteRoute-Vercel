# WasteRoute | Municipal waste collection
For public hosting follow [VERCEL.md](VERCEL.md). The localhost steps below are for local testing only.


WasteRoute has separate Citizen, Driver and Admin portals. First-admin registration is on the Admin page. See START-HERE.md for one complete assignment.

## Start on Windows

1. Stop the old server using Ctrl+C. Extract this ZIP into a new folder. Open the folder containing package.json in VS Code. Use Terminal → New Terminal. Node.js 22 or 24 with npm is recommended.
2. Choose a fresh installation or keep your existing records as described below. Run the following for a fresh installation.

```sh
npm ci

npm start
```

Keep the server running. For first-admin setup you need a working SMTP sender. Keep your existing .env or follow the mail settings below.

3. Open [Admin login](http://localhost:4000/admin) and choose Create admin account. Enter the ADMIN_EMAIL address or, if left blank, the Gmail address in SMTP_USER. Enter the emailed code, full name and a new WasteRoute password of at least ten characters. Sign in. Existing installations skip registration.
4. Open [Citizen](http://localhost:4000/citizen), [Driver](http://localhost:4000/driver) and [Admin](http://localhost:4000/admin) in separate tabs. Each portal stores a separate session. All portals returns to the homepage while preserving your session. Use Sign out in each portal on a shared computer. Signing in again as the same account ends its previous session.

## Keep your existing account

With both servers stopped, copy the entire local-data folder and .env if present from WasteRoute-Interactive into the extracted project next to package.json before first launch. This preserves accounts, reports, photos and the local signing key. Keep the original as a backup. Do not copy the old demo-data folder. Run npm ci and npm start. Sign in through the appropriate portal again after upgrading.

For an existing MongoDB installation keep your own .env and private-data directory. Use the same database and signing key. Never commit those files. Do not run two server processes against the same data.

## Accounts and messages

- Citizen registration is available only from Citizen login. Verify with the six-digit code. The Finish email verification link allows returning later.
- Drivers are invited through Admin → Drivers & citizens. Open the one-time activation URL, set the password and sign in at Driver login. Resend pending invitations in Drivers & citizens. If upgrading, resend old links so they open the new driver URL.
- Only the first admin can register. Use an address separate from citizen and driver accounts. After creation, use Forgot password for that existing account. Changing ADMIN_EMAIL does not change an existing account. Codes expire after ten minutes.
- First-admin registration always requires SMTP. Local mode without SMTP only prints citizen codes, driver invitations and recovery codes for development.

## First pickup

1. [Citizen](http://localhost:4000/citizen) — Sign in or create an account. Choose **Illegal dumping** on Home. Enter a street or landmark, select the amount, add a short description and optionally a photo. Click **Send report**. Keep **My reports** open. No public bin is needed.
2. [Admin](http://localhost:4000/admin) — Sign in. Under **Vehicles**, register a truck with enough capacity, for example 2,000 litres. Under **Drivers & citizens**, invite the driver. Skip setup if you already have an available truck and an activated driver.
3. [Driver](http://localhost:4000/driver) — Open the invitation link on the computer running WasteRoute or click **Activate driver account** there and paste the invitation link from email. Set a password and sign in with the invited address. The admin now sees **Assign task** beside the driver.
4. **Admin** — Open **Review reports → Review report**. Confirm the location on the map or enter coordinates. For a practice run in Sangli you can use latitude 16.85 and longitude 74.55. Keep the public collection point box unchecked for a one-time pickup. Select **Verify for pickup → Assign this pickup**. Choose the driver and vehicle, then **Preview route → Assign route**. Alternatively, after verification open **Drivers & citizens → Assign task** beside the driver. Check the stops and vehicle before assigning. Inviting a driver alone does not send a task.
5. **Driver** — Open **My tasks → Start route**. Use **Navigate** for directions. Upload a before and an after photo and click **Confirm collection**. If the site is inaccessible, use **Unable to collect?** and give a reason. The admin can reschedule the pickup.
6. **Citizen** — Open **My reports** to see progress and the completion photo. Rate the collection or reopen the report if waste remains. The admin can review completed trips and export results under **Analytics**.

## Where is my code?

- First-admin registration always requires SMTP. Local mode without SMTP only prints citizen codes, driver invitations and recovery codes for development.
- For email delivery, keep your working .env or configure SMTP as described in README.md and restart. Leave MONGO_URI blank if you want to keep using local-data. Never share .env or upload it to GitHub.
- Password recovery requires the verified email for that specific portal. A citizen email entered under Admin will receive no code. Use the invitation link for a new driver.

## MongoDB and SMTP setup

For email with local storage, create .env next to package.json. Copy only the SMTP lines from .env.example, supply your sender credentials, leave MONGO_URI blank and restart npm start. For MongoDB follow the remaining steps.

Stop the local server. Start a local MongoDB instance or supply a MongoDB Atlas URI. Use a new database. In PowerShell run the following from the project root.

```powershell
Copy-Item .env.example .env
node -e "console.log(require('node:crypto').randomBytes(48).toString('hex'))"
```

Copy the generated value to JWT_SECRET in .env. Set MONGO_URI. Set ADMIN_EMAIL if the admin mailbox differs from SMTP_USER. Configure SMTP_HOST, SMTP_USER, SMTP_PASS and SMTP_FROM for a verified sender. Use port 587 with STARTTLS or port 465 with TLS. Use quoted values for secrets containing #. Keep .env private. APP_URL must match the browser's origin exactly without a trailing slash. If PORT changes, update APP_URL too.

```sh

npm start
```

For a new database open Admin login and create the first admin by email. Local records never migrate automatically.

Example point for testing: Market Yard, latitude 16.860, longitude 74.585, capacity 500 L, 98% full, location score 90. Use a 2000 L vehicle. Coordinates, names and capacities are illustrative. Edit depot and processing centre coordinates in domain.js if using a different town.

## How the planner works

- Priority = 0.5 × percent full + 0.3 × min(10 × verified open reports, 100) + 0.2 × location priority. At 90% full with eight reports and a location score of 80, priority is 85.
- High starts at 80 and medium at 50. Points qualify at 50% fill or with at least one verified report. Retired and reserved points are excluded.
- The planner chooses the nearest fitting point in the highest remaining tier, using Haversine distance from the previous position. Dispatch validates the preview, vehicle availability and driver availability again. Stops exceeding remaining volume are left for a later trip. Volume is estimated in litres for both bins and trucks.
- The displayed distance includes the processing centre and is a straight-line estimate. The heuristic does not guarantee a shortest route. Leaflet loads OpenStreetMap tiles. The public OSRM service receives route coordinates to draw road geometry when available. Dashed lines and marker positions work without a road response. The Navigate link opens Google Maps. These online services require internet and may limit requests.
- Fill levels are manual estimates. Pickup resets the point and resolves currently verified reports linked to it. A completed run can include skipped stops, so use the individual collection logs for pickup totals.

## Code tour and HTTP API

| File | Purpose |
|---|---|
| src.jsx, style.css | React screens, Tailwind styling, role navigation, Leaflet maps, Recharts and image resizing |
| server.js | Authentication, role and ownership checks, state transitions, SMTP, HTTP endpoints, Socket.IO |
| resources.js | Method and URL mapping shared by client, server and tests |
| domain.js | Priority score, routing and validation |
| storage.js | Mongoose schema, local storage adapter and persistence |
| test.js | Isolated tests using a temporary database file and HTTP requests |

POST /api/auth/login/citizen, /api/auth/login/driver and /api/auth/login/admin check the stored role. Pass X-Portal with the lower-case role and the matching cookie on subsequent requests. Photo URLs use the portal query parameter. GET /api/state returns the current role's view. GET /api/points, /api/reports, /api/vehicles, /api/routes and /api/users return filtered resources. GET /api/photos/:file requires permission to view the associated record. Use POST /api/auth/ with register, verify, resend, logout, forgot, reset, activate or change appended to the path. For other write paths see resources.js. Requests use JSON and include the matching Origin, X-WasteRoute header set to 1 and the HTTP-only session cookie for protected operations.

Tokens expire after eight hours or seven days when Remember me is selected. Passwords use bcrypt. OTPs expire after ten minutes with five attempts, and driver links after 24 hours. Authentication requests are rate-limited per IP. Socket.IO sends refresh events and each browser fetches only its authorized data. The app refreshes every minute as a fallback.

## Verify locally

```sh
npm test

```

The included test suite covers the formula, capacity and route order, registration, activation, password recovery, permissions, report review, assignment conflicts, collection, feedback, reopening, deactivation and logout. It uses a separate temporary directory and does not touch your records.

## Scope and deployment

The Vercel build uses a single Express gateway with MongoDB storage, revision checks to detect conflicting writes, and automatic refresh every 12 seconds on visible, signed-in tabs. It uses the production domain. Local development retains Socket.IO and local storage support. See VERCEL.md for storage limits and deployment settings.

## Photography

The role photos are bundled locally and are illustrative. They do not represent actual service records or photographs of Sangli. The following photos are from Unsplash under the [Unsplash License](https://unsplash.com/license).

- Citizen portal — [Leandro Younis, suburban waste bins](https://unsplash.com/photos/QSrfH8wnhgE)
- Driver portal — [Jay Openiano, waste collection truck](https://unsplash.com/photos/_rdfiGFF_R8)
- Admin portal — [Zoshua Colah, Undri in Pune](https://unsplash.com/photos/FI922t2kyRI)

## Interactive edition

- Use Search to jump to pages, reports or trips. The bell shows the latest update for each report and route visible in your portal.
- Save draft stores one citizen report in session storage for this tab. Photos must be attached again. Continue or discard it from Home. Signing out clears the draft.
- Under Collection points, select a public bin on the map to report waste at that location. Filter reports by stage, date and text.
- The route planner compares selected volume to vehicle capacity. Review any stops that cannot fit before assigning the route. The extra road distance and driving time depend on OSRM. The driving time excludes loading and traffic delays.
- The original city illustration is included in public/city.svg. Interaction references included [FixMyStreet](https://www.fixmystreet.com/) and [Route4Me](https://support.route4me.com/start-and-complete-routes/).
