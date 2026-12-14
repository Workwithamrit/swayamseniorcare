# Swayam Senior Care – Operations tool

A small back-office web app for running a home senior-care service: lead sources and referral partners, leads with a contact log, customers, orders with service lines, vendors, staff and duty assignments, delivered days, invoices (with PDF), customer and vendor payments, a margin ledger and feedback.

- `index.html` – the whole app (plain HTML + JavaScript, no build step).
- `manifest.webmanifest`, `sw.js`, `icons/` – make it installable as a phone / desktop app (PWA).
- `vercel.json` – security headers for hosting on Vercel.
- `apps-script/Code.gs` – Google Apps Script backend that stores data in a Google Sheet.
- `apps-script/Private.example.gs` – template for your private seed data (vendors, bank details, logo, payment QR).

The app can run in two modes:
- **Google Sheet** (recommended): data lives in your Google Sheet, so every device sees the same data.
- **This device only**: data stays in one browser's local storage. Good for trying it out.

> **Keep private data out of this repo.** Your filled-in `Private.gs` (bank details, vendor phone numbers, payment QR) must never be committed or uploaded to Vercel. It is listed in `.gitignore`.

> **Names used in these instructions.** Google Sheet **Swayam Senior Care Data** holds the Apps Script project **Swayam Senior Care**: the only script the apps use. Google Sheet **Swayam Senior Care Logs** holds the care entries; its own Apps Script project (**Swayam Carer**) stays empty and is never deployed, because the Swayam Senior Care script writes to the Logs sheet itself.

## Features at a glance

- **Dashboard** with a This month / Quarter / Year switch: active cases, invoiced, collected, open and overdue invoices, vendor payout, an invoiced-vs-collected chart, service mix and vendor balances. The year start (April by default, the Indian financial year) is set in Settings.
- **Contacts**: one card per customer and vendor with **Call** and **WhatsApp** buttons. 10-digit numbers are treated as India (+91); type `+` and a country code for anything else. On Android, WhatsApp Business opens (switch in Settings). The opening message is editable in Settings.
- **Phone and laptop layouts**: left sidebar on laptops, bottom bar and menu on phones; tables turn into cards on phones so nothing scrolls sideways. Forms open in a side panel.
- **App lock**: Settings > App lock turns on Windows Hello (PIN / fingerprint / face) or phone fingerprint / face unlock for that device. The app locks on open and after a few minutes in the background.
- **Install as an app**: on Android Chrome use menu > *Install app*; on iPhone Safari use Share > *Add to Home Screen*; on a laptop use the install icon in the address bar.
- **Lead intake over WhatsApp**: on a lead, *Send intake form* opens WhatsApp with the question list (age, height, weight, clinical status, NOK, address, email, service, language, assessment time). When the family replies, use *Paste reply*: the app reads the answers into the lead, and the customer's *Care profile* shows them. *+ From WhatsApp reply* on Leads creates a new lead straight from a reply.
- **Send invoice to customer**: in an invoice, *Send to customer*. On a phone it opens the share sheet with the PDF and the message (pick WhatsApp Business); on a laptop it downloads the PDF and opens the WhatsApp chat with the message, ready for you to attach the PDF. Message templates are in Settings.
- **Sources**: every lead can be tagged with where it came from (website, calls, walk-ins, hospitals, doctors, referral partners). The Sources screen shows leads, onboarded customers, conversion and billed revenue per channel and per partner, plus a log of interactions with each partner.
- **Leads**: quick add (name, phone, source, priority, services as tick boxes plus your own), stages New > Contacted > Assessment booked > Onboarded / Lost, and a contact log. Calls and WhatsApp messages started from the app are logged automatically; add notes and a follow-up date by hand. Follow-ups due show on the Dashboard.
- **Mark onboarded** turns a lead into a customer with the same details in one tap.
- **Customer page**: status chips, a pinned important note, and tabs for Overview, Orders, Care & duty (staff and delivered days), Invoices & payments, and Notes.
- **Orders**: an order holds one or more service lines, each with unit (day, 12 / 24 hr shift, hour, visit, session, item, month, or your own), quantity, price, vendor and vendor price. A service that is not in the list can be typed in and saved to your service list (Settings > Services and units). Open = invoice not raised or not fully paid; Active = paid up and running; Closed = ended and paid.
- **Invoices from orders**: *+ Create invoice* copies the order lines (first invoice upfront days, monthly delivered days, the whole order, or custom), and *Send to NOK* sends it to the next of kin on WhatsApp. Vendor payout is split per vendor on each order.
- **Vendor onboarding**: contact, phone, category, areas served (type and press Enter to add each area) and an offerings table: one row per service with its unit (day, 12 / 24 hr shift, hour, visit, session or your own) and the vendor's price to you. A service not in the list can be typed in and is saved to your service list. The Vendors screen filters by service and area, and picking a vendor on an order line fills in that vendor's price. Older per-service vendor rates are copied into offerings once.
- **Freelance carers**: add a carer with no agency (Staff > vendor *Freelancer – no agency*). Their duty pay goes to them directly: they show as their own payee in order lines and vendor payments.
- **Carer charts**: on a customer's Care & duty tab, *Carer link* makes a private link for the carer on duty (send it on WhatsApp, switch it off when the duty ends). The carer opens it on their phone, no login, and sees only that patient. They pick the care mode (**Simple Home Care** or **ICU**) and how often readings are due (every 1, 2 or 4 hours). Simple mode logs temperature, pulse, BP, SpO₂ and blood sugar, oral intake, urine and stool; ICU adds RR, O₂ flow, ET/TT, central line and Foley status, IV, RT/PEG feed and drain / other output. Each reading card shows the latest value, the 24h range and a Normal / Watch / Alert badge. *Hygiene & turns* has the 5 daily hygiene items with exact times and a 5/5 bar, and Left / Right / Back buttons with a 2-hour turn timer that turns red when a turn is overdue. *Fluid & handover* shows the 24h intake vs output and net balance, and saves the shift note with quick tags (mood, appetite, sleep, comfort). *Timeline* compares scheduled with actual times (on time = within ±15 min). Every entry gets the exact time it was saved and the carer's name; edits keep the original time plus an *edited* time. The chart day starts at 9 AM by default.
- **Elder Overview Report**: a family view for each day with a status banner, vitals cards (latest, 24h range, Normal / Watch), hydration and output, a timed care timeline, the carer's shift note, logging on time (±15 min of the chosen interval) and trend charts. *Report / share* makes a landscape PDF for any date range (overview, notes and trends, summary by day, then one chart page per day) and sends it to the NOK on WhatsApp. The office sees the same charts from *Care charts* on the customer.
- **Family sign-in (replaces the family link)**: on the customer's Overview, under each next of kin, *Turn on family login* and *Send login on WhatsApp*. The NOK signs in to Swayam Care (tap *Family*) with their mobile number and an 8-digit password: first the last 4 digits of their mobile, then the last 4 digits of the customer number (NOK `98450 12345` and `SSC-CU-0007` give `23450007`). They can choose their own password after signing in; *Reset password* puts the first one back. NOK 1 and NOK 2 each have their own login; a NOK of two patients sees both. Read-only: Summary, Records, Vitals log, Hygiene & turns and Reports for the last 4 weeks (PDF and CSV), Billing (service dates, invoices with PDF, payments with receipts, payment schedule, next invoice date) and Carer (photo, Carer ID, shift, mobile; never ID images or Aadhaar). The login stops when it is turned off, when the customer is Closed, or when the Master signs out all devices. Old family links show the sign-in instead.
- **Customer number**: every customer has a number such as `SSC-CU-0001` (on the customer page, invoices and receipts). Existing customers get one on the next load, oldest service first.
- **Records**: a tab in every care chart with every entry grouped by day (midnight to midnight), newest day first and each day in time order, with a filter for vitals, hygiene, turns and handovers. Carers' one-day chart view covers yesterday and today; older days are under Records.
- **Carer PDF picker**: *Share PDF* ticks every day since the last PDF the carer sent to the family (saved in the Sheet), with a tick box per day and per part (overview, summary by day, daily chart pages). The parts ticked last time are remembered.
- **Care logs Sheet**: care entries can live in a separate Google Sheet (for example "Swayam Senior Care Logs"), one tab per customer. Paste its link in Settings > Care charts; existing entries move there on the next load. A customer can use their own Sheet instead (Customer details > *Care logs Sheet*), for example one kept on the NOK's Drive and shared with the Google account that runs the Apps Script.
- **Care settings**: Settings > Care charts sets the Normal / Watch / Alert ranges for SpO₂, temperature, pulse, BP and blood sugar, and the values offered for ICU lines (In place, Changed, Removed, N/A, and any you add).
- **Care audit log**: every create, edit and delete of a care entry adds a row to an **Audit** tab in the Sheet that holds that customer's logs: time, customer, entry type, action, who did it (the carer's name, or Office) and what changed (old → new). Deleted entries stay in the customer's tab with a deleted time; the app hides them.
- **Staff photo and ID**: add a photo and ID images (front and back) when you add or edit staff. They are saved in a private folder in your Google Drive, *Swayam Senior Care – Files › Staff*. The full Aadhaar number is stored, and the app shows only the last 4 digits until you click **View**.
- **Carer profile link**: *Profile link* on a staff card makes a view-only page for the customer and family with the photo, type, gender, age, experience, languages, food preference and the ID images. It never shows the phone, address or Aadhaar digits (they are part of the carer's sign-in passkey). Switch it off, or make a new link, at any time.
- **Customer files**: the customer's *Files* tab uploads prescriptions, reports and agreements (up to 10 MB each) to *Swayam Senior Care – Files › Customers* in your Drive. Office and care team only (never on the family link). Delete moves a file to the Drive trash.
- **Care dashboard**: one screen for all patients in care: alerts, patients that need watching, readings and turns overdue, and punctuality today, then a tile per patient with the latest vitals and what needs attention. It refreshes every 3 minutes. The office sees it under *Care dashboard*.
- **Carer ID and mobile**: every carer needs their 12-digit Aadhaar number and a 10-digit mobile number. The Carer ID is made from the last 4 Aadhaar digits (for example `SSC-C-9012`); two carers may share one. Carers saved without an Aadhaar keep a numbered ID until it is added. Customers need a 10-digit mobile number too. Both are needed for carer sign-in.
- **Swayam Care app (separate)**: a second website, built from the same code, for carers and the care team. It has no billing at all: no orders, invoices, payments, rates, vendors' prices or bank details, and the backend never sends them to it.
  - **Carers** sign in with their mobile number and an 8-digit passkey: the last 4 digits of their Aadhaar (the same as their Carer ID), then the last 4 digits of their patient's mobile number (Aadhaar ending `9012` and patient `98765 01234` give `90121234`). After signing in they can turn on fingerprint / face unlock for that phone. A carer with two patients signs in once per patient and switches with *+ Patient*. 5 wrong passkeys lock that mobile number for 15 minutes. A duty whose carer link is switched off cannot sign in.
  - **The care team** signs in with the `CARE_TOKEN` passcode and gets the Care dashboard, Patients (care charts, contact details, files), Carers (add, edit, Carer IDs, assign duties) and Account. They can edit patients' contact details but not add customers or change rates.
- **Save errors are visible**: if a change does not reach the Google Sheet, a red banner says why, with a *Retry now* button.

## Quickest setup: upload the ready-made sheet

[`sheet/Swayam Senior Care Data (blank).xlsx`](sheet/) already has all 17 tabs and headers, so you can skip `seed`. (Keep your filled-in copy with real vendors, bank details, logo and QR on your own PC only; never commit it.)

1. Upload the `.xlsx` to Google Drive, open it, then **File > Save as Google Sheets**. Use the new Google Sheets copy from now on; Apps Script cannot work on an `.xlsx` file.
2. In that Google Sheet: **Extensions > Apps Script**. Replace the default code with [`apps-script/Code.gs`](apps-script/Code.gs) and save. No `Private.gs` is needed, because the data is already in the sheet.
3. **Project Settings > Script properties** > add `TOKEN` = a long passcode.
4. Run **checkSetup**. The log should say `Tabs: all 14 present` and `TOKEN passcode set: yes`.
5. **Deploy > New deployment > Web app**, Execute as **Me**, Who has access **Anyone**, then copy the `/exec` URL.
6. Connect the app as in step 2 below.

If you opened Apps Script from script.google.com instead of from inside the Sheet, add a second script property `SHEET_ID` with the id from the Sheet's URL (`docs.google.com/spreadsheets/d/<SHEET_ID>/edit`).

## 1. Set up the Google Sheet backend from scratch (about 10 minutes)

1. Go to [sheets.new](https://sheets.new) to create a new Google Sheet. Name it, for example, "Swayam Senior Care Data".
2. In the Sheet, open **Extensions > Apps Script**. A script editor opens in a new tab.
3. In the editor you will see a file called `Code.gs`. Delete everything in it, paste the whole of [`apps-script/Code.gs`](apps-script/Code.gs), and press **Ctrl+S** to save.
4. Optional, to pre-load your vendors, bank details, logo and payment QR: click **+** next to "Files" > **Script**, name it `Private` (it becomes `Private.gs`), and paste your private seed file into it (start from [`apps-script/Private.example.gs`](apps-script/Private.example.gs) and fill in your details). Save.
   Without this file everything still works; you enter vendors and bank details inside the app later.
5. Click the **gear icon (Project Settings)** on the left. Scroll to **Script properties** > **Add script property**.
   - Property: `TOKEN`
   - Value: a long passcode you choose (12+ characters, for example four random words). This is the password for the app.
   - Click **Save script properties**.
6. Back in the editor (the `< >` icon on the left), pick **checkSetup** in the function dropdown at the top and click **Run**.
   The first time, Google asks you to authorise: **Review permissions** > choose your account > **Advanced** > **Go to (project name)** > **Allow**. This is your own script asking to edit your own Sheet.
   The log at the bottom should show `TOKEN passcode set: yes`.
7. Pick **seed** in the dropdown and click **Run**. It creates all the tabs in your Sheet (vendors, leads, customers, …) and loads the data from `Private.gs` if you added it. Running it again is safe; it never overwrites existing data.
8. Click **Deploy > New deployment**. Click the gear next to "Select type" > **Web app**.
   - Description: `v1`
   - Execute as: **Me**
   - Who has access: **Anyone**
   - Click **Deploy**, then copy the **Web app URL** (it ends in `/exec`).

   "Anyone" only means the URL can be reached. Every request without your passcode is rejected.

## 2. Connect the app to the Sheet

1. Open the app (your Vercel URL from step 3, or `index.html` served locally).
2. On the Welcome screen, paste the `/exec` URL into **Apps Script web app URL** and your passcode into **Passcode**.
3. Click **Connect**. The badge at the top right should say **Synced ✓**. Anything you add now is saved straight into the Google Sheet.

To disconnect a device, use **Settings > Disconnect**. Data in the Sheet is not deleted.

## 3. Host the app on Vercel

1. In Vercel: **Add New > Project** > import this GitHub repo. Framework preset: **Other**. No build command, no output directory.
2. Deploy, then open the Vercel URL and connect it as in step 2.

Only `index.html`, `app-mode.js`, `sw.js`, the icons and `vercel.json` are needed for hosting. The `apps-script/` folder holds no secrets but is not used by the website.

## 4. The Swayam Care app (carers and care team)

1. In Apps Script, **Project Settings > Script properties** > add `CARE_TOKEN` = a second long passcode for the care team (different from `TOKEN`). Paste the new `Code.gs`, run **seed**, and deploy a **New version** (see *Updating the backend later*).
2. In Vercel: **Add New > Project** > import this same GitHub repo a second time, named for example `swayam-care`. Framework preset: **Other**.
   - Build Command: `node scripts/build-care.mjs`
   - Output Directory: `dist-care`
   - Environment variable: `SSC_URL` = the Apps Script `/exec` URL
3. Deploy. Send carers the new URL. They do not need the `/exec` URL or any passcode, only their mobile number and passkey.

The build copies only the app files (`index.html`, `sw.js`, icons, manifest) and writes `app-mode.js` so the page opens as Swayam Care. `apps-script/`, `private/` and `sheet/` are never part of it. Fingerprint unlock needs the real https address; it does not work on `127.0.0.1`.

## 5. Two apps, one backend

- **Swayam Office** (the business): leads, orders, customers, invoices, payments, vendors, carers and rates, settings, plus the *Care dashboard* and *Care charts* on each customer to view. Carer and family links are made in Swayam Care; *Open Swayam Care* in the menu and on each customer opens it.
- **Swayam Care** (patients): a light app for the care team and the owner: *Care dashboard*, *Patients*, *Carers*, *Account*. Each patient opens on *Summary* with *Share PDF* (WhatsApp, the file name carries the time it was made), charts, family and carer links. No business screens. Carer, family and profile links always open in Swayam Care (Settings > *Swayam Care address*). The owner's *Open Swayam Office* fills in the office connection address.
- **Sign out**: the *Sign out* button at the top right of both apps.
- **Carer sign-in**: mobile number + passkey. The passkey is the last 4 digits of the carer's Aadhaar followed by the last 4 digits of the patient's mobile (only patients with an active duty). Carers can edit their own profile (*My profile*: other phone, address, languages, food, emergency contact, photo); mobile and Aadhaar stay office-only.
- **Passkey reset** (office or owner only, never the care team): *Carers* > card > *🔑 Passkey*:
  - *Make a new passkey*: an 8-digit passkey, shown once, with a WhatsApp button to send it. It opens all the carer's duties. Only a one-way hash is stored.
  - *Go back to the Aadhaar rule*: removes the custom passkey.
  - *Unlock sign-in*: clears the 5-try lock for that mobile.
  - *Set a passkey you choose*: type 8 digits (avoid the carer's own mobile number or birth date).
- **Duties**: a carer on duty shows *Remove from duty* and *Replace* instead of *Assign to duty* (on the carer card and on each duty row).
  - *Remove from duty*: pick the last day. The duty ends then, the carer's link for that patient switches off (also checked by the script), days marked after it are removed, and if no other carer is on duty the order's service end can be set to the same day.
  - *Replace*: free carers are listed best match first (same type, preferred gender, language and food from the lead); *Choose* one or *+ Add new carer*, then set the start date. The old duty ends the day before; shift and chart settings carry over.
- **Carer photos**: the *Photo* uploaded on a carer (not the ID images) is the round picture on carer cards, duty rows, patient tiles, contacts and the carer's own sign-in bar.
- **Home-screen shortcuts**: long-press the installed app icon. Swayam Office: New lead, Customers, Invoices, Care dashboard. Swayam Care: Care dashboard, Patients, Log vitals, My profile.
- **Carer tips**: the first time a carer signs in, short tips point at each part of the chart one at a time (Skip / Next / Got it), plus one tip the first time each section opens. *?* on the carer bar shows them again.
- **Saving (v13)**: every change shows at once and goes into a save queue kept on the device (it survives a reload or no signal). Changes are sent in order, up to 20 per request; repeated saves of the same record are merged. A pill shows *Saving 3… / No signal · waiting / Saved ✓*. Carer entries keep the time of the tap when it is within 10 minutes of the script's clock (otherwise the script's time). Unticking a hygiene item or removing a turn shows a 3-second *Undo* bar instead of a confirm box. Since v14 the pill reads *Saving 3 changes… keep the app open* with a spinner, and Sign out waits until everything is saved. The Logs Sheet copies (Patients, Carers, Duties) are rewritten at most once a minute.
- **Share sign-in (v14)**: office and Master see *📤 Share sign-in* on a carer on duty (carer card and duty rows). It opens a ready message with the Swayam Care link, the username (the carer's mobile) and the passkey for that patient, with *Send on WhatsApp* and *Copy*. If the carer has a reset passkey (stored scrambled, cannot be shown), it offers *Make a new passkey* instead.
- **Install prompt (v14)**: both apps show an *Install* card at the bottom each time they open in a browser, until installed. Android and desktop Chrome/Edge: *Install* opens the browser's install box. iPhone/iPad: it shows *Share > Add to Home Screen*. *Later* hides it for that visit.
- **Fingerprint lock for carers (v14)**: after signing in, a carer must turn on the phone's fingerprint, face or PIN lock before the chart opens (skipped only on phones without one).
- **Reminders (v14)**: 15 minutes before each due vitals reading the carer gets a phone notification (Firebase Cloud Messaging, free), also when Swayam Care is closed. Tapping it opens Swayam Care on that patient's *Vitals log*, after the fingerprint lock (or sign-in). While the app is open, a banner and a short sound also appear. iPhone: reminders work only in the app added to the Home Screen (iOS 16.4 or later). One-time set-up below.
- **Carer chart tabs**: Summary (status and readings, then folds for Fluid & handover, Timeline, Trends), Vitals log, Hygiene & turns, Share PDF. The family link shows Overview and Daily report.
- **Sign out all devices** (Master only: Swayam Office > Settings > Data, or Swayam Care > Account): every office, care team and carer device must sign in again the next time it opens. Passcodes and passkeys do not change; carer links sent by WhatsApp keep working (switch a link off to stop it). Stored in the `SESSION_EPOCH` script property, set by the app.
- **Connecting Swayam Office**: use the Web app URL that starts with `https://script.google.com/macros/s/` and ends with `/exec`. The `script.googleusercontent.com/macros/echo…` address seen after opening the link in a browser does not work; the Welcome screen says so.
- **Passcodes** (Apps Script > Project Settings > Script properties; edit the value and click *Save script properties*, no redeploy needed):
  - `TOKEN`: office.
  - `CARE_TOKEN`: care team (Swayam Care, no billing).
  - `MASTER_TOKEN`: owner. Full office in Swayam Office; in Swayam Care the same light screens as the care team plus passkey reset.
  - After 30 wrong passcodes in 15 minutes, passcode sign-in pauses for 15 minutes for everyone (carer sign-in has its own 5-try lock per mobile number).
- **Config tab** (main Sheet): one row per setting (company, invoice, WhatsApp messages, care ranges, app addresses, bank, rates) plus the roles. Saving Settings in the app rewrites it; a value edited in the tab is picked up by the apps on their next load. Passcodes are never in the Sheet.
- **Logs Sheet tabs**: *Patients*, *Carers* and *Duties* are copied into the Care logs Sheet after every change (no rates, Aadhaar or ID images). They are read-only copies: edit in the app.
- **Logging**: every request writes one line (action, role, time, error) to the Apps Script log, and app errors are sent there in small batches. See them in Apps Script > **Executions** (or Google Cloud Logging). Nothing is written to the Sheet for this.

## Run it locally

Any static file server works, for example from this folder:

```powershell
npx serve .
```

## Reminders set-up (once, about 15 minutes)

1. Open https://console.firebase.google.com and **Create a project** (any name, for example *swayam-care*; Google Analytics can be off).
2. **Project settings** (gear) > *General* > *Your apps* > web icon **</>** > nickname *Swayam Care* > **Register app** (no Hosting). Copy the `firebaseConfig` values and write them as JSON, for example `{"apiKey":"…","authDomain":"…","projectId":"…","storageBucket":"…","messagingSenderId":"…","appId":"…"}`.
3. **Project settings** > *Cloud Messaging*: check that *Firebase Cloud Messaging API (V1)* is enabled. Under *Web configuration* > *Web Push certificates* click **Generate key pair** and copy the key.
4. **Project settings** > *Service accounts* > **Generate new private key** > **Generate key**. A JSON file downloads. It is a secret: never commit or share it.
5. Apps Script > **Project Settings** > *Script properties* > add three properties, then **Save script properties**:
   - `FCM_WEB_CONFIG`: the JSON from step 2.
   - `FCM_VAPID`: the key from step 3.
   - `FCM_SERVICE_ACCOUNT`: the whole content of the file from step 4 (open it in Notepad, select all, copy). Then delete the downloaded file.
6. In the Apps Script editor pick **installReminders** in the function list > **Run** > allow the new permissions (connect to an external service, run when you are not there). It checks every 5 minutes.
7. On a carer's phone: sign in to Swayam Care > **Turn on reminders** > Allow. Back in the editor run **testReminder**: every phone that turned reminders on gets a test notification.

Only the time, the patient's name and a link are sent through Firebase; no readings. Turning reminders off: delete the trigger in Apps Script > *Triggers*.

## Updating the backend later

1. Paste the new `Code.gs` over the old one in Apps Script and save.
2. Run **seed** once more (safe: it only adds new tabs and columns).
3. **Deploy > Manage deployments** > pencil icon > Version: **New version** > **Deploy**. The `/exec` URL stays the same.
4. If Google asks for permission when you run **seed** (for example, because the script now opens a separate Care logs Sheet or saves files to Google Drive), click **Review permissions** > your account > **Allow**.

## Day-to-day use

Leads (tag the source, log calls) > Mark onboarded > + New order with the services > mark delivered days on the customer's Care & duty tab > + Create invoice from the order (first 15 days upfront, then monthly) and Send to NOK > record customer payments and pay each vendor its share > Ledger shows the margin.

When you update from an older version, the app turns each existing customer into one order (one service line) and links its invoices, once. Company address, rate card, bank details, due days, logo and QR are editable in **Settings**.
