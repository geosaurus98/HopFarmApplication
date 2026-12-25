# Release checklist: the redesign (1.31.0) to the workers' app

Live today: **1.7.8** (`main`). Going live: **1.31.0** (`develop`, same as `feature-home-redesign`).
Every live fix on `main` (1.7.x) is already in `develop`, so the merge brings nothing backwards.

**In this release:** new home screens and levels (Trainee, User, Admin, Owner), Health & Safety forms (near-miss,
observation, new hazard, accident with body diagram, accident page 2 and sign-off, WorkSafe details, meeting
minutes), H&S Reports sections and the "N to check" badge, Hazard Register (risk shown as Low / Medium / High),
Policies, Visitor sign-in, more sample results, Needs Attention lines, the design pass, and the 1.30.x fixes
(double taps no longer save samples, leaves or plant checks twice; phone layouts).

**Not in this release:** Time Sheets, Leave and the Excel feed. They are held back on the branch
`feature/timesheets` (see `release-process.md`).

**Order matters.** The new app needs the new server code; the old app works fine on the new server. So:
**server first, app second.** Do it outside working hours, on a computer, with a tablet and a phone to hand.

## A. Before the day (on TEST)

- [ ] Paste the latest `Setup.gs` and `Api.gs` into the **TEST** script, publish a new version of the same
      deployment, run **Repair / extend workbook structure**.
- [ ] The test site shows **1.31.0** (tap "new version available" if it appears).
- [ ] Walk through each part with two people (a User and the Owner), on a real tablet **and** a phone:
  - [ ] **Home:** each level sees the right buttons (Trainee: H&S only; User: H&S and their ticked sections;
        Admin; Owner). **No Time Sheets button anywhere**, and no Time Sheets entry in Help.
  - [ ] **H&S forms:** near-miss, observation, new hazard, accident (print view too). The S.O.P's and Videos
        buttons are hidden.
  - [ ] **Hazard Register:** the key under the search box reads Low 1–4 · Medium 5–9 · High 10+; cards read e.g.
        "Risk: High → Medium with controls"; tapping one shows "Without controls: 12 (High)" and
        "With controls: 6 (Medium)". Approve a new hazard as Admin.
  - [ ] **Policies:** open one and mark it read.
  - [ ] **H&S Reports (Admin/Owner):** Open, New, In progress and Closed sections; the **N to check** badge on
        the home screen and H&S menu; accident **page 2** (save, a refused close, sign off, reopen);
        **Mark as reviewed** on a near-miss; **Meeting minutes** (add, edit, remove).
  - [ ] **Visitor:** video, sign-in, visitor menu, hazards, the two visitor policies.
  - [ ] **Mites and Plant Health:** a sample with leaves and photos, complete it, results and reports, the export
        email. Quickly double-tap **Continue**, **Next leaf** and **Save plant check**: each saves once.
  - [ ] **Offline:** with wifi off, save a sample, a leaf and an H&S report; turn wifi on; all upload once.
  - [ ] **Needs Attention** shows an accident report left open for over 4 weeks (change its ReportedAt in the
        sheet to test).
  - [ ] **Time Sheets is really gone:** opening `#/timesheets` shows the home screen; the Hop Farm menu has no
        "Create Excel link" item. (The TEST workbook may still have old Timesheets/Leave tabs from earlier
        testing; that is harmless. What matters is that Repair does not create them on LIVE, step C4.)
- [ ] The test emails arrived (e.g. an accident report with the body picture and the marks in words) and read
      as expected.
- [ ] Everything in section B is decided, or knowingly left for later.

## B. Things to decide or check first

- [ ] **Netlify credits:** the release is **one** production deploy (the merge to `main`). Keep a few credits
      spare in case a quick fix is needed. Do not merge twice.
- [ ] **Policy titles:** Drugs and Alcohol (heading in the document vs list name), and read the other 13 in the
      app once.
- [ ] **Hazard review dates:** put Jason's updated dates in `LastUpdate` / `NextReview` in the **Hazards** tab
      (they are still the old ones, so every hazard shows "Review overdue").
- [ ] **Hazard ratings:** the app now colours each hazard from its rating number (Low 1–4, Medium 5–9,
      High 10+), not from the RiskColour columns. They agree for all 36 seeded hazards; if anyone edits a
      rating by hand, check the number is right.
- [ ] **Richard's address** added to the `HsNoticeEmails` setting.
- [ ] **Vimeo:** the induction video's privacy allows embedding on `nelsonlakeshops.netlify.app`.
- [ ] **Trainees:** Trainees see Health & Safety only. Before the release, change anyone who is a Trainee but
      does Mite Monitoring to User (Manage Users).
- [ ] **Who is Owner:** the Owner manages users and tablets. Check the right person has that level.
- [ ] **H&S sign-off people:** who is the General Manager, and the Health & Safety Manager (Ewan Morrell), for
      the `HsGeneralManager` and `HsSafetyManager` settings (login email or full name). Until they are set,
      any Admin can sign off and any Owner can reopen.
- [ ] **Jason's open question:** whether major-injury near-misses need General Manager sign-off (not built;
      fine to leave for later).

## C. The release (server first)

1. [ ] **Back up now** (Hop Farm menu) in the live sheet, so there is a fresh copy.
2. [ ] Paste the latest `Setup.gs` and `Api.gs` into the **LIVE** Apps Script (the one in the live
       **Hop Farm Data** sheet). Save.
3. [ ] **Deploy → Manage deployments → ✎ → New version** on the **same** live deployment (the web address must
       not change).
4. [ ] Reload the live sheet, run **Hop Farm → Repair / extend workbook structure**. In Users & Setup it adds:
       Visitors, HsReports, Hazards (36 seeded), Policies (14 seeded), PolicyReads and HsMeetings tabs, and the
       new Settings rows. **Check that no Timesheets, TimesheetShifts, TimesheetTasks or LeaveRequests tab
       appeared**, and that Settings has no Timesheet, Leave, Fortnight or PublicHolidays rows.
5. [ ] In the **Settings** tab (Users & Setup) set:
   - [ ] `HsReportEmails` (default admin@nelsonlakeshops.nz) and `HsNoticeEmails` (default Jason; add Richard)
   - [ ] `ExportEmails` (blank = growing@ and jason@)
   - [ ] `AllowAnonymousReports` (TRUE or FALSE; default FALSE)
   - [ ] `HsGeneralManager` and `HsSafetyManager`
6. [ ] **Hop Farm → Send me a test email** arrives; **Turn on weekly backup** is still on.
7. [ ] **Merge the app:** open a pull request **`develop` → `main`** on GitHub, check it shows 1.31.0 and no
       Time Sheets files (`app/js/timesheets.js`, `app/js/leave.js` should not be in it), and merge it. That is
       the one Netlify production deploy. Wait about a minute.
8. [ ] On a tablet: open the live app; the **"new version available"** bar appears; tap it. The version shown
       should be **1.31.0**, and the orange TEST bar is **not** showing.

## D. Right after (smoke test on LIVE)

Use your own sign-in. Anything you add is real data and may email real people, so keep it small.

- [ ] Sign-in works for a worker (tap their name) and for you (username and code).
- [ ] Each tablet: after the update, the badge says **All synced** (anything saved before the update uploads).
- [ ] Mite Monitoring: open an existing sample and its results; **do not** create test samples.
- [ ] H&S → Hazard Register shows the Low / Medium / High key and lines; Policies open. (Don't send a test
      report: it emails admin@. Ask someone to send a genuine one next time.)
- [ ] There is **no** Time Sheets button, and the live workbook has no Timesheets or Leave tabs.
- [ ] On the Sync screen, tap **Sync now** twice quickly: it runs once.
- [ ] Offline: turn the tablet's wifi off, open the app and an H&S form, turn wifi back on: it opened quickly
      and nothing is stuck waiting.

## E. If something goes wrong

- **App problem:** Netlify → **Deploys** → the previous production deploy (1.7.8) → **Publish deploy**. Tablets
  go back on their next refresh. The server stays on the new code, which is fine for the old app.
- **Server problem:** Apps Script → **Deploy → Manage deployments → ✎ → Version** and pick the previous
  version. Do this only once the old app is back too, since the new app needs the new server.
- **Sheets:** the new tabs only add data; nothing existing is removed or renamed. Restore from the backup made
  in step C1 only as a last resort.
- Records waiting on a tablet are kept through updates and upload when it next syncs.

## F. Afterwards

- [ ] Tell the workers what is new: the home screen buttons, H&S forms, Policies, the Hazard Register's
      Low / Medium / High, and that visitors now sign in on the tablet.
- [ ] Update `docs/branches.md`: `main` now holds the redesign; start new work and hotfixes from `main`.
- [ ] Delete the old remote branches `home-redesign` and `claude/gallant-davinci-z71yj9` on GitHub.
- [ ] Watch **Needs Attention** for the first week for open accident reports and any data problems.
- [ ] When Time Sheets is ready: merge `develop` into `feature/timesheets`, test it on TEST, and write its own
      release checklist (it needs its tabs, Settings rows and the Excel link set up on LIVE).
