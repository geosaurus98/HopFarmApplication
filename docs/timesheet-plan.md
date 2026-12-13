# Plan: Time Sheets

Status: **daily timesheet built in 1.20.0** (fortnight view, day entry with split and past-midnight shifts, leave, tasks, comments, warnings, edit flags, late-entry reasons, offline saving, admins can view anyone). The Excel CSV address (`?excel=…&key=…`, made from the Hop Farm menu) is built too, see release-process.md. Not yet built: the email of saved days, a Needs Attention line for late entries, and Leave Application. Original plan: Built from Jason's *Apps.xlsx* (Timesheet
sheet) and his answers of Dec 2026.

## 1. Decisions so far

| Topic | Decision |
|---|---|
| Approval | **Not in the app.** The Google Sheet data is pulled into Excel and the timecards are done there. A "can approve" column can be added later if wanted. |
| Saving | Each day goes in **as it's saved**. There is no "submit fortnight" button. |
| Editing | Days stay editable; **edits are flagged** so whoever uses the data in Excel can see them. |
| Cut-off | Editable until **8am Monday** after the fortnight ends. After that a change is a **request**, with a reason. |
| Back-filling | Any day of the current fortnight can be filled in. For a **past** fortnight: fill in a normal timecard plus a **reason it was missed**. |
| Long and odd shifts | Shifts such as 7am–6pm and **7pm–4am** (past midnight) and **split shifts** (e.g. 5 hours in the morning, 5 in the evening) must be possible. |
| Fortnight | 14 days, starting Monday (the first start date is set after testing). |
| Email | When something is saved, a CSV goes to **admin@nelsonlakeshops.nz** (the address in Jason's workbook). Exact trigger to confirm, see section 6. |

## 2. The screens

- **Time Sheets menu:** *Daily Timesheet* and *Leave Application* (see
  [leave-plan.md](leave-plan.md)).
- **Daily Timesheet, fortnight view:** 14 rows (Mon–Sun, twice) showing, for each
  day, the times, break, worked hours, any leave and any warning, and the total
  at the foot. Tap a day to enter or edit it. Days that have been edited show a
  flag.
- **Enter a day:**
  - one or more **shifts**: start, finish, break;
  - **leave** instead of times (type, whole or half day);
  - **task lines**, as many as needed: task, block, time.
- **Warnings (same rules as Jason's spreadsheet):**
  - "Break Time?" for a shift over 6 hours with no break;
  - "Allocation Short X hrs" when the task times add up to less than worked hours;
  - "Over Allocated X hrs" when they add up to more. X is rounded to a quarter hour.
  - Warnings stop being a surprise by showing while typing, but they don't block saving.
- **Lists:** tasks, blocks and places, and leave types are set by the owner, not
  fixed in the code (the lists are already in
  [home-redesign-plan.md](home-redesign-plan.md)).

## 3. Shifts that cross midnight or are split

- A shift **belongs to the day it starts**. If the finish is earlier than the
  start (7pm to 4am), the finish is the next morning, and the hours are worked
  out that way (9 hours).
- A day can have **more than one shift** (a split shift). Worked hours are the
  total of all shifts. A break is entered per shift; the "no break over 6 hours"
  warning is checked per shift.
- The task lines for the day are checked against the total worked hours.
- Time lists run through all 24 hours in 15-minute steps, not just 6:30 to 23:45
  as in the spreadsheet.

## 4. Editing and late entries

| When | What happens |
|---|---|
| Before the cut-off (8am Monday after the fortnight) | The person can add, edit and fix any day. An edit is **flagged** only if it's made on a **different day** from when the entry was first saved (fixing it the same day isn't flagged). The flag says edited, when and how many times, and the before and after are written to the AuditLog. |
| After the cut-off | The person fills in the normal timecard and a **reason**. The day is marked **Late entry** or **Change requested** with the reason, the original values kept, and it appears in Needs Attention. Someone then accepts or ignores it **in Excel**, since approval isn't in the app. |

## 5. Data (for the Google Sheet and Excel)

One flat table per tab with no merged cells, so Excel can read it directly.

- **Timesheets**: one row per person per day. Person, date, leave type, leave
  days (0.5 or 1), worked hours, allocated hours, warning text, **flags** (edited,
  edit count, last edited, late entry, reason), created and updated times.
- **TimesheetShifts**: one row per **shift**. Person, date, shift number, start,
  finish, break, hours. Because shifts are separate rows rather than fixed
  columns, a **third (or fourth) shift costs nothing extra**: the screen just lets
  people add another one. Two is the normal case.
- **TimesheetTasks**: one row per task line. Person, date, line number, task,
  block, time.
- **AuditLog** (existing): before → after of every edit.

The fortnight start date, the cut-off (8am Monday) and the lists live in a
**Settings** tab the owner can change. Timesheet data is private to the person and
to admins and owners.

## 6. Getting the data into Excel

Not decided yet. The options Jason listed, with how they fit this app:

| Method | Fits? |
|---|---|
| **Power Query (CSV)** | **Recommended to start.** Excel refreshes from a web address. One way (sheet to Excel) is exactly what's needed, as the timecards are done in Excel. Easy. |
| Google Sheets API + VBA, Power Automate, Python | Only worth it if Excel needs to **write back** to the sheet. Not needed to begin with. |
| Apps Script + API | Already how the app works, so this is the natural way to give Excel a private CSV address. |
| Custom backend | Far more than needed. |

My suggestion: a **CSV address served by the existing Apps Script** with a long
secret key in the address, one for each table, which Power Query reads. It avoids
publishing the whole sheet on the web and needs no extra service. Excel would
refresh it on demand or on a schedule. The data is still in the Google Sheet, so
nothing is lost if Excel changes. An emailed CSV can be added later if wanted.

### Excel for Windows is confirmed

The people doing the timecards use **Excel for Windows**, where Power Query works
fully (automatic refresh, scheduled refresh when the file is open, and reading a
web address with a key).

### One-way or two-way?

Power Query only **reads** from the sheet into Excel. That is enough if nothing needs
to go back. Things that might need to come back:

1. **Finalised fortnights** (so the app can lock them).
2. **Late-change requests:** accepted or declined, so the employee can see.
3. **Corrected hours** from payroll.

If none are needed, one-way is enough and is the starting point. If any are, the
suggestion is for payroll to set a **status** in the Google Sheet (or on an admin
screen in the app) and for Power Query to read that status too, rather than writing
from Excel back into Google (which needs VBA, Power Automate or a secured Apps
Script address, and lets the two copies drift apart). Writing back from Excel is
only worth it if payroll must do all their work inside Excel.

## 7. Questions still open

1. **Does anything need to go back from Excel** to the sheet or app (locking a fortnight, accepting late changes, corrected hours)? If not, Power Query one-way is enough.
2. **Who can see everyone's timesheets in the app:** Admins and Owners, or only the
   Owner?
3. **Public holidays worked and night shifts:** does the app need to mark these, or
   does payroll sort it out in Excel?
4. **Leave on a timesheet day:** a half day of leave plus a half day of work should
   be possible. Confirm.
5. **Fatigue warning (optional):** the Stress and Fatigue Policy suggests warning about a very long day or too little rest between shifts. Wanted, and at what limits?

## Jason's answers of 8 Dec 2026

- **Take-up:** about **50% for a while**; the rest stay on paper or the manual
  spreadsheet. So the Excel step has to work with a mix of app data and manual
  timesheets.
- **One-way only:** Excel reads the sheet automatically. Nothing is written back; keep
  it simple.
- **Leave balances:** not now ("it would start getting very complex").
- **Who sees everyone's timesheets:** **all Admins** (and Owners).
- **Public holidays:** entered by hand. Jason added a **comment above the Date column**
  in his spreadsheet, so each day gets a free-text **comment** field.
- **Night shifts:** no special marking (payroll handles it).
- **Fatigue warning:** **not wanted** for now.

Still to decide: whether the comment is per day or per task line (suggest per day),
and how the Excel step will merge app timesheets with the manual ones.
