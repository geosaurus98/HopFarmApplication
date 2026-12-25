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

## Time Sheets and Leave: held back (1.30.0)

Time Sheets, Leave and the Excel feed (versions 1.20.0 to 1.23.0) are **not part of the release to the workers**.
They were taken out of `develop` in one commit ("Hold back Time Sheets and Leave", 1.30.0) and are kept whole on the
branch **`feature/timesheets`**, which also holds their server notes, the Excel steps and the plans
(`docs/timesheet-plan.md`, `docs/leave-plan.md`). To bring them back, revert that commit (or merge from
`feature/timesheets`), then follow the notes on that branch.

Nothing of them is created in the live workbook: no Timesheets, TimesheetShifts, TimesheetTasks or LeaveRequests tabs,
no Time Sheets or Leave Settings rows, no Excel menu item, no Excel web address, and no Time Sheets or Leave actions.

## 1.24.0 (test site)

- Server: paste the new `Api.gs`; publish a new version of the same deployment. No new tabs. H&S emails with a body diagram now include a picture of the person (front and back) with red dots.
- App: sample results have boxes for leaves with PP, leaves with beneficials and the most 2SM on one leaf, plus a 2SM distribution chart; progress never shows above 100%; a vertical line separates pest and predator columns in the leaf table; H&S forms open instantly from the saved settings.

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

## 1.30.1 – 1.30.8 (test site): improvements to existing screens

App only: `Api.gs` and `Setup.gs` did not change, and nothing new goes in the sheets.

- 1.30.1: a double tap on **Continue** saves one new mite sample, not two.
- 1.30.2: a double tap on **Next leaf** (or Enter twice) saves the leaf once.
- 1.30.3: the same for **Save plant check** and **Complete analysis**.
- 1.30.4: "saved" messages clear when you move on to another screen, and fit on one line on phones.
- 1.30.5: the leaf screen fits more counts on a phone (four and a half instead of two and a half); shorter offline note.
- 1.30.6: result boxes two to a row on phones.
- 1.30.7: leaf colour buttons and header buttons at least 44px on phones.
- 1.30.8: Hazard Register Before/After labels full size and colour.
- On `feature/timesheets` only (1.29.1): the fortnight timesheet fits a phone.


## 1.31.0 (test site): Hazard Register risk in words

App only: `Api.gs` and `Setup.gs` did not change, and the Hazards columns are the same.

- Each hazard card shows one line, e.g. "Risk: High → Medium with controls", or "Risk: Medium (controls in place)" when the level doesn't change. Low is green, Medium amber, High red.
- Tapping a hazard shows the numbers: "Without controls: 12 (High)" and "With controls: 6 (Medium)", each with how likely and how bad.
- A key under the search box: Low 1–4 · Medium 5–9 · High 10+.
- The levels come from the rating number by one shared rule (`riskBand` in `logic.js`), also used by the New Hazard form and the hazard review. The RiskColour columns in the sheet are no longer used for the register's colours; for the current 36 hazards they agree with the rule.
