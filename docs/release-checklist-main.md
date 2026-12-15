# Release checklist: the redesign (1.28.1) to the workers' app

Live today: **1.7.8** (`main`). Going live: **1.28.1** (`develop` / `feature-home-redesign`, same code).
That is 44 commits: new home screens and levels, Health & Safety forms, Hazard Register, Policies,
Visitor sign-in, Time Sheets, Leave, the Excel feed, Needs Attention lines, and the design pass.
`main` merges in cleanly (the live fixes are already in the redesign).

**Order matters.** The new app needs the new server code; the old app works fine on the new server. So:
**server first, app second.** Do it outside working hours, on a computer, with the phone to hand for a final check.

## A. Before the day (on TEST)

- [ ] Paste the latest `Setup.gs` and `Api.gs` into the **TEST** script, publish a new version, run **Repair / extend workbook structure**.
- [ ] Walk through each part on the test site with two people (a User and the Owner), on a real tablet and a phone:
  - [ ] Home: each level sees the right buttons (Trainee: H&S only; User: H&S, Time Sheets, their sections; Admin; Owner).
  - [ ] H&S: near-miss, observation, new hazard, accident (print view too), Hazard Register, approve a hazard as Admin, Policies (read one), Videos/SOPs placeholders.
  - [ ] Visitor: video, sign-in, visitor menu, hazards, the two visitor policies.
  - [ ] Mites and Plant Health still work (sample, leaves, photos, complete, reports, export email).
  - [ ] Time Sheets: enter today, a split / past-midnight shift, leave on a day, offline then sync, edit a past day, a closed-period day with a reason.
  - [ ] Leave: request (tap **once** and **twice quickly**: only one request), Owner approves, withdraw, past-dated request.
  - [ ] Needs Attention shows a late timesheet entry.
  - [ ] Excel: refresh the four queries (Payroll, Timesheets, TimesheetShifts, TimesheetTasks); names, not emails.
- [ ] Check the test emails arrived (H&S report, leave request) and read as expected.
- [ ] Confirm the open items below are decided or knowingly left.

## B. Things to decide or check first

- [ ] **Netlify credits:** the release is **one** production deploy (the merge to `main`). Check you have at least a few credits left in case a quick fix is needed. Do not merge twice.
- [ ] **Policy titles:** Drugs and Alcohol (heading in the document vs list name) and the other 13: read the list in the app once.
- [ ] **Hazard review dates:** edit `LastUpdate` / `NextReview` in the **Hazards** tab with Jason's updated dates (they are still the old ones).
- [ ] **Richard's address** added to the `HsNoticeEmails` setting.
- [ ] **Public holidays:** check the `PublicHolidays` setting against the official list; remember to add 2028 before the end of 2027.
- [ ] **Vimeo:** the induction video's privacy allows embedding on `nelsonlakeshops.netlify.app`.
- [ ] **Trainees:** from 1.9.0 Trainees see Health & Safety only. Tell anyone currently a Trainee who uses Mite Monitoring *before* the release (change their level in Manage Users if needed).
- [ ] **Who is Owner:** the Owner approves leave and manages users. Check the right person has that level.

## C. The release (server first)

1. [ ] **Back up now** (Hop Farm menu) in the live sheets, so there is a fresh copy.
2. [ ] Paste the latest `Setup.gs` and `Api.gs` into the **LIVE** Apps Script (the one in the live **Hop Farm Data** sheet). Save.
3. [ ] **Deploy → Manage deployments → ✎ → New version** on the **same** live deployment (the web address must not change).
4. [ ] Reload the live sheet, run **Hop Farm → Repair / extend workbook structure**. It creates: Settings rows, HsReports, Hazards (36 seeded), Policies (14 seeded), PolicyReads, Timesheets, TimesheetShifts, TimesheetTasks, LeaveRequests, Visitors; and the Trainee level.
5. [ ] Open the **Settings** tab (Users & Setup) and set:
   - [ ] `HsReportEmails` (admin@nelsonlakeshops.nz) and `HsNoticeEmails` (Jason, Richard)
   - [ ] `ExportEmails` (who gets emailed exports)
   - [ ] `AllowAnonymousReports` (TRUE or FALSE)
   - [ ] `FortnightStartDate`: the first Monday of a pay fortnight, `YYYY-MM-DD` (until set, fortnights count from 5 Jan 2026)
   - [ ] `TimesheetEditCutoff` (Monday 08:00), `LeaveEmails`, `PublicHolidays`
   - [ ] the `TimesheetTasks`, `TimesheetPlaces` and `TimesheetLeaveTypes` lists
6. [ ] Check **Hop Farm → Set export email addresses…** and **Send me a test email**; **Turn on weekly backup** is still on.
7. [ ] **Merge the app:** open a pull request **`develop` → `main`**, check it shows the redesign only, and merge it (one Netlify deploy). Wait about a minute.
8. [ ] On a tablet: open the live app; the **"new version available"** bar appears; tap it. The version shown should be **1.28.1**.

## D. Right after (smoke test on LIVE)

Use your own sign-in. Anything you add is real data and may email real people, so keep it small and tidy up.

- [ ] Sign-in works for a worker (name list) and for you (username and code); the orange TEST bar is **not** showing.
- [ ] Mite Monitoring: open an existing sample; **do not** create new test samples.
- [ ] H&S → Hazard Register and Policies open. (Skip sending a test report: it emails admin@. Ask one person to send a genuine one next time they have a near-miss.)
- [ ] Time Sheets: enter one day for yourself, with the comment "test", then delete that row from the Timesheets, TimesheetShifts and TimesheetTasks tabs.
- [ ] Leave: skip a test request (it emails admin@), or make one, then Withdraw it.
- [ ] **Excel:** on the LIVE script run **Hop Farm → Create Excel link for Time Sheets…**, paste the **live** web address, and keep the four addresses private (do not paste them in chat or email). Set up the payroll person's queries with the paste-in query in `release-process.md`.
- [ ] Offline: turn the tablet's wifi off, open the app, enter a timesheet day, turn wifi on: it uploads.

## E. If something goes wrong

- **App problem:** Netlify → **Deploys** → the previous production deploy → **Publish deploy**. Tablets go back on their next refresh. The server stays on the new code, which is fine for the old app.
- **Server problem:** Apps Script → **Deploy → Manage deployments → ✎ → Version** and pick the previous version. (Do this only if the old app is also back, since the new app needs the new server.)
- **Sheets:** the new tabs only add data; nothing existing is removed. Restore from the backup made in step C1 only as a last resort.
- Records waiting on a tablet are kept through updates and upload when it next syncs.

## F. Afterwards

- [ ] Tell the workers what is new (home screen buttons, H&S forms, Time Sheets, Leave) and that visitors now sign in on the tablet.
- [ ] Ask Jason to confirm the first fortnight's timesheets reach Excel correctly.
- [ ] Update `docs/branches.md`: `main` now holds the redesign; start new work from `main`, and delete the old remote branches `home-redesign` and `claude/gallant-davinci-z71yj9` on GitHub.
- [ ] Watch **Needs Attention** for the first week for late timesheets, leave waiting, and any data problems.
