# Plan: Policies, S.O.P's and Videos

Status: **plan only, nothing built.** Based on two sample policies from Jason
(*Blood and Bodily Fluids Policy*, version 1, 10/02/23, one page; *Bullying and
Harassment Policy*, version 1, 07/03/23, four pages) and the 14 "Policies"
buttons and "Videos" button on his H&S menu sketch.

## What the samples show

- Every policy is a **Word file** in the same layout: a header box with the logo,
  "Nelson Lakes Hops Ltd", the **policy name**, a **version** and a **date**.
- The file name carries the same: `NLHL - Blood and Bodily Fluids Policy_1.0.docx`.
- They run from one page to several, with headings and bullet lists. Reading
  them on a phone means a PDF with pinch to zoom, or the text shown in the app.
- Only these two have been named so far. The rest of the 14 are to come.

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

1. **The other 12 policies:** names, and the Word or PDF files. Which are
   S.O.P's rather than policies?
2. **Offline:** do workers need to read policies with no signal?
3. **Acknowledgement:** should the app record that a worker has **read** a policy
   (name and date), for example during induction? It's a common audit
   requirement, and it would add a "I have read this" button.
4. **New versions:** when a policy changes, should everyone be asked to read it
   again?
5. **Visitors:** should visitors see any policies, or only the induction video and
   the Hazard Register as now?
6. **Videos:** which SOP videos, and are they all YouTube or Vimeo?
