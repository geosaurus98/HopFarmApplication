# Plan: new home screens, Health & Safety, Time Sheets

Status: **plan agreed in outline, nothing built yet.** Work happens on the
`home-redesign` branch (off `develop`), tried on TEST, merged into `develop`
when each step passes.

## 1. Decisions so far

*Later answers (Dec 2026): leave goes to the Owner for approval; timesheet
approval stays out of the app (done in Excel); the export and H&S addresses are
`.nz`; the visitor wording and reasons are fine for now; existing Trainees are
fine to lose Mite Monitoring.*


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

### Lists (from the current timesheet)

All three lists are **settings the Owner can edit**, not fixed in the code.

- **Tasks (22):** Administration, Cleaning, Cultivating, Fertilising (foliar,
  solid, fertigation), Harvest - Drying/Baling, Harvest - Field, Harvest -
  Picker, Mowing & Slashing (maintenance), Pest Control, R&M (Buildings), R&M
  (Fences/Gardens), R&M (Picking Shed), R&M (Plant & Machinery), Stringing,
  Tailing/Cutting, Vine Training, Weed Spraying, Development - Fences / Ground
  prep / Irrigation / Nursery/Planting / Posts & Wires.
- **Blocks / places:** All, the hop blocks (A1 to N4), YUZU, UME, Nursery,
  Other, and places: Smoko Room, Mole Lodge, Kailoura Units, Offices,
  Workshop, Picker 1 and 2, Kiln 1 and 2, Energy Shed 1 and 2, Pump Shed,
  13A/13B/13C/17 Mole Road, Base Hut, REM Woolshed.
- **Leave:** Annual Leave, Alternative Leave, Sick Leave, Stat Holiday, Leave
  Without Pay, Other.
- The sheet also lists varieties (Cascade, Motueka, Nelson Sauvin, Paradisi,
  Rakau, Riwaka, Southern Cross, Comet, SBH-02, SBH-04, Trial, Ume, Yuzu,
  Other). These belong to the block list and aren't needed for timesheets.

### How it works in the app

- **Enter per day.** A person opens a day, enters start, finish, break and
  leave, then adds task lines (task, block, time) with no fixed limit.
- **See what's entered.** A fortnight view shows each day's hours, any
  allocation or break warning, and the fortnight total, so people can check
  and correct earlier days.
- **Fortnightly.** The period is 14 days; the start date is a setting.
- **Approvers.** A few named people, set in a setting (not tied to Admin).
  They see everyone's timesheets, approve or return them, and export.
- Works offline and syncs, like mite samples.

Open questions are in section 5.

## 4a. Answers received

- Fortnight starts on **Monday**; the date is set after testing.
- Payroll export: a basic table is enough for now. Editing data in Google Sheets
  or connecting to Excel comes later.
- H&S emails go to Admin@nelsonlakeshops. The workbook gives the address as **admin@nelsonlakeshops.nz**.
- Visitor log: **name, date/time, reason, optional comment**.
- Induction video: https://youtu.be/0Gqb6gp6BmI
- Still to come from Jason: H&S form fields and the PDF locations.

## 4b. Progress

- **Step 1 (1.9.0) built on this branch:** new log-in screen (New User, Visitor,
  names dropdown, Admin or Owner), colour-coded Main Menu, the new levels
  (Trainee: H&S only; User: H&S, Time Sheets and ticked sections), H&S and
  Visitor menus, placeholder pages.

- **1.10.0:** Visitor flow: Visitor → induction video (step 1) → sign in with
  name, reason, optional comment and a tick accepting the risk (step 2) →
  visitor menu (Hazard Register). Saved in a **Visitors** tab; works offline
  and uploads when the tablet is online.

## 4c. Existing paper H&S documents (from Jason's contact sheet)

The sheet shows the farm's current paper documents. It is too small to read the
fields, so each one needs sending on its own (Word or PDF) before building.
What it shows:

- **Four forms:** Near Miss Report, Accident Report, Safety Observation and
  Hazard Reporting Form. These become the four H&S forms.
- **Risk rating pages** (red, amber, green tables). Likely the matrix used to
  rate a hazard; the Hazard Register would show the same colours.
- **About twenty pages of policies and procedures** in the farm's standard
  layout. These become **Policies** and **S.O.P's** (read only).

How each would work:

| Item | Plan |
|---|---|
| Near-miss, Accident, Safety Observation forms | Same questions as the paper form, filled in on the tablet; works offline; emailed straight away to the H&S address; kept in a tab so they can be listed and exported. |
| New Hazard Form | Same, plus the risk rating. Goes to an approver before it appears on the Hazard Register (to confirm). |
| Hazard Register | Read-only list, colour-coded by rating, newest first. Also shown to visitors. |
| Policies, S.O.P's | A list of PDFs, one tab in the sheet (title, group, link). Open in the app. Reading offline needs the PDFs kept on the tablet. Hosting them on Google Drive costs no Netlify deploys. |
| Videos | List of YouTube or Vimeo links, same tab idea. |

The four paper forms have now arrived; their questions are written up in
[hs-forms-spec.md](hs-forms-spec.md).

Questions: Which documents are policies and which are S.O.P's? Who approves a new hazard? Are PDFs kept on Drive (easy to
replace) or inside the app (work offline, but each change is a deploy)?

## 4d. From Jason's workbook (*Apps.xlsx*, Dec 2026)

**Menus**
- Timesheet menu has two buttons: **Daily Timesheet** and **Leave Application**.
- H&S menu: the four forms, Hazard Register, **14 Policies buttons** (names still
  to come), and Videos ("links here to various SOP videos").
- Visitor menu: Induction Video and Hazard Register (same register as in H&S).
- **"Results to be emailed to admin@nelsonlakeshops.nz as a csv when submitted."**
  This is the address (`.nz`). It's written beside the Timesheet menu, so I take it
  to mean timesheets and leave applications at least; to confirm whether it also
  covers the H&S forms.

**Timesheet rules, as in his spreadsheet**
- Fortnight starts **Monday 7 Dec 2026** and runs 14 days, with a total at the foot.
- Start and finish times are picked from **15-minute steps**; breaks from 15-minute
  steps up to 6 h 45; each task's time from 15-minute steps up to 12 h.
- **Worked hours** = finish − start − break (blank when there's no finish time).
- Up to three task lines per day, each: task, block (from the same list, which
  includes places such as Smoko Room), time.
- **Checks shown in the ERRORS column:**
  - "Break Time?" when worked hours are over 6 and no break was entered;
  - "Allocation Short X hrs" when the task times add up to less than worked hours;
  - "Over Allocated X hrs" when they add up to more. X is rounded to a quarter hour.
- A day with a leave type and no times counts as leave (e.g. Annual Leave).
- Leave types: Annual, Alternative, Sick, Stat Holiday, Leave Without Pay, Other.

## 4e. Settings the owner can change (not fixed in the code)

A **Settings** tab, edited by the Owner (in the sheet first, in the app later).

| Setting | Used for |
|---|---|
| Export email addresses | Weekly exports (menu item already built; defaults to be changed to `.nz`) |
| H&S report addresses | admin@nelsonlakeshops.nz, with Jason and Richard as notice |
| Email the person who reported | Off for now |
| Allow anonymous reports | Near-miss and observation forms (true or false) |
| H&S people emailed | admin@nelsonlakeshops.nz, Jason, Richard |
| Hazard approvers | Admin, Jason and Richard (any one approves) |
| Timesheet lists | Tasks, blocks and places, leave types |
| Policies list | Title, group, version, date, link ([policies-plan.md](policies-plan.md)) |
| Fortnight start date, edit cut-off | Time Sheets |
| Public holidays | Leave and Time Sheets |

## 4f. Revised order of work

1. **Done (1.9.0, 1.10.0):** home screens, levels, visitor flow.
2. **Small fix:** change the default export addresses from `.com` to `.nz`
   (growing@ and jason@; the menu item can already change them).
3. **Settings tab** (the table above).
4. **H&S:** the four forms, photos, emails, the hazard approval, the register
   ([hs-forms-spec.md](hs-forms-spec.md)).
5. **Time Sheets** ([timesheet-plan.md](timesheet-plan.md)), then **Leave**
   ([leave-plan.md](leave-plan.md)); both sit under the Time Sheets menu.
6. **Release** to the live app in one go (one Netlify deploy).

## 5. Still needed

- Timesheet:
  - Should approved days lock so they can't be edited?
  - Fortnight start date, and which day pay runs close on.
  - Export format for payroll (same as the Excel layout?).
- H&S: the form fields, who gets the emails, whether photos can be attached.
- Visitor: what the visitor logs (name, company, who they're visiting?).
- Hazard Register and Policies: where the PDFs live (Drive folder?).
- Induction video link.

## 4g. Jason's answers of 8 Dec 2026

The detail is in each plan file. In short:

- **Policy files:** sent by Jason (not yet in this project).
- **Risk rating 5 is amber** (green to 4, amber 5 to 9, red 10 and over).
- **Hazard review dates:** Jason is reviewing them on 9 Dec and will send the updated
  register, so the import waits for it.
- **Sign-off people:** the General Manager and **Ewan Morrell** (Health & Safety
  Manager), as named people, set in Settings.
- **Accident report in the app:** page 1 in full, plus only the *Immediate actions*
  box from page 2. The rest of page 2 is done in the office on paper; a printout is
  filed. So the app needs a **print view** that looks like the paper form.
- **Timesheets:** take-up will be about 50% for a while, with the rest staying manual.
  One-way to Excel only. No leave balances for now. No fatigue warning. Admins all see
  everyone's timesheets. Public holidays are entered by hand; a per-day **comment** is
  added.
- **Leave:** past-dated leave needs approval; people see the last 12 months; half
  days only at the start or end.
- **Policies:** online only; the app records who has read each policy and when, and
  asks again when a policy changes; visitors see only the Hunting and Near Miss
  reporting policies.
- **Videos:** only the induction video, now a **Vimeo** link.
- **Not wanted:** first aiders list, sickness register, PPE lookup (all kept
  elsewhere), the fatigue warning, and leave balances.

## 4h. Answers of 9 Dec 2026

Policy files live in the nlh.monitoring Google Drive; Vimeo replaces YouTube as the
induction video; no injured-person contact number; meeting minutes admin-only for now;
all users read all policies (unread badge); mixed paper/app timesheets are merged by
manual entry. Details in `hs-forms-spec.md` section 12 and `policies-plan.md`.
