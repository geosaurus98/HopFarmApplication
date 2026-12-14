# Health & Safety forms: what the paper forms ask

Status: **near-miss, safety observation, new hazard (1.12.0) and accident forms with an admin reports list and print view (1.13.0), and the Hazard Register with admin approval of new hazards (1.15.0) are built; accident page 2 (review, actions table, sign-off, close) built in 1.25.0; photos are still a plan.** Written from Jason's four paper forms
(Near Miss Report; Near-miss/Accident/Incident Report v5, 06/09/2023; Safety
Observation; Hazard Reporting Form). Each becomes a screen in the H&S menu that
works offline and emails straight away.

## How the paper forms map to the menu buttons

| Menu button | Paper form | Notes |
|---|---|---|
| Near-miss Form | Near Miss Report (one-page card) | Quick report. Anyone can fill it in. |
| Accident Form | Near-miss/Accident/Incident Report (2 pages) | Page 1 by the person; page 2 by a supervisor, H&S or the general manager. |
| Safety Observation Form | Safety Observation | Records good behaviour. |
| New Hazard Form | Hazard Reporting Form | Rated by likelihood and consequence. |
| Hazard Register | The red, amber and green risk pages | Read only; the same register visitors see. |

## 1. Near-miss form (short card)

- **What to do now** (pick one): Stop work and report immediately; Use caution and report; Carry on working and report.
- **Type** (tick any): Unsafe conditions; Unsafe act; Unsafe equipment; Unsafe use of equipment.
- What happened, or could have happened? (text)
- What did you do to prevent it happening again? (text)
- Date and location. Reported by is **optional**, so there should be an "anonymous" choice rather than always filling in the signed-in name.

## 2. Accident / incident report

**Page 1: the person reporting**
- Notice at the top: report within 24 hours; for a major injury or emergency call 111, then contact Jason (his number is on the paper form).
- Person(s) involved; contact number(s).
- Who: Employee, Casual worker, Contractor, Visitor, Other.
- Date, time, site, location.
- Describe what happened.
- **Severity:** No harm, First aid, Minor injury, Major injury.
- **Treatment:** Nil, First aid, Medical attention, Emergency services.
- Brief description of treatment and where on the body (front and back body diagram, tap to mark), and by whom.
- **Contributing factors** (tick all that apply):
  - *Immediate causes:* inadequate guarding; fatigue; defective tools or equipment; hazardous arrangements; unsafe conditions; unsafe design; poor housekeeping; environmental conditions.
  - *Substandard acts:* operating without authority; overloading equipment; disabling safety devices; using unsafe equipment; not using supplied PPE; not using lockout/isolation; unsafe positioning; unsafe act, distraction or horseplay.

**Page 2: supervisor, H&S or general manager (Admin or Owner in the app)**
- Has a new significant risk been identified? Yes/No (if yes: formal investigation, a Risk Identification Form with controls, and add to the Risk Register).
- Immediate actions required to prevent it happening again.
- **Action table:** action, responsible person, to be complete by, completion date (several rows).
- Notifiable to WorkSafe? Yes/No (fatality: call WorkSafe straight away; otherwise notify on their website).
- General manager comments; Health and Safety comments.
- Sign-off: recorded on the register and all corrective actions completed (signed, position, date).

Because page 2 is finished later, an accident record needs a **status** (Reported, In review, Closed) and a list for Admins to work through.

## 3. Safety observation
- Who did you see and what were they doing? (text)
- How is this positive for safety? (tick any): reduced risk of injury; prevented an injury; good use of PPE; protected equipment or plant; encouraged safety culture; looking out for others; other reason.
- Did you tell the person? Yes/No.
- Date, location, reported by (optional).

## 4. New hazard form
- Brief description of the hazard; date reported; reported by.
- What could go wrong?
- **How likely** (pick one): Rarely (once per 10 years); Unlikely (could occur but is unlikely); Possible (every 1–5 years); Probable (will happen in the next year); Almost certain (will happen soon).
- **Consequence** (pick one): Insignificant, Minor, Moderate, Major, Catastrophic.
- How can we eliminate or minimise it (control measures)?
- Sign-off by H&S or the general manager, with date, once it's on the Workplace Risk Register.

The 5 × 5 likelihood and consequence choices give a **risk rating** (red, amber,
green) that matches the risk pages Jason showed. The app would work it out and
show it on the Hazard Register.

## 5. Numbers, emails and records

- Each form gets a **report number** (the paper ones have a `#` box), counted per form type. Numbering offline works the same way as sample numbers now: given on upload.
- When submitted, each report is **emailed straight away as a CSV** to admin@nelsonlakeshops.nz (the address from Jason's workbook). The paper forms also say "give to Admin/Jason/Ewan (and Richard) for recording", so more people may need the email.
- All reports are kept in tabs of the Users & Setup sheet or a new H&S sheet, so they can be listed and exported.

## 6. Answers received (Dec 2026)

| Question | Answer |
|---|---|
| New hazard goes to the register | It goes **straight to Admin, Jason and Richard**; **one of them approves** it onto the register. |
| Photos on accident and hazard reports | **Yes.** |
| Who gets the accident report | **admin@nelsonlakeshops.nz**, with a **notice to Jason and Richard**. |
| Confirmation to the person who reported | **Skip for now**, but build it as a **setting** the owner can switch on. |

What that changes:
- A hazard has a status: **Waiting for approval → On the register** (or declined).
  The Hazard Register shows only approved hazards. The three approvers get the
  email and any one can approve.
- Photos use the same camera and upload code as mite samples and plant checks.
- The people who are emailed are **settings** (the main address, Jason, Richard,
  and the "email the reporter" switch), not fixed in the code.

## 7. More answers (Dec 2026)

- **Near-miss button = the short card; Accident button = the long two-page report.** Confirmed.
- **Emails go to admin@nelsonlakeshops.nz, Jason and Richard** (all three, for every
  report type).
- **Accident page 2** is completed and signed off by an **Admin or Owner**.
- **Anonymous reports:** allowed for the near-miss and observation forms, as a
  **setting** (`AllowAnonymousReports`, true or false) the owner can switch.
- **Report numbers run on** for ever for each form type (no yearly restart).
- **A new hazard goes on the register only after an Admin signs it off.** Jason
  and Richard are told by email; the sign-off is by an Admin or Owner.

## 8. The Hazard Register (from Jason's risk register pages)

The register is a table of about **36 hazards** (manual handling, slips, trips and
falls, traffic and vehicles, diesel and petrol, sharp edges, working at height,
noise, forklifts, bale press, machinery, hop pollen, LPG, conveyors, falling bales,
sun, kiln work, anchor wires, tractor hydraulics, agrichemicals, dry hops, running
water, other contractors, wire work, driving, fatigue, livestock, weather,
lightning, spraying, refuelling, irrigation work, welding, long dry grass, tractor
rollaway, headlands and turning).

Each row has: **Hazard ID**, **description**, **potential outcome**, **likelihood**
and **consequence** (1 to 5) giving a **risk rating with no controls**, the **control
measures** (procedures, signage, PPE), then likelihood, consequence and **risk
rating with controls in place**, **last update** and **next review** (about a year
later). Cells are coloured red, amber or green.

**The rating and colour rule (read from the larger picture, hazards 1 to 11):**

- Rating = **likelihood × consequence**, each 1 to 5 (likelihood: Rarely, Unlikely,
  Possible, Probable, Almost certain; consequence: Insignificant, Minor, Moderate,
  Major, Catastrophic).
- Colour is by the rating alone, and every example fits one rule:

| Rating | Colour | Seen in the sample |
|---|---|---|
| 4 and below | **Green** | 4 (2 × 2) |
| 6 to 9 | **Amber** | 6 (3 × 2, 2 × 3), 8 (2 × 4), 9 (3 × 3) |
| 10 and above | **Red** | 10 (5 × 2), 12, 15, 16 |

- **Rating of 5:** none appears in the sample. **Jason confirmed it is amber** (green to 4, amber 5 to 9, red 10 and over).
- The first rule from the earlier small picture, that a "6" was sometimes green, was
  a misreading.

**All 36 hazards are now copied** into [data/hazard-register-seed.csv](data/hazard-register-seed.csv),
ready to import once (ID, hazard, outcome, likelihood and consequence with and
without controls, the ratings and colours, the controls, and the last-update and
review dates as `yyyy-mm-dd`). The ratings in the file are worked out from
likelihood × consequence and match every rating visible in the pictures. The
colour rule fits all 36 rows. I corrected three obvious typos from the original
(roads, separately, exclusion). New hazards continue from ID 37.

How the app would use it:
- **Import** the existing hazards once, so the register starts full.
- The Hazard Register screen (also shown to visitors) lists them with the coloured
  ratings; tap one to see the controls. It's read only.
- A **new hazard** (New Hazard Form) records likelihood and consequence with no
  controls, plus what could go wrong and the suggested controls. An Admin reviews
  it, sets the controlled rating, and signs it off onto the register with a new ID.
- **Next review dates** feed **Needs Attention**, so a hazard overdue for review is
  flagged. The dates in the sample (7/08/24, next 7/08/25) are already past.

## 10. The workflow in the farm's Reporting Policy

Jason's *Near-miss/Accident/Incident Reporting Policy* (v1, 08/02/23) defines how
reports are handled. The app would follow it.

**Definitions** (shown as help text on the form, so people choose the right level):
- **Near miss:** could have caused harm or damage, but didn't.
- **Incident:** minor injury needing first aid, or equipment damage causing disruption.
- **Accident:** a serious event causing injury or major equipment damage.
- **First aid case:** first aid on site, no further treatment, no time off.
- **Minor injury:** first aid, no further treatment, but **time off work**.
- **Major injury:** significant medical attention beyond first aid. **A formal investigation is required.**

**Rules the app would apply**

| Rule in the policy | In the app |
|---|---|
| Record within **24 hours** of happening or being noticed | The form takes the date and time of the event. A report made over 24 hours later is flagged "Late report". |
| Reports stay **Open** until every corrective action is done | Status **Open** or **Closed**. Closing needs all actions on page 2 marked complete. |
| Corrective actions must be **allocated to a team member** | The action table needs a responsible person for each action. |
| Near miss that could have caused **major** injury, or any accident or incident causing **minor or major** injury: signed off by the **General Manager** | Sign-off by the General Manager. |
| Near miss with **minor** potential: signed off by the **Health & Safety Manager** | Sign-off by the Health & Safety Manager. |
| H&S manager or GM decides whether a **formal investigation** is needed or **WorkSafe** must be told | The two Yes/No questions on page 2. A **Major injury** pre-ticks "investigation required". |
| **Open** and **new this month** reports are discussed at the **monthly H&S meeting** (1st Wednesday) | A "Monthly meeting" list: everything Open plus everything new this month, printable or exported. |
| Reports **open after 4 weeks** go to the General Manager | A report open over 4 weeks appears in **Needs Attention**. |

New open questions this raises:
1. **Who are the General Manager and the Health & Safety Manager** in the app? Specific
   people, or just "an Owner" and "an Admin"? (Earlier you said an Admin or Owner
   signs off page 2.) The sign-off person could be a setting.
2. **Monthly meeting list:** wanted as a screen, an exported file, or both?
3. **Report numbers** are one running count (already decided).

## 9a. Accident page 2: questions to settle

Page 2 is headed "to be completed by supervisor / health and safety / general
manager". Suggested answers are in brackets.

1. **Who may fill it in?** Which people count as supervisor, H&S and general
   manager? (Any Admin or Owner, as decided; the names can be a setting.)
2. **"New significant risk identified? Yes"** says to start a formal investigation,
   complete a Risk Identification Form, and add to the Risk Register. (Ticking Yes
   offers a pre-filled **New Hazard Form**, and shows "formal investigation" as a
   tick box. The investigation itself stays outside the app.)
3. **Action table:** is the **responsible person** chosen from the app's users, or
   typed (contractors and visitors have no account)? (Pick from users, or type.)
   How many actions can there be? (As many as needed.)
4. **Who ticks an action complete:** the responsible person on their own tablet, or
   only an Admin or Owner? Workers mostly have no email, so should the person be
   told an action is theirs by a badge in the app? (Admin ticks it; a badge is later.)
5. **WorkSafe notifiable Yes/No:** when Yes, show the WorkSafe number (fatality) and
   website. Should the app record that WorkSafe was notified, with the date and a
   reference number? (Yes, a date and a reference box.)
6. **General Manager comments and Health and Safety comments** are two boxes. Does
   each person write their own and sign for it, or does one person fill both?
   (Each box records who wrote it and when.)
7. **Sign-off:** "signed, position, date". Is a typed name with the date stamped
   automatically enough, or does it need a drawn signature? (Name, position and date
   stamped; no drawn signature.)
8. **Closing:** the policy says only the General Manager signs off major cases and
   the H&S Manager minor ones. May one person sign any report, or must the app
   require the right role? (Record who signed; a setting for who may.)
9. **Reopening:** can a Closed report be reopened if something comes up? (Yes, by an
   Owner, with the change logged.)
10. **Emails:** when page 2 is completed or a report closes, is anyone emailed, and are
    overdue actions reminded (Needs Attention only, or email too)? (Needs Attention
    only for now.)
11. **Online or offline:** will page 2 be done on a tablet in the field, or in the
    office on a computer? (Mostly office, so it can need internet.)

## 9. Questions still open

1. Is a rating of **5** amber (my suggestion) or green? (None appears in the register.)
2. The **14 policy names and files**, and which are S.O.P's. Two samples have arrived; see [policies-plan.md](policies-plan.md).
3. **Body diagram and contact numbers** on the accident form: both wanted on the
   tablet?
4. Is the **WorkSafe "notifiable" question** just a Yes/No for the Admin, or should the
   app show the WorkSafe phone number and website when Yes is ticked?

## 11. Jason's answers of 8 Dec 2026 (these replace the earlier page 2 plan)

**What is done in the app**
- **Page 1 in full.**
- From page 2, **only the "Immediate actions required to prevent re-occurrence"**
  box. The rest of page 2 (new significant risk, action table, WorkSafe, GM and H&S
  comments, sign-off) is done **in the office, on paper**, and a **printout is filed**
  for now.
- So the app needs a **print view** of the report in the paper form's layout (page 1
  plus the immediate actions), to file. The rest of page 2 can be added later, and
  Jason's answers for it are kept here for then.

**Answers for the later page 2**
- People on an action: **anyone can be entered** (typed or picked).
- Who marks an action complete: the **General Manager or the H&S Manager**.
- WorkSafe notifiable: show the contact details; record the **date notified and a
  reference**.
- GM and H&S comments are **not** signed separately. A **typed name, position and
  automatic date** is enough.
- **Only the General Manager can reopen** a closed report.
- Page 2 is an **office** task (so can need internet).

**Sign-off people:** the **General Manager** and **Ewan Morrell**, the Health & Safety
Manager, as named people in Settings (not just "an Admin").

**Body diagram:** a small body on the form that, when tapped, opens a **larger
interactive body** in a pop-up to mark the injury. Not answered: the injured person's
contact number.

**Monthly meeting:** instead of a generated list, Jason wants a section for
**previous meeting minutes** (see 11b).

**11b. Meeting minutes section (new):** a list of past H&S meetings (date, title,
the minutes as a PDF or link), newest first. Open to all? Uploaded by whom? To ask.

**Hazard Register**
- **A rating of 5 is amber.** Green 1 to 4, amber 5 to 9, red 10 and over.
- Jason is **reviewing the dates on 9 Dec** and will send the updated register; the
  import waits for that file. Review flags in Needs Attention follow the new dates.

**Anonymous reports, report numbers, hazard approval** are as decided earlier.

**Open from this:** the injured person's contact number (wanted?), who sees and uploads
the meeting minutes, and the names/logins for the General Manager and Ewan Morrell.

## 12. Answers on the follow-up questions

- The injured person's **contact number is not needed** on the accident form.
- **Meeting minutes** are visible to, and uploaded by, **admins only** for now.
- Mixed paper/app timesheets: payroll merges them by **manual entry**.
