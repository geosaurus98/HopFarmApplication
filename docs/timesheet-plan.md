# Plan: Time Sheets

Status: **plan only, nothing built.** Built from Jason's *Apps.xlsx* (Timesheet
sheet) and his answers of Dec 2026.

## 1. Decisions so far

| Topic | Decision |
|---|---|
| Approval | **Not in the app.** The Google Sheet data is pulled into Excel and the timecards are done there. A "can approve" column can be added later if wanted. |
| Saving | Each day goes in **as it's saved**. There is no "submit fortnight" button. |
| Editing | Days stay editable; **edits are flagged** so whoever uses the data in Excel can see them. |
| Cut-off | Editable until **midnight Sunday** (end of the fortnight), or possibly 8am Monday (to confirm). After that a change is a **request**, with a reason. |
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
| Before the cut-off (end of the fortnight) | The person can add, edit and fix any day. Every edit after the first save is **flagged** (edited, when, how many times) and the before and after are written to the AuditLog. |
| After the cut-off | The person fills in the normal timecard and a **reason**. The day is marked **Late entry** or **Change requested** with the reason, the original values kept, and it appears in Needs Attention. Someone then accepts or ignores it **in Excel**, since approval isn't in the app. |

## 5. Data (for the Google Sheet and Excel)

Designed so Excel can read it straight in (for example Power Query on the
published sheet), one flat table per tab with no merged cells.

- **Timesheets**: one row per person per day. Person, date, leave type, leave
  days (0.5 or 1), shift 1 start/finish/break, shift 2 start/finish/break, worked
  hours, allocated hours, warning text, **flags** (edited, edit count, last edited,
  late entry, reason), created and updated times.
- **TimesheetTasks**: one row per task line. Person, date, line number, task,
  block, time.
- **AuditLog** (existing): before → after of every edit.

The fortnight start date, the cut-off time and the lists live in a **Settings**
tab the owner can change. Timesheet data is private to the person and to admins
and owners.

## 6. Questions still open

1. **Cut-off:** midnight Sunday, or 8am Monday?
2. **Flagging edits:** should *every* edit after the first save be flagged, or
   only edits made after the day it was first saved (so fixing a typo that evening
   isn't flagged)? I'd suggest not flagging edits on the same day.
3. **Split shifts:** are two shifts a day enough, or can there be three or more?
4. **How will Excel read the data?** Power Query pointing at the sheet, a file
   emailed on each save, or a weekly export? That decides how the CSV email works.
5. **When is the CSV emailed?** Each time a day is saved (a lot of emails), or one
   per person at the end of the fortnight (needs a trigger, though you didn't want
   a submit button)? I'd suggest a **weekly or end-of-fortnight automatic CSV** of
   everyone, rather than an email per save.
6. **Who can see everyone's timesheets in the app?** Admins and owners, or only
   the owner?
7. **Public holidays worked, and night shifts:** does anything in the app need to
   mark these, or does payroll sort it out in Excel?
8. **Leave on a timesheet day:** whole or half days (half days are allowed), with
   the leave type from the list?
