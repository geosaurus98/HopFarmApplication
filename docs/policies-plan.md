# Plan: Policies, S.O.P's and Videos

Status: **built in 1.16.0 (text in the Policies tab, read records, unread badge, visitor policies, admin "who has read what").** Original plan follows. Based on two sample policies from Jason
(*Blood and Bodily Fluids Policy*, version 1, 10/02/23, one page; *Bullying and
Harassment Policy*, version 1, 07/03/23, four pages) and the 14 "Policies"
buttons and "Videos" button on his H&S menu sketch.

## What the samples show

- Every policy is a **Word file** in the same layout: a header box with the logo,
  "Nelson Lakes Hops Ltd", the **policy name**, a **version** and a **date**.
- The file name carries the same: `NLHL - Blood and Bodily Fluids Policy_1.0.docx`.
- They run from one page to several, with headings and bullet lists. Reading
  them on a phone means a PDF with pinch to zoom, or the text shown in the app.
- All are **Version 1**, dated either 10/02/23 or 07/03/23.

### The 14 policies (all now named)

| Policy | Version date | Pages |
|---|---|---|
| Blood and Bodily Fluids Policy | 10/02/23 | 1 |
| Bullying and Harassment Policy | 07/03/23 | 4 |
| Clothing Policy | 10/02/23 | 1 |
| Drugs and Alcohol Policy | 07/03/23 | 1 |
| First Aid Policy | 07/03/23 | 1 |
| Food Safety Policy | 07/03/23 | 1 |
| Glass Policy | 10/02/23 | 1 |
| Hygiene Policy | 07/03/23 | 1 |
| Near-miss/Accident/Incident Reporting Policy | 08/02/23 | 2 |
| Private Equipment and Vehicle Use Policy | 10/10/23 | 1 |
| Farm Hunting and Trapping Policy | 24/06/26 | 1 |
| PPE Policy | 10/02/23 | 3 |
| Sickness Policy | 07/03/23 | 1 |
| Stress and Fatigue Policy | 07/03/23 | 4 |

The Food Safety Policy also refers to a *Food Safety Manual*. That makes **14, matching the 14 Policies buttons** on Jason's menu sketch. The
Stress and Fatigue Policy has pages numbered 1, 2 and 4: the text runs straight on
from the end of page 2 (lifestyle factors of fatigue) to the start of page 4 (signs
of fatigue), so nothing is missing. The Word file's page numbering skips 3, which
is worth fixing in the source file.
The newest policy (Hunting and Trapping) is dated 24/06/26, so versions and dates
will change over time and the list needs to show them.

### Things the policies suggest

- **Policies refer to each other** (Food Safety lists five others). Later, those
  mentions could be links that open the other policy.
- **First Aid** says a list of trained first aiders is posted in the lunchroom and
  offices, and there must be at least 1 on site (3 at harvest). A "who are the
  first aiders" screen could replace the paper list. Not planned yet; to ask Jason.
- **The Reporting Policy sets the workflow for the H&S forms.** It is written up in
  [hs-forms-spec.md](hs-forms-spec.md) (section 10).
- **Hunting and Trapping** needs the General Manager's approval in advance, and
  allows only one group of hunters each side of the Matakitaki River at a time.
  **Private Equipment and Vehicle Use** needs written authorisation "kept on file".
  Both could become small request forms later. Not planned; to ask Jason.
- **The PPE Policy has a table** of the minimum PPE for each position (Field
  Assistant, Baler, Hydrolada Operator, Kiln Loader, Sweeper, Tractor Driver,
  Hookers, Machine Operator) across six items: safety footwear, safety glasses or
  goggles, hearing protection, sunscreen (min SPF30), hat, protective clothing or
  overalls. Footwear, glasses and hearing protection apply to every position;
  sunscreen only to the outdoor ones (Field Assistant, Hydrolada Operator, Tractor
  Driver). I can read most of the ticks but not every one, so the table should be
  copied from the Word file. It also says hi-vis must be worn in the hop gardens
  during harvest and earplugs are not allowed in processing areas. An optional
  **"what PPE do I need?"** screen, by position, could sit next to the policy.
- **Stress and Fatigue** lists signs and effects of fatigue and says regular sleep is
  the only long-term fix. It links to the **Fatigue** hazard (no. 25, "Take regular
  breaks, make sure you get enough sleep") and to the "Fatigue" box on the accident
  form. With night shifts and split shifts on the timesheet (7pm to 4am, two
  shifts a day), the timesheet could **warn about a very long day or a short rest
  between shifts**. An idea only; to ask Jason.
- **The Sickness Policy** says anyone with vomiting or diarrhoea in the last 48
  hours must tell their supervisor before starting work, and that "a record of all
  employee illnesses will be kept in the Sickness Record". A small **sickness
  report** in the app could keep that record. To ask Jason.
- **Drugs and Alcohol** says a person may be tested after an accident on site. The
  accident report could ask "post-incident test required?". To ask Jason.

## What the app needs to hold

One list, **Policies**, in the Settings area (the owner edits it, like the other
lists):

| Column | Example |
|---|---|
| Title | Bullying and Harassment Policy |
| Group | Policy, S.O.P or Video |
| Version | 1.0 |
| Version date | 2023-03-07 |
| Link | The PDF in Google Drive, or the YouTube or Vimeo address |
| Order, Active | Sort order; hide without deleting |

The H&S menu would show one button per active policy (14 now), each opening its
document, with the version and date shown so people know it's current. S.O.P's
and Videos use the same list, so adding one is a new row, not a code change.

## Options for the documents

| Option | Good | Not so good |
|---|---|---|
| **PDFs in Google Drive, linked from the list** (suggested start) | Replace a file and everyone sees the new one; no app release; no Netlify deploy. | Needs internet. |
| PDFs stored inside the app | Work offline. | Every change is a release and a deploy; old copies linger on tablets. |
| App fetches the PDF from the sheet's server and keeps a copy on the tablet | Works offline and updates without a release. | More to build; large files need care. |

Suggested path: **start with Drive links**, then add "keep a copy on the tablet"
once the policies are final, since workers in the field may have no signal.

## Words in the policies to be aware of

Several refer to the **General Manager** and the **Quality Assurance Manager**
(for example signing off a contaminated area). The app doesn't need to know these
roles. The policy text is shown as written.

## Questions

1. The **Word or PDF files for all 14** (the names are now known). The files are still better than copying from pictures. Which are S.O.P's rather than policies?
2. **Offline:** do workers need to read policies with no signal?
3. **Acknowledgement:** should the app record that a worker has **read** a policy
   (name and date), for example during induction? It's a common audit
   requirement, and it would add a "I have read this" button.
4. **New versions:** when a policy changes, should everyone be asked to read it
   again?
5. **Visitors:** should visitors see any policies, or only the induction video and
   the Hazard Register as now?
6. **Videos:** which SOP videos, and are they all YouTube or Vimeo?
7. **First aiders list:** should the app show who the trained first aiders are, with training expiry dates?
8. **Post-incident testing:** should the accident form ask whether a drug and alcohol test is required?
9. **PPE by position:** should the app show the PPE table as a lookup by position?
10. **Sickness Record:** is there a paper or Excel record now, and should the app keep it?
11. **Fatigue warning:** should the timesheet warn about a very long day or too little rest between shifts? If so, what limits (for example over 12 hours, or under 10 hours between shifts)?

## Jason's answers of 8 Dec 2026

- **Files:** he has sent the files for all 14 (they aren't in this project yet).
- **Offline:** not needed. Links to the PDFs in Google Drive are fine.
- **Read records: yes.** The app records **who has read each policy and when**, and asks
  again when a policy is updated. So each policy needs a **version** (already planned)
  and an **"I have read this"** button; a new version makes it unread for everyone.
  Admins can see who has and hasn't read each one. Everyone who signs in (Trainees
  too) is included; visitors aren't.
- **Visitors** see only the **Farm Hunting and Trapping Policy** and the **Near-miss/
  Accident/Incident Reporting Policy**, in addition to the induction video and the
  Hazard Register.
- **Videos:** only the induction video for now, a **Vimeo** address
  (vimeo.com/1053880927). The visitor flow currently plays the YouTube one. To confirm it
  replaces it.
- **Not wanted:** first aiders list (on the wall), sickness register (on the shared
  drive), PPE lookup (a physical folder of S.O.P's). The post-incident test question
  and the fatigue warning aren't wanted either.

New questions: which roles must read which policies (all of them, or some)? Should
there be a reminder for unread policies (a badge, or Needs Attention for admins)?

## Answers on the follow-up questions

- The 14 policy files are in the Google Drive of the **nlh.monitoring** account (not
  reachable from this session's connector, which is the personal account; they will
  need to be shared or exported to the repo/app when we build the Policies section).
- **Everyone must read all policies**, with an unread badge (and Needs Attention for admins).
- The **Vimeo** induction video (https://vimeo.com/1053880927/2bb2242483, embed
  `player.vimeo.com/video/1053880927?h=2bb2242483`) replaces the YouTube placeholder,
  including in the visitor flow.

## Policy text received

Five of the 14 are now in the repo as Markdown (converted from Jason's Word files),
in `docs/data/policies/`: Bullying and Harassment, Clothing, Drugs and Alcohol, First
Aid, Food Safety (all version 1.0). The other nine are still to come. Plan: the app
shows each policy as text from a sheet tab (Policies: title, version, date, body), so
no PDF handling is needed. Note the Drugs and Alcohol file's heading reads "Drug and
Alcohol Policy" (singular) while the list calls it "Drugs and Alcohol" - to confirm.

Five more added to `docs/data/policies/`: Glass, Hunting and Trapping, Hygiene, Near
Miss / Accident / Incident Reporting, PPE (10 of 14 now). Still to come: four.

The last four are in: Private Equipment and Vehicle Use, Sickness, Stress and Fatigue,
Blood and Bodily Fluids. All 14 policy texts are now in `docs/data/policies/`.
