# Live and Test: how changes reach the workers

The workers use the **live** app. New features and fixes are built and tried in
a separate **test** copy first, with its own data, so testing never gets in the
way of the season's work.

| | **Live** (workers) | **Test** (development) |
|---|---|---|
| Code | `main` branch | `develop` branch |
| App address | https://nelsonlakeshops.netlify.app | https://develop--nelsonlakeshops.netlify.app |
| Server (Apps Script) | the script in **Hop Farm Data** | the script in **TEST Hop Farm Data** |
| Sheets | Hop Farm Data, Users & Setup, Plant Health | TEST copies of the same three |
| Looks like | normal | orange **TEST VERSION** bar on every screen |

Built-in safeguards:

- **Default server.** The app decides which server to fill in from the address it
  was opened from. The live address gets the live server. Every other address
  gets the test server (`app/js/config.js`), never the live one.
- **Red warnings.** A test app signed in to the live server shows a red warning,
  and so does the live app signed in to a test server.
- **Separate tablet storage.** Each address keeps its own storage on the
  tablet, so test records can't end up in the live app.
- **A test script only uses test sheets.** `Hop Farm → Set up as TEST copy…`
  links the test script to the TEST sheets and refuses the live ones.

## One-off setup (about 20 minutes)

### 1. Test copies of the sheets

In Google Drive, make a copy of each of the three sheets (**File → Make a copy**),
using the same Google account. Name them:

- **TEST Hop Farm Data**
- **TEST Users & Setup**
- **TEST Plant Health**

Copying Hop Farm Data also copies its Apps Script. In the copy of Users & Setup
you can change people's access codes, so the test codes differ from the real ones.

### 2. Make the copied script a test server

1. Open **TEST Hop Farm Data** and reload it.
2. Choose **Hop Farm → Set up as TEST copy…** and paste the addresses of
   **TEST Users & Setup** and **TEST Plant Health** when asked.
3. Check with **Hop Farm → Show which sheets this script uses**. It should say
   *TEST server* and list only the TEST sheets.
4. **Extensions → Apps Script → Deploy → New deployment → Web app**. Set
   *Execute as: Me* and *Who has access: Anyone*. Copy the `/exec` address. This
   is the **test server address**. It is set as the test app's
   default.

Also run **Show which sheets this script uses** in the live **Hop Farm Data**.
It should say *LIVE server*.

### 3. Netlify

In the Netlify site:

1. **Site configuration → Build & deploy → Branches and deploy contexts →
   Configure**.
2. Set **Production branch** to **`main`**. This is the workers' app.
3. Under **Branch deploys**, choose *Let me add individual branches* and add the
   `develop` branch. Netlify then publishes it at its own address, shown
   under **Deploys**.

## Releasing a change to the workers

1. **Build:** changes are made and pushed to the `develop` branch. Netlify
   updates the test address automatically.
2. **Server code (if it changed):** paste the new `Setup.gs` / `Api.gs` into the
   **TEST** Apps Script, save, and publish a new version of the test deployment
   (**Deploy → Manage deployments → ✎ → New version**).
3. **Try it** on the test address with test data, on a tablet, including offline.
4. **Release:**
   - Merge `develop` into `main`. Netlify updates the workers' app
     within a minute, and tablets show the **"new version available"** bar.
   - If the server code changed, also paste it into the **live** Apps Script,
     save, and publish a new version of the live deployment. Do this at the
     same time as the merge, ideally outside working hours.
5. **If something goes wrong:** in Netlify, **Deploys → pick the previous
   production deploy → Publish deploy** puts the old app back immediately. For
   Apps Script, **Deploy → Manage deployments → ✎ → Version** lets you pick the
   previous version.

Releases are safe for anything waiting on tablets. Unsent records are kept on
each device through app updates and upload when it next syncs.

## Server changes in 1.5.0

1.5.0 adds the weekly backup and the Needs Attention screen. The new app needs
the new `Setup.gs` and `Api.gs`. After pasting them into the **live** script and
publishing a new version, choose **Hop Farm → Turn on weekly backup** once in the
live **Hop Farm Data** (on a computer) and allow the permissions Google asks for.

## Server changes in 1.7.0

1.7.0 adds the **Trainee** level. Paste the new `Setup.gs` and `Api.gs` with the
app release, then run **Hop Farm → Repair / extend workbook structure** so the
Role dropdown in the Users tab offers Trainee.

## Server changes in 1.8.0

1.8.0 emails exports instead of downloading them. Paste the new `Setup.gs` and
`Api.gs`, then in the sheet choose **Hop Farm → Send me a test email** and allow
the permission Google asks for (it needs to send email). Publish a new version
of the web app. Check **Hop Farm → Set export email addresses…** shows the right
addresses. Do this in the TEST script first. A TEST script emails only the account that
owns it (subject starts with `[TEST]`) unless you set addresses there.

## Server changes in 1.9.0

1.9.0 changes who can use what: Trainees get Health & Safety only, and every
User gets Health & Safety and Time Sheets. Paste the new `Setup.gs` and
`Api.gs` into TEST, then LIVE, and publish a new version. Existing Trainees stop
seeing Mite Monitoring, so tell them before the release. The new menus (Time
Sheets, H&S, Visitor) are placeholders until their sections are built.

## Server changes in 1.10.0

1.10.0 adds the visitor sign-in. Paste the new `Setup.gs` and `Api.gs`, then
publish a new version. A **Visitors** tab (name, time, reason, comment, accepted
risk, tablet) is created in the Users & Setup sheet the first time a visitor
signs in; run **Repair structure** if you want it straight away.

## Rules of thumb

- Never test with the live app or the live sheets.
- Never paste test-only changes into the live Apps Script before the matching
  app release.
- If a change adds new sheet columns, run **Hop Farm → Repair / extend workbook
  structure** in the TEST sheet when testing, and in the live sheet when releasing.

## Server changes in 1.11.0

Adds a **Settings** tab (Users & Setup book) and changes the default export addresses
to `.nz`. Paste the new `Setup.gs` (Api.gs is unchanged), publish a new version, then
run **Hop Farm → Repair structure** once so the Settings tab and its rows appear.
Edit the Value column there; a blank Value means "use the default".

## Server changes in 1.12.0

Adds the near-miss, safety observation and new hazard forms. Paste the new `Setup.gs`
**and** `Api.gs`, publish a new version, then run **Hop Farm → Repair structure** so the
`HsReports` tab appears (Users & Setup book). Reports are emailed straight away to the
`HsReportEmails` and `HsNoticeEmails` settings (add Richard's address to
`HsNoticeEmails`); the first email may ask for Google's one-time permission, so run
**Send me a test email** first.

## Server changes in 1.13.0

Adds the accident form and, for admins, the H&S Reports list with a print view. Paste
the new `Api.gs` (Setup.gs is unchanged from 1.12.0) and publish a new version.

## Server changes in 1.15.0

Adds the Hazard Register. Paste the new `Setup.gs` and `Api.gs`, publish a new version,
then run **Hop Farm → Repair / extend workbook structure**. That creates the `Hazards`
tab (Users & Setup book) and fills it, once, with the 36 hazards from Jason's pages. The
review dates are the old ones: edit `LastUpdate` and `NextReview` in the sheet when Jason
sends the updated dates. A reported hazard is approved onto the register by an Admin or
Owner from **H&S → Reports (admins)**, which gives it the next number (37 onwards).

## Server changes in 1.16.0

Adds Policies. Paste the new `Setup.gs` and `Api.gs`, publish a new version, then run
**Hop Farm → Repair / extend workbook structure**. It creates the `Policies` and
`PolicyReads` tabs (Users & Setup book) and fills `Policies` once with the 14 policies as
text. To change a policy later, edit its `Body` in the sheet; **change `Version` to make
everyone read it again**. Set `VisitorVisible` to TRUE for policies visitors may see
(Hunting and Trapping, and Near-miss/Accident/Incident Reporting to start).

## Server changes in 1.20.0

Adds Time Sheets (daily entry). Paste the new `Setup.gs` and `Api.gs`, publish a new
version, then run **Hop Farm → Repair / extend workbook structure**. It creates the
`Timesheets`, `TimesheetShifts` and `TimesheetTasks` tabs (Users & Setup book) and adds
these rows to the `Settings` tab:

- `FortnightStartDate`: the first Monday of a pay fortnight (`YYYY-MM-DD`). **Set this**
  after testing; until then the app counts fortnights from Monday 5 Jan 2026.
- `TimesheetEditCutoff`: `Monday 08:00`. After this time on the Monday following a
  fortnight, a change needs a reason and is marked "Late entry" or "Change requested".
- `TimesheetTasks`, `TimesheetPlaces`, `TimesheetLeaveTypes`: the lists on the day screen,
  separated by `|`. The hop blocks are added automatically from `BlockVarieties`.

Excel reads the three tabs as flat tables (one row per person per day, per shift, per task
line). Edits made after the day was first saved are flagged in `Timesheets` (`Edited`,
`EditCount`, `LastEditedAt`) and written to `AuditLog`.

### Excel link for Time Sheets (1.20.0)

Paste the new `Setup.gs` and `Api.gs`, publish a new version of the same deployment, reload
the sheet, then run **Hop Farm → Create Excel link for Time Sheets…**. It makes a long secret
key (kept in the script, not in any sheet) and shows three addresses, one each for
`Timesheets`, `TimesheetShifts` and `TimesheetTasks`.

In Excel for Windows, for each address:

1. **Data → Get Data → From Other Sources → From Web**, paste the address, OK.
   (If asked how to connect, choose **Anonymous**: the key in the address is the password.)
2. Check the preview and choose **Load** (or **Transform Data** first).
3. Refresh with **Data → Refresh All**, or set the query to refresh when the file opens
   (Query Properties).

Optional filters on the address: add `&from=2026-12-07&to=2026-12-20` to get one fortnight.

Keep the addresses private: anyone who has one can read the timesheets. To cut off access,
run the menu item again and choose **Yes** to make a new key; old addresses stop working
and the new ones must be pasted into Excel. The feed is read only and serves only the three
Time Sheets tabs.

**The four addresses.** The menu item now shows four: `Payroll`, `Timesheets`,
`TimesheetShifts` and `TimesheetTasks`. `Payroll` is the one to start with: one row per
person per day, with the date, weekday, leave, up to three shifts (start, finish, break),
total break, worked and allocated hours, the tasks written out
("Weed Spraying (All) 6h; Cleaning (Kiln 1) 4h"), comment, warnings and the
edited / late-entry flags. The other three are the raw tables for anyone who wants to join
them. People appear by **name** in every address, never by email (the name is the person's
current name in Users). Sorted by name, then date. Add `&from=` and `&to=` to limit the days.

**Excel query to paste (Data → Get Data → From Other Sources → Blank Query → Advanced Editor).**
It has no saved column types, so it keeps working if a column is added or renamed. If an older
query fails with "The column 'UserEmail' wasn't found" (the feed now shows `Name`), delete it and
use this instead.

```
let
    Source = Csv.Document(Web.Contents("PASTE-ADDRESS-HERE"), [Delimiter = ",", Encoding = 65001, QuoteStyle = QuoteStyle.Csv]),
    Headers = Table.PromoteHeaders(Source, [PromoteAllScalars = true])
in
    Headers
```

For Payroll with real dates and numbers, add this step after `Headers` and end with `Typed`:

```
    Typed = Table.TransformColumnTypes(Headers, {{"WorkDate", type date}, {"WorkedHours", type number}, {"AllocatedHours", type number}, {"LeaveDays", type number}, {"TotalBreakMin", type number}}, "en-NZ")
```

## Server changes in 1.21.0

Adds Leave Application. Paste the new `Setup.gs` and `Api.gs`, publish a new version, then run
**Hop Farm → Repair / extend workbook structure**. It creates the `LeaveRequests` tab (Users & Setup
book) and adds two Settings rows:

- `LeaveEmails`: where new requests, and withdrawn approved requests, are emailed (default
  admin@nelsonlakeshops.nz). The email has the details and a one-row CSV attached.
- `PublicHolidays`: `YYYY-MM-DD Name` separated by `|`. Seeded with the NZ holidays and Nelson
  Anniversary from Dec 2026 to Dec 2027. **Please check these against the official list**, and add
  next year's before they run out. Holidays are not counted as working days.

How it works: a person requests leave (first and last day, a half day allowed at the start or end
only, working days worked out and correctable); it is **Pending** until the **Owner** approves or
declines it from Time Sheets → Leave Application. People see their last 12 months. Anyone can
withdraw a pending or approved request (the owner's address is emailed for an approved one). Dates
already past are recorded after the fact and flagged, and still need approval. Approved leave is
shown on the fortnight view for days with no timesheet. No leave balances yet.

### Needs Attention: late timesheets and waiting leave (server only)

Paste the new `Setup.gs` (no new tab; no repair needed). **Needs Attention** now also lists, as warnings:

- timesheet days added or changed **after their pay period closed** ("Late entry" or "Change requested",
  with the person's reason), for 30 days after the entry. Whoever does the timecards checks them in Excel;
  there is no accept button in the app, so they drop off after 30 days (`LATE_TIMESHEET_DAYS`).
- leave requests still **Pending after 7 days** (`LEAVE_WAITING_DAYS`).

They count in the badge on the Needs Attention tile like other warnings.

### 1.23.0: clear a timesheet day, Leave in Excel, help pages

- **Excel:** a fifth address, `?excel=Leave&key=…`, lists every leave request (any status) with the person's
  name, dates, half days, working days, status, who decided and their note. Payroll can now see approved leave
  without relying on timesheet days. `&from=` / `&to=` keep requests that touch those dates. Run
  **Create Excel link for Time Sheets…** again (answer **No** to keep the key) to see all five addresses.
- **Clear this day:** on a saved timesheet day. In an open pay period the rows are removed and the change is
  logged in the AuditLog; after the period closes a reason is required and an empty "Change requested" row
  (Edited, with "Day cleared: reason") stays for whoever does the timecards. Clearing a day already sent needs
  internet. Paste the new `Api.gs`; no new tabs.
- **Help:** Help and Reference has a Time Sheets section (entering a day, split and night shifts, the check
  messages, changing and clearing, asking for and withdrawing leave).
- **H&S menu:** the S.O.P's and Videos buttons are hidden until their content is ready.

## 1.24.0 (test site)

- Server: paste the new `Api.gs`; publish a new version of the same deployment. No new tabs. H&S emails with a body diagram now include a picture of the person (front and back) with red dots.
- App: sample results have boxes for leaves with PP, leaves with beneficials and the most 2SM on one leaf, plus a 2SM distribution chart; progress never shows above 100%; a vertical line separates pest and predator columns in the leaf table; Time Sheets and H&S forms open instantly from the saved settings.

## 1.25.0 (test site)

- Server: paste the new `Setup.gs` and `Api.gs`; publish a new version of the same deployment. No new tabs or settings (page 2 is stored with the report).
- Accident page 2: an Admin or Owner opens the report in H&S Reports and completes the review (new risk, formal investigation, WorkSafe, actions to prevent it, corrective actions table, GM and H&S comments) and signs off. Save moves the report to **In review**; **Sign off and close** needs the three questions answered, every action with a person and a done date, and a position. Closed reports can be reopened. A major injury pre-ticks "formal investigation". Page 2 shows on the print view.
- Needs Attention: an accident report still open after 4 weeks.

## 1.26.0 / 1.26.1 (test site)

- Server: paste the new `Api.gs` (new action `hsMarkReviewed`); publish a new version. No new tabs.
- H&S Reports are in sections: **Open** (accidents, hazards waiting for approval) first, then **New** (near-miss and observation reports not yet looked at), **In progress** (accident page 2 saved), **Closed** (collapsed). An admin taps **Mark as reviewed** on a near-miss or observation to move it to Closed.

## 1.27.0 / 1.28.0 (test site)

- Server: paste the new `Setup.gs` and `Api.gs`; publish a new version; then run **Repair / extend workbook structure** (new tab `HsMeetings`, new Settings rows `HsGeneralManager` and `HsSafetyManager`).
- **Settings to fill in** (Users & Setup sheet, Settings tab): `HsGeneralManager` = the General Manager's login email or full name; `HsSafetyManager` = Ewan Morrell's. Until they are filled in, any Admin can sign off accident reports and mark actions complete, and any Owner can reopen. Once set, only those two sign off and mark actions complete, and only the General Manager reopens.
- Accident page 2 now asks for the WorkSafe date notified and reference when "notifiable" is Yes, and needs them to close.
- H&S menu (admins): **Meeting minutes (admins)** lists previous meetings newest first (date, title, link to the minutes PDF, notes); admins add, edit and remove.

## 1.28.1 (test site)

- Server: paste the new `Api.gs` (the new immediate cause is accepted); publish a new version.
- Accident form (Jason, 16 Dec): the date field reads "Date and time of the accident" (with a note that it is not the time of the report); the property is asked first ("Which property or site?") and then the exact spot ("Where on the property?"); a new immediate cause, "Error in judgement or carelessness".

## 1.29.0 (test site)

- App only. Admins and Owners see "N to check" on the home screen's H&S Reporting button and on the H&S menu's Reports (admins) button. It counts reports that are New, Open, or a hazard waiting for approval. In progress and Closed are not counted.
