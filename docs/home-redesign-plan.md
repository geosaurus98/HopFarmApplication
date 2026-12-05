# Plan: new home screens, Health & Safety, Time Sheets

Status: **plan agreed in outline, nothing built yet.** Work happens on the
`home-redesign` branch (off `develop`), tried on TEST, merged into `develop`
when each step passes.

## 1. Decisions so far

| Question | Answer |
|---|---|
| Trainee access | **Health & Safety Reporting only** (no Mite Monitoring). |
| Admin and User management | **Owner only.** Admins no longer manage users. |
| Visitors | Sign in without a code. Name, company and time in are logged. Not logged out for now. |
| H&S forms | Email sent straight away when a form is submitted. Field lists to follow from Jason. |
| Videos | Hosted on YouTube or Vimeo; the app links to them. |
| Policies and S.O.P's | Read only, probably PDFs. |
| Time Sheets | Design received (section 4). |

## 2. Levels and what each sees

| Level | Sees |
|---|---|
| Visitor | Visitor menu: Induction Video, Hazard Register |
| Trainee | H&S Reporting |
| User | H&S Reporting, Main Menu, Time Sheets |
| Admin | as User, plus Reports |
| Owner | everything, plus the Users menu |

Change from today: Trainee loses Mite Monitoring, and Admin loses the Users menu.
Existing Trainees will be told about this before release.

## 3. Steps

1. **Home screens (1.9.0).** Sign-in layout with **New User**, **Visitor** and
   **Owner** buttons and a names dropdown; colour-coded Main Menu (Time Sheets
   blue, H&S pink, Mite Monitoring dark green, Plant Health light green); the
   new access rules on both the app and the server; the H&S and Visitor menus
   with their buttons in place.
2. **Health & Safety.** Near-miss, Accident, Safety Observation and New Hazard
   forms (offline, synced like mite samples, emailed straight away); Hazard
   Register (read only list); Policies and S.O.P's (PDF links); Videos (YouTube
   or Vimeo links); visitor log.
3. **Time Sheets** (section 4).
4. **Release.** One merge into `main` so it costs one Netlify deploy.
   1.7.3 and 1.8.0 go out in the same release unless released earlier.

## 4. Time Sheets design (from Jason's spreadsheet)

One sheet per employee, one row per day.

- **Day:** start time, finish time, lunch break (hh:mm), worked hours
  (finish − start − break), leave option (e.g. Annual Leave).
- **Time allocation:** up to three lines per day, each with **task**, **block**
  and **time** (hh:mm). Examples: Cleaning / Smoko Room, Weed Spraying / G1,
  Administration / All.
- **Checks (the ERRORS column):**
  - *Allocation short*: worked hours not fully allocated to tasks.
  - *Break time?*: a worked day with no lunch break entered.
- Weekly total at the foot (35.50 hrs in the example).

Open questions are in section 5.

## 5. Still needed

- Timesheet:
  - What are the task and block lists? Blocks could reuse the mite blocks plus
    places like Smoko Room, All.
  - Is three tasks per day a limit, or should it grow as needed?
  - Who sees and approves timesheets, and what does the Admin report show?
  - Is the week fixed (Mon–Sun, 14 days shown, so fortnightly)?
  - Does the leave list include sick, public holiday, unpaid?
- H&S: the form fields, who gets the emails, whether photos can be attached.
- Visitor: what the visitor logs (name, company, who they're visiting?).
- Hazard Register and Policies: where the PDFs live (Drive folder?).
- Induction video link.
