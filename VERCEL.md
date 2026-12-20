# WasteRoute on Vercel

Use this folder as one Vercel project. Vercel builds React with Vite and serves Express through api/gateway.js. MongoDB Atlas holds application records and a separate collection of private photos. No Render service, disk or second frontend project is needed.

## 1. Prepare a new deployment copy

Use a fresh extraction of this ZIP. Keep your old laptop folder and its data as a backup. Never publish .env, passwords, local-data, private-data, monitoring logs or user photos. The hosted database starts empty. Accounts and photo files from older versions are not automatically transferred.

Open the folder containing package.json, api and vercel.json in VS Code. In Terminal → New Terminal run:

```powershell
npm ci
npm test
npm run build
```

Use Node 22 or 24. These are local checks. Vercel runs its own build. For local use, npm start and npm run mobile are still available. Keep VERCEL unset on your laptop.

## 2. Set up Atlas

1. Sign in at https://cloud.mongodb.com/ and create a project for your demonstration. Choose a Free cluster if available.
2. Under Database Access, create a database user with a strong generated password. Grant readWrite on the wasteroute database only. This is separate from your website administrator.
3. Choose Connect → Drivers → Node.js. Copy the URI, substitute the database user's password and put wasteroute after the host slash, before the question mark. Preserve the options from Atlas. URL-encode special characters in the username and password.
4. Under Network Access → IP Access List allow your hosting service's outbound addresses. The default Vercel runtime uses changing addresses. Vercel Static IPs require a supported paid plan. If you use them, add each assigned outbound address. Your laptop's IP alone will not enable cloud connections.
5. A temporary 0.0.0.0/0 entry allows connection attempts from every IPv4 address. If you accept this risk for a personal test, use a separate demo project, synthetic data and a strong database-specific password. Set an expiry and remove the entry after testing. The app will need another permitted network path when the entry expires. Do not use this setting with sensitive data.

Example URI with placeholders only:

```text
mongodb+srv://USER:PASSWORD@YOUR-CLUSTER.mongodb.net/wasteroute?retryWrites=true&w=majority
```

## 3. Push to GitHub

Create an empty private repository at https://github.com/new named WasteRoute-Vercel. Leave README, licence and gitignore options unchecked. In the extracted project folder run:

```powershell
git init
git add .
git status --short
```

Check the file list for secrets. A blank .env.example is expected. The root should contain api/gateway.js, server.js, storage.js, network.js, src.jsx, public, package.json, package-lock.json, vite.config.js and vercel.json. Once checked, replace YOUR_USERNAME below and run:

```powershell
git commit -m "Deploy WasteRoute on Vercel"
git branch -M main
git remote add origin https://github.com/YOUR_USERNAME/WasteRoute-Vercel.git
git push -u origin main
```

## 4. Import the repository

Visit https://vercel.com/new and sign in using GitHub. Import WasteRoute-Vercel. Choose your personal account for a non-commercial portfolio demo. Review plan limits and charges before accepting paid features.

| Setting | Value |
|---|---|
| Framework preset | Vite |
| Root directory | Folder containing package.json, normally ./ |
| Build command | npm run build |
| Output directory | dist |
| Install command | npm ci --include=dev |
| Production branch | main |

Keep Vercel system environment variables enabled. This project reads VERCEL and VERCEL_PROJECT_PRODUCTION_URL. Do not copy your laptop's APP_URL or set PORT, DATA_DIR, RENDER or LAN_IP. Do not use npm start as the build command.

## 5. Enter production environment variables

In the Vercel project form expand Environment Variables. Enter each name and value separately. Use Production scope and mark passwords and connection secrets sensitive. Never add VITE_ to any of these keys. Do not paste surrounding quotes.

| Name | Value |
|---|---|
| MONGO_URI | Complete Atlas URI from step 2 |
| JWT_SECRET | Random string generated below |
| ADMIN_EMAIL | Email of the person allowed to create the first administrator |
| SMTP_HOST | smtp.gmail.com |
| SMTP_PORT | 587 |
| SMTP_USER | Gmail sender address |
| SMTP_FROM | Same sender address |
| SMTP_PASS | Your working Google App Password without spaces |

Generate JWT_SECRET in the VS Code terminal. Copy the result directly into the private setting. Keep it stable across deployments.

```powershell
node -e "console.log(require('node:crypto').randomBytes(48).toString('hex'))"
```

You can use the sender address as ADMIN_EMAIL. Citizen and driver accounts need separate addresses. Gmail delivery depends on Google's sender policies. Mail is awaited before success. Check Vercel runtime logs if Gmail refuses the connection.

## 6. Deploy and verify

1. Click Deploy. Wait for Ready and open the main Production domain shown in the dashboard. Use the stable address, not a temporary preview link. The app deliberately limits API calls to that production host.
2. Append /healthz to your production URL. Expect {"ok":true}. This confirms the database connection on initial startup. It does not send an email.
3. Open /admin and click Create admin account. Enter ADMIN_EMAIL, complete email verification and choose a unique WasteRoute password. First-admin registration then closes.
4. Open /citizen on your phone using mobile data, create a citizen account and report a test pickup. Avoid uploading identifiable or private images.
5. In Admin, register a truck. In Drivers & citizens, invite a different email address. Open the new invitation from the live site and set the driver's password.
6. Verify the report, assign a truck and driver and preview the route. Open /driver → My tasks, start the route and submit before and after photos.
7. Check the citizen's report for the completion photo. Visible signed-in pages refresh about every 12 seconds and on returning to the tab. Use Refresh for an immediate check.
8. Verify the records and photos still load after redeploying. No laptop needs to remain on.

## Troubleshooting

| Symptom | What to check |
|---|---|
| Only the homepage opens | Check Vite preset, root directory, api/gateway.js, vercel.json and system variables. Redeploy after changes. |
| Open the production URL | Open the stable production domain. For a custom domain set APP_URL to the exact HTTPS origin and redeploy. |
| Database unavailable | Check Atlas IP rules, user permissions, URI password encoding and whether the cluster is active. |
| Server setup incomplete | Check all eight settings in Production, the generated secret and Vercel system variables. |
| OTP missing | Check the correct role and email, Spam and runtime logs. Do not share codes, passwords or connection strings. |
| Old accounts missing | The online installation starts with the new Atlas database. Your local records remain in the original project. |

After changing settings, go to Deployments and redeploy the production branch. Preview deployments should use separate test data if enabled.

## Scope

This is an educational demo for small datasets. MongoDB stores city records in a single document with a revision check. Concurrent edits may require a retry. Photos are separate, capped below 1 MB each and count against your Atlas storage allowance. The app accepts JSON bodies up to 3 MB. For a municipal rollout, add pagination, a shared rate limiter, malware and image checks, backups, data retention controls and a privacy review. Hosted usage is subject to Vercel, Atlas, email and map-provider limits.

## Official references

- https://vercel.com/docs/frameworks/frontend/vite
- https://vercel.com/docs/environment-variables/system-environment-variables
- https://vercel.com/docs/networking/static-ips
- https://www.mongodb.com/docs/atlas/security/ip-access-list/
- https://vercel.com/kb/guide/sending-emails-from-an-application-on-vercel
