# Redesign notes

The redesign lives on the `redesign` branch. `main` and production are untouched: nothing was pushed, merged or deployed. The original site is tagged `pre-redesign` (commit 9c4f27a).

## Running both versions side by side

```sh
# once: a second checkout of the original site, next to this repo
git worktree add ../pathways-original pre-redesign

# original site → http://127.0.0.1:4000
python3 -m http.server 4000 --bind 127.0.0.1 --directory ../pathways-original

# redesign → http://127.0.0.1:4001
python3 -m http.server 4001 --bind 127.0.0.1 --directory .
```

To remove the extra checkout later, run `git worktree remove ../pathways-original`. The tag stays.

**Forms in local preview are live.** Both versions post to the real Supabase functions. Submitting a form at :4000 or :4001 creates a real registration (or question) and may send a real email. All testing below used a mocked backend.

## What changed, page by page

**Everywhere**
- New design system in `css/styles.css`. The palette is unchanged; typography, spacing and components are new:
  - a serif and sans type scale
  - a 12-column grid
  - consistent section rhythm
  - numbered section eyebrows
  - one button family
- Snap scrolling and the "next section" arrows are removed.
- Header: wordmark with "Pre-health conference", nav with a gold current-page underline, date, and a Register button.
  - Below 900px it becomes a Menu button that opens a panel. The button has aria-expanded, focus moves into the panel, Escape closes it and returns focus, and Tab wraps.
- Footer: an institutional footer with a short description, nav columns, date and venue, Register, and the Harvard disclaimer as fine print on every page.
- Accessibility:
  - skip link
  - `:focus-visible` outlines
  - reduced-motion support
  - minimum 44px touch targets
  - every text element passes WCAG AA contrast (checked automatically)

**Home (`index.html`)** is condensed to four blocks. It's about 3,500px tall on desktop, down from about 8,100px.
1. Hero: centred title, lead and Register, with a wide stock photo beneath (see Images). Below it, the event strip: date, venue, the day's hours, and a countdown.
2. The conference: one short paragraph made from the existing "What we do" copy, the six fields as tags, and the full agenda beside it. Titles and times match the schedule word for word. A link goes to the full schedule.
3. Good to know: four one-line answers (where, what to wear, parents, speakers), plus a link to the FAQ.
4. Register: the green band, with the existing guiding question as its headline (no named attribution).

Removed from the home page, with nothing invented in their place:
- The six career descriptions. These existed only on the home page, so they're now only in git history (commit `9cd1ccd`).
- The separate "What to expect" and schedule-preview sections, now merged into the agenda.
- The speakers section, now one line under "Good to know". When speakers are confirmed, they appear on the Speakers page.
- The "Why it matters" mission and figures. The mission is on About.
- The facts list.

The Harvard "modeled after" line is still on About.

**About** has these sections:
- page intro
- the mission as a full-width statement
- three principles, all taken from existing copy
- "Why it exists", with the Harvard sentence footnoted to the exact existing disclaimer
- the FAQ as accessible `<details>` items

The "I have another question" item was removed because it pointed at the placeholder email (see flags).

**Speakers**
- The cards are data-driven from `js/speakers.js`.
- The list is **empty**: no speakers were invented. While it's empty, the page shows "The lineup is on its way" and where speakers will appear.
- Tested with 1, 3 and 8 sample entries in the test harness only. The sample data never touches the file.
- Fields: name, title, organization, session type, field, expertise tags, bio, photo (4:5) and alt text. Without a photo the card shows initials.

**Schedule**
- A vertical timeline. Each session type has a text label (Arrival, Keynote, Panel, Break, Breakout, Closing) and its own treatment: solid panel, gold-ruled outline, dashed border, or a quiet smaller row. Colour is never the only cue.
- All 7 sessions, times and descriptions are unchanged.
- A sticky "At a glance" panel holds the date, venue, check-in, parking and Register.

**Register**
- One page, in 5 labelled sections: Personal, School, Career interests (optional), Parent or guardian, Anything we should know (optional).
- Every field name and id is kept, and **the payload sent to the server is byte-for-byte identical to the original** (verified, see below).
- Inline errors are linked with `aria-describedby`. There's a summary count and focus moves to the first problem.
- The button shows a busy state while sending.
- Success appears only after a 2xx response. On any error the answers stay and the button re-enables.
- Parent fields appear only for under-18s. While hidden they're disabled, so they can't block submission. Checking the box moves focus to them.
- The event details panel sits beside the form on desktop and below it on phones and tablets.

**Ask a question / Feedback**
- Same treatment. The payloads are identical to the original.
- Ask still closes on Jan 19, 2027.
- Feedback is still unlinked and `noindex`.

## Screenshots

- `comparison/before/`: the original site.
- `comparison/after/`: the redesign.

Each folder has 21 PNGs with matching names (`{page}-{desktop|tablet|mobile}.png`): 7 pages at 1440×900, 768×1024 and 375×812, full page, reduced motion. The backend was blocked during capture.

## Decisions for you

1. **Contact email (needed before launch).**
   - The only address anywhere in the project was `contact@example.com`. I removed it from every page and left `TODO(contact)` comments where it belongs:
     - the footer of every page
     - the About FAQ "I have another question" item
   - It's still in `supabase/functions/register/index.ts` (`CONTACT_EMAIL`). There it's used in the "already registered" message, the confirmation email body and `reply_to`.
   - When you have a real address, set it in both places and redeploy the function. I didn't touch the function.
2. **Phone number. Recommendation: make it optional for students.**
   - It's a barrier for younger students, and parents' phones are already collected for minors.
   - This can't be done in the front end alone. The database has `phone NOT NULL` with a 7–30 character check, and the function requires it (`register/index.ts:82` and `:86`). Changing only the form would make the server reject submissions.
   - It needs a migration, a function change and a redeploy. I haven't done any of this. Say the word and I'll prepare it.
3. **"Company" field.**
   - It's a honeypot, not a real question. It's visually hidden, `aria-hidden`, `tabindex=-1` and `autocomplete=off`, and all three functions drop submissions where it's filled.
   - It's kept exactly as it was.
4. **Privacy note accuracy.**
   - The form says details are used only for the conference and not shared with anyone else.
   - The data use is accurate: it's stored in Supabase with RLS and readable only by organizers.
   - But the data passes through service providers (Supabase for storage, Resend for email). Consider wording like "We don't sell or share them, apart from the services we use to store them and send your confirmation email."
   - There's also no stated retention or deletion policy.
   - The wording is unchanged pending your call.
5. **Schedule and content inconsistencies (not silently fixed).**
   - The schedule says "Catered lunch" but `plan.md:107` says lunch is undecided. The home agenda says "Lunch Break" (the schedule's own title for that slot), so it doesn't promise food. The schedule page is unchanged.
   - There's no end time: closing remarks start at 4:00 PM. The site says "8–4 check-in to closing remarks" rather than inventing an end time.
   - The Ask deadline (Jan 18, 2027) may fall before speakers are announced, so students may have to ask without knowing who's speaking.
   - The Grade field offers "Other", but the FAQ says high school and college students. Both are fine together, but worth a look.
   - Whether the event is free isn't stated anywhere (same `plan.md` item).
6. **Link previews.** `og:image` is still the relative `images/og.png` (already marked PLACEHOLDER). It needs the full URL once the site has a domain.
7. **Broken links.** None. Every internal link and `#anchor` on all 7 pages resolves (checked automatically). The original's `mailto:contact@example.com` links are gone.

## Images

- **Home hero photo:** Werner Pfennig, [Pexels #6949979](https://www.pexels.com/photo/6949979/), under the [Pexels License](https://www.pexels.com/license/). It's free for commercial use with no attribution required, and modification is allowed.
  - It was already in the project as `pexels-werner-pfennig-6949979.jpg`.
  - Cropped to 3:2 and exported as `images/hero-{800,1600,2400}.webp`. It's shown at 2:1 on desktop and 4:3 on phones.
  - It is a generic conference scene, **not this event and not a healthcare setting**. The alt text describes only what's in it. Replace it with your own event photos when you have them.
  - The licence and source are recorded in a comment above the `<img>`.
- No other stock images are used.
- One art-directed slot is left as a commented `TODO(image)` block, ready to uncomment:
  - About, below the intro: `images/photo-about-{800,1600,2400}.webp`, 21:9. Students in a healthcare or learning setting.
- How to source them:
  - Your own event photos are best (with photo consent for minors).
  - Otherwise use Unsplash or Pexels, recording the photographer, URL and licence next to the `<img>`.
  - Avoid staged stock "doctor smiling at camera" shots.
  - Export WebP at the three widths.
- Every image needs an `alt` that describes the scene.

## Other TODOs

- Speaker photos go in `images/speakers/` as 4:5, about 800×1000.
- Header and footer markup is duplicated in each HTML file (as before). Keep them in sync. The README covers this.

## How the forms were tested — and that no test data reached production

- All form tests ran in headless Chrome (Playwright) with **every request to `*.supabase.co` intercepted and answered locally**.
- The scripts also assert that no request left localhost apart from Google Fonts.
- **No registration, question or feedback was sent to the production backend** at any point, and no emails were sent.
- The scripts are in `comparison/tests/`:

| Script | What it checks |
|---|---|
| `forms.mjs` (16 checks) | Fills each form identically on the original (:4000) and redesign (:4001) and diffs the captured requests: endpoint, `apikey` header and JSON body are identical for registration (minor and adult), ask and feedback. Also: inline errors and focus on empty submit; email/phone format errors and clearing; parent fields required only when shown; 409, 500 and network failure all keep the answers and show a message; busy state; `emailed: false` hides the email line; honeypot hidden but still sent; Ask closes on Jan 19, 2027. |
| `site.mjs` (10 checks) | All internal links and anchors; one `h1` and no skipped heading levels; skip link; no duplicate ids; countdown on fixed dates (72 days today, 1 day, day-of, after the event, late at night); mobile menu by keyboard; FAQ by keyboard; visible focus; speaker cards with 1/3/8 sample entries; WCAG AA contrast for every visible text element on all pages at 1440 and 375px. |
| `overflow.mjs` | No horizontal scrolling at 320, 375, 768, 1024 or 1440px on any page. |
| `shoot.mjs` | Takes the screenshots: `node shoot.mjs <baseUrl> <outDir> [page…]`. |

To run them, start both servers, then `npm i playwright-core` in a scratch folder outside the repo (it uses your installed Chrome) and run `node comparison/tests/forms.mjs`.

**A real end-to-end test was not run.** If you want one before launch, I'd send a single registration marked `TEST — delete me` with your permission, then remove it from the table.

## Commits on `redesign`

```
864b7f3 Add before screenshots of every page at 1440, 768 and 375px
443f005 Rebuild the design system: type scale, 12-column grid, section rhythm, components
0fb62eb Data-driven speaker cards, inline form validation, accurate countdown
e14407e Redesign the home page
62d5ab5 Redesign About, Speakers and Schedule
75e3b87 Redesign the forms: sectioned registration, event panel, inline errors
d94bc16 Fix review findings: phone overflow, footer columns, menu focus, field stretch
(+ final polish, screenshots, tests and these notes)
```
