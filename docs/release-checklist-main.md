# Release checklist: the redesign (1.30.8) to the workers' app

Live today: **1.7.8** (`main`). Going live: **1.30.8** (`develop`).
New home screens and levels, Health & Safety forms (accident page 2, meeting minutes, manager sign-off, WorkSafe),
Hazard Register, Policies, Visitor sign-in, more sample results, Needs Attention lines, and the design pass.
**Time Sheets, Leave and the Excel feed are NOT in this release.** They are held back on the branch
`feature/timesheets` (see `release-process.md`).

**Order matters.** The new app needs the new server code; the old app works fine on the new server. So:
**server first, app second.** Do it outside working hours, on a computer, with the phone to hand for a final check.

## A. Before the day (on TEST)

- [ ] Paste the latest `Setup.gs` and `Api.gs` into the **TEST** script, publish a new version, run **Repair / extend workbook structure**.
- [ ] Walk through each part on the test site with two people (a User and the Owner), on a real tablet and a phone:
  - [ ] Home: each level sees the right buttons (Trainee: H&S only; User: H&S and their sections; Admin; Owner). **No Time Sheets button anywhere**, and no Time Sheets entry in Help.
  - [ ] H&S: near-miss, observation, new hazard, accident (print view too), Hazard Register, approve a hazard as Admin, Policies (read one). (S.O.P's and Videos buttons are hidden.)
  - [ ] H&S Reports (Admin/Owner): Open, New, In progress and Closed sections; the **N to check** badge; accident **page 2** (save, refused close, sign off, reopen); **Mark as reviewed** on a near-miss; **Meeting minutes** (add, edit, remove).
  - [ ] Visitor: video, sign-in, visitor menu, hazards, the two visitor policies.
  - [ ] Mites and Plant Health still work (sample, leaves, photos, complete, reports, export email).
  - [ ] Needs Attention shows an accident report left open for over 4 weeks (change its ReportedAt in the sheet to test).
  - [ ] **Time Sheets is really gone:** after running Repair, the Users & Setup sheet has **no** Timesheets, TimesheetShifts, TimesheetTasks or LeaveRequests tabs and the Settings tab has no Timesheet, Leave, Fortnight or PublicHolidays rows; the Hop Farm menu has no "Create Excel link" item; opening `#/timesheets` on the app shows the home screen.
- [ ] Check the test emails arrived (an accident report with the body picture and wording) and read as expected.
- [ ] Confirm the open items below are decided or knowingly left.

## B. Things to decide or check first

- [ ] **Netlify credits:** the release is **one** production deploy (the merge to `main`). Check you have at least a few credits left in case a quick fix is needed. Do not merge twice.
- [ ] **Policy titles:** Drugs and Alcohol (heading in the document vs list name) and the other 13: read the list in the app once.
- [ ] **Hazard review dates:** edit `LastUpdate` / `NextReview` in the **Hazards** tab with Jason's updated dates (they are still the old ones).
- [ ] **Richard's address** added to the `HsNoticeEmails` setting.
- [ ] **Vimeo:** the induction video's privacy allows embedding on `nelsonlakeshops.netlify.app`.
- [ ] **Trainees:** from 1.9.0 Trainees see Health & Safety only. Tell anyone currently a Trainee who uses Mite Monitoring *before* the release (change their level in Manage Users if needed).
- [ ] **Who is Owner:** the Owner manages users. Check the right person has that level.
- [ ] **H&S sign-off people:** decide who is the General Manager and the Health & Safety Manager (Ewan Morrell) for the `HsGeneralManager` and `HsSafetyManager` settings (a login email or full name). Until they are set, any Admin can sign off and any Owner can reopen.

## C. The release (server first)

1. [ ] **Back up now** (Hop Farm menu) in the live sheets, so there is a fresh copy.
2. [ ] Paste the latest `Setup.gs` and `Api.gs` into the **LIVE** Apps Script (the one in the live **Hop Farm Data** sheet). Save.
3. [ ] **Deploy → Manage deployments → ✎ → New version** on the **same** live deployment (the web address must not change).
4. [ ] Reload the live sheet, run **Hop Farm → Repair / extend workbook structure**. It creates: Settings rows, HsReports, Hazards (36 seeded), Policies (14 seeded), PolicyReads, HsMeetings, Visitors; and the Trainee level. **Check afterwards that no Timesheets or Leave tab appeared.**
5. [ ] Open the **Settings** tab (Users & Setup) and set:
   - [ ] `HsReportEmails` (admin@nelsonlakeshops.nz) and `HsNoticeEmails` (Jason, Richard)
   - [ ] `ExportEmails` (who gets emailed exports)
   - [ ] `AllowAnonymousReports` (TRUE or FALSE)
   - [ ] `HsGeneralManager` and `HsSafetyManager` (the sign-off people)
6. [ ] Check **Hop Farm → Set export email addresses…** and **Send me a test email**; **Turn on weekly backup** is still on.
7. [ ] **Merge the app:** open a pull request **`develop` → `main`**, check it shows the redesign only, and merge it (one Netlify deploy). Wait about a minute.
8. [ ] On a tablet: open the live app; the **"new version available"** bar appears; tap it. The version shown should be **1.30.8**.

## D. Right after (smoke test on LIVE)

Use your own sign-in. Anything you add is real data and may email real people, so keep it small and tidy up.

- [ ] Sign-in works for a worker (name list) and for you (username and code); the orange TEST bar is **not** showing.
- [ ] Mite Monitoring: open an existing sample; **do not** create new test samples.
- [ ] H&S → Hazard Register and Policies open. (Skip sending a test report: it emails admin@. Ask one person to send a genuine one next time they have a near-miss.)
- [ ] There is **no** Time Sheets button, and the live workbook has no Timesheets or Leave tabs.
- [ ] Double tap: on the Sync screen tap **Sync now** twice quickly; it runs once. (The double-tap fixes for samples, leaves and plant checks are covered by the automatic tests; don't make test samples on LIVE.)
- [ ] Offline: turn the tablet's wifi off, open the app, open an H&S form, turn wifi on: it opens quickly and a report sent offline uploads.

## E. If something goes wrong

- **App problem:** Netlify → **Deploys** → the previous production deploy → **Publish deploy**. Tablets go back on their next refresh. The server stays on the new code, which is fine for the old app.
- **Server problem:** Apps Script → **Deploy → Manage deployments → ✎ → Version** and pick the previous version. (Do this only if the old app is also back, since the new app needs the new server.)
- **Sheets:** the new tabs only add data; nothing existing is removed. Restore from the backup made in step C1 only as a last resort.
- Records waiting on a tablet are kept through updates and upload when it next syncs.

## F. Afterwards

- [ ] Tell the workers what is new (home screen buttons, H&S forms, Policies, Hazard Register) and that visitors now sign in on the tablet.
- [ ] Update `docs/branches.md`: `main` now holds the redesign; start new work from `main`, and delete the old remote branches `home-redesign` and `claude/gallant-davinci-z71yj9` on GitHub.
- [ ] Watch **Needs Attention** for the first week for open accident reports and any data problems.
