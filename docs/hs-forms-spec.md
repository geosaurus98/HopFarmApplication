# Health & Safety forms: what the paper forms ask

Status: **plan only, nothing built.** Written from Jason's four paper forms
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

## 7. Questions still open

1. Is the near-miss button the **short card** and the accident button the **long
   two-page report**?
2. Who fills in page 2 of an accident and signs it off: any Admin or Owner, or
   named people (Jason, Richard, the general manager)?
3. Hazard rating: which likelihood and consequence combinations are red, amber
   and green? (I need the risk pages at a readable size.)
4. Can near-miss and observation reports be sent **anonymously**?
5. Report numbers: one running count per form type, or restart each year?
6. Contact numbers and the body diagram: both wanted on the tablet?
7. Observation forms say "give to Admin/Jason/Richard/Ewan": who is emailed for
   a safety observation or a near miss (as opposed to an accident)?
8. The 14 policy names and files, and which are S.O.P's (still outstanding).
