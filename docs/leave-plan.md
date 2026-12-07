# Plan: Leave requests

Status: **plan only. Nothing is built.** Based on the paper *Leave Application*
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

## Questions

1. Who approves (one person or several; does the owner)?
2. Offer all six leave types (so approved leave can feed the timesheet)?
3. Half days or hours, or whole days only?
4. Approver types accrued days each time, or the app keeps a running balance?
5. Load the 2026–27 public holidays, and is the Nelson Anniversary right for everyone?
6. New requests go to admin@nelsonlakeshops.nz (from the workbook): is that right, and do we email the person when it's decided?
7. Can an employee withdraw an approved request, or only an approver?
8. Can people apply after the fact (e.g. sick days already taken)?
9. How long do old requests stay visible?
