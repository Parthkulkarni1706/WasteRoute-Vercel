# WasteRoute | First pickup
For public hosting follow [VERCEL.md](VERCEL.md). The localhost steps below are for local testing only.


## Keep your accounts

1. Stop WasteRoute in VS Code with Ctrl+C. Keep your old folder as a backup.
2. Extract the ZIP into a new folder. Open the folder containing package.json.
3. Copy your old local-data folder and .env file, if present, next to package.json. If you use MongoDB, keep the same database, .env and private-data folder instead.
4. In the new folder run `npm ci`, then `npm start`. Keep the server running. No account creation command is needed.
5. Open [WasteRoute](http://localhost:4000). You can keep three tabs open in one browser. Each role needs a different email address. Each dashboard has a **How to use** guide.

## First admin
Open [Admin login](http://localhost:4000/admin). Click **Create admin account**, then **Email me a code**. Use the Gmail sender address from SMTP_USER, or the address in ADMIN_EMAIL if configured. You need working SMTP. Enter the six digits, full name and a new password. Sign in. If an admin already exists, use its original address and Forgot password instead. Do not delete your data.

## Try one complete pickup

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
