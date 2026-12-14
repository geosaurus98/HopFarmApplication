# Plan: Leave requests

Status: **built in 1.21.0** (request form, working-day count with public holidays and half days, My leave, owner approval, emails, offline queue, approved leave shown on the fortnight view). Not built: leave balances, Excel export of leave, a printable view like the paper form. Original plan: Based on the paper *Leave Application*
form (version 1, 27/03/2023). Sits under Time Sheets.

## What the form becomes

| On the form | In the app |
|---|---|
| Name, date of application | Filled in from who is signed in and today. |
| Type of leave | Dropdown. Paper form: Annual, Leave – No Pay, Sick. Timesheet also has Alternative, Stat Holiday, Other. |
| First and last day | Date pickers (public holidays marked, replacing the printed calendars). |
| Number of working days | Worked out (skips weekends and public holidays); can be corrected. |
| Return to work | Worked out as the next working day. |
| Approval and date | An approver approves or declines, with a note. Date is stamped. |
| Days accrued / requested / remaining | Approver types days accrued (the app can't see payroll); requested comes from the request; remaining is worked out. |

## People and screens

- **Employee (User and above):** *Request leave*; *My leave* lists every request
  with status **Pending, Approved, Declined or Cancelled**, dates, working days,
  who decided and when, and the approver's note. Can cancel a pending request.
- **Approver (a few named people, a tick per person set by the owner):**
  *Waiting for approval* (with a badge on the home tile), approve or decline,
  *All requests* (filter by person, type, status, year), Excel export.
- **Time Sheets link:** approved leave fills the leave column on those days.

## Data

New **LeaveRequests** tab in the Users & Setup sheet: person, application date,
type, first and last day, working days, return date, status, decided by and
when, approver's note, days accrued, days remaining. Uses the offline queue like
other forms; the server only lets approvers change a status. Public holidays are
an owner-edited list by year (includes the Nelson Anniversary).

## Phases

1. Request form, date picker with holidays, working-day calculation, *My leave*
   with status, tab and server checks.
2. Approvals: approver list, approve or decline, email to the approver on a new
   request; status shown in the app (many workers have no email).
3. Timesheet link, Excel export, printable view that looks like the paper form.

Built on TEST first; released together with Time Sheets in one deploy.

## From Jason's workbook

- The Timesheet menu has **Daily Timesheet** and **Leave Application** side by side.
- Results are to be **emailed as a CSV to admin@nelsonlakeshops.nz when submitted**,
  so a submitted leave request emails that address, as well as showing as Pending
  in the app.

## Answers received (Dec 2026)

| Question | Answer |
|---|---|
| Who approves | **The owner.** |
| Half days | **Yes**, half days are allowed. |
| Accrued balance | **Not decided yet.** Leave the accrued/remaining boxes out for now. |
| 2026–27 public holidays | **Yes**, load them. |
| Withdraw an approved request | **Yes**, the employee can do it themselves. |
| Apply after the fact (e.g. sick days) | **Yes.** |
| Emails | New requests go to admin@nelsonlakeshops.nz. |

What that changes:
- **Approval** goes to the Owner level only, so no separate "can approve" column is needed.
- **Half days** mean the first and last day can each be a half day, and the
  working-day count moves in steps of 0.5.
- **Withdrawing** an approved request is by the employee, and the owner is told.
- **After-the-fact leave** is allowed, so past dates can be chosen; sick leave
  taken already is marked as such.
- The approval screen has no accrued or remaining days until that's decided.
  It can be added later without changing the rest.

## Questions still open

1. ~~Does the person get an email when it's decided?~~ **Skip for now** (Jason: keep it simple). They see the status under *My leave*. A badge on the Leave button for pending or decided leave can be added later if wanted.
2. Does the owner get an email when someone **withdraws** an approved request?
3. Should past-dated requests (sick days already taken) need approval, or are
   they just recorded?
4. How long do old requests stay visible: always, or by year?
5. The first and last day of leave: is it **a half day at the start or end only**,
   or also a half day in the middle?

## Jason's answers of 8 Dec 2026

- **Past-dated leave** (such as sick days already taken) **needs approval**.
- **History:** people see their **last 12 months** of requests.
- **Half days** only at the **start or end** of a leave period, not in the middle.
- **Leave balances** aren't wanted for now.
- Approver is the **Owner** (earlier answer). The email to the person when decided is
  skipped.

All the leave questions are now answered.
