# Pathways to Health

The website for Pathways to Health, a student-run pre-health conference at Pensacola High School. Plain HTML, CSS, and a little vanilla JS. No build step. Open `index.html` in a browser and it works.

## Current state (November 30, 2026, `redesign` branch)

The site has been stripped down for a rebuild (commit `4a3b5b6`):

- **`index.html` is blank.** It keeps its `<head>` (title, meta tags, fonts, `css/styles.css`), but the `<header>`, the hero `<section>` and the three other `<section>`s are empty tags with no classes. The `<footer>` is the simple white one (logo; Home, About, Speakers, Schedule, FAQs and Instagram links; a Register button; legal line). It loads no script.
- **`about.html` is rebuilt as a skeleton:** mission statement, what the conference is and what attendees get, a founder/host card, a partners grid and a Register band. Text in [square brackets] is placeholder copy, and the founder photo and partner logos are Mist stand-ins (see the comments in the file). Its header matches the home page's, and its footer is the same simple footer as the home page's. The Instagram handle in that footer is a placeholder (`@pathwaystohealth`). The old About page's FAQ is not on it; recover it with `git show f8b2a50:about.html`.
- **`speakers.html` is rebuilt as a skeleton:** a page title and six speaker cards (three across on desktop, two on tablets, one on phones, where the photo sits beside the name). The cards are plain HTML with [square bracket] placeholder copy and Mist photo stand-ins; edit them in the file. They don't use `js/speakers.js`. The old page is in git history (`git show f8b2a50:speakers.html`).
- **The registration and schedule pages still work:**
  - Registration: `register.html` in the project root, at `/register.html`
  - Schedule: `schedule.html` in the project root, at `/schedule.html`
- **Every page shares one design:** the same header and footer, a skip link, and the same page title (an h1 with a dot rule and a short line beside it, no eyebrow). The older pages (schedule, register, ask, feedback) were brought in line with About and Speakers: no "Section N of 5" or uppercase labels, sentence-case panel headings, and the schedule's session types as outline tags. Serve the folder locally with `python3 -m http.server 4001 --bind 127.0.0.1` to preview.
- **The registration form is live.** Submitting it creates a real registration in Supabase and may send a real email, even from a local preview.
- **The design scheme is unchanged:** `DESIGN.md` (the Verdant scheme) and the tokens at the top of `css/styles.css`.

## Structure

```
index.html       Home page (currently blank, see Current state)
about.html       About page (skeleton, see Current state)
speakers.html    Speakers page (skeleton, see Current state)
register.html    Registration form (green "Register" button in the navbar and home hero)
schedule.html    Schedule page
ask.html         Ask A Question form: questions for speakers (linked from the home FAQ and the Schedule page)
feedback.html    Feedback form for after the event (UNLINKED — see below)
css/styles.css   All styles (design tokens at the top)
js/main.js       Mobile menu, speaker cards, form validation and submission, hero paths, countdown, footer year
js/speakers.js   The confirmed-speaker list (empty until speakers are confirmed)
supabase/        Form backend: database migrations and the "register", "ask" and "feedback" Edge Functions
```

## Customizing

- **Design system:** colors, type, spacing and component rules are documented in `DESIGN.md` (the Verdant scheme). Follow it when adding pages or components.
- **Fonts:** Instrument Serif (display), Instrument Sans (UI and body) load from Google Fonts in each page's `<head>`. To swap them, change that link and the `--font-display` / `--font-body` / `--font-mono` tokens in `css/styles.css`.
- **Colors and spacing:** edit the tokens in `:root` at the top of `css/styles.css`.
- **Header and footer:** these are duplicated in each HTML file. Keep them in sync when editing, and move `aria-current="page"` to the current page's header and footer links on any new page.
- **Speakers:** each speaker is a card in `speakers.html`. Replace the [bracketed] text, and swap the photo `<div>` for the `<img>` shown in the comment above it. Add or remove a card by copying or deleting its `<li>`. (`js/speakers.js` and its card-drawing code in `js/main.js` are left over from the old page and aren't used by this one.)

## Unlinked pages — don't forget these

- **`feedback.html` is intentionally not linked from anywhere** (not the navbar, footer, or any page). It is only reachable by typing the URL directly, e.g. `https://<your-domain>/feedback.html`. Share that URL directly (QR code, email, slides) when collecting feedback. It has `<meta name="robots" content="noindex">`, so search engines should leave it out of results.
- **`ask.html` is not in the navbar.** It is linked from the footer ("Ask a question"), the FAQ on the home page and the "At a glance" panel on the Schedule page.
- These pages still carry the full navbar so visitors can get back to the rest of the site. When you edit the navbar across pages, edit it in these files too.

## Adding a page

Copy `about.html`, rename it, replace the content inside `<main>`, and add a link to it in the navbar and footer of every page.

## Registration backend

The form on `register.html` posts to a Supabase Edge Function (`supabase/functions/register`). The function checks the data, saves it to the `registrations` table, and sends a confirmation email through Resend, copying the parent or guardian if one was given. The browser never sees the database or the Resend key. The table has row level security turned on and no public access, so registrations can only be read in the Supabase dashboard (Table Editor → `registrations`) or with the secret key.

One-time setup (Supabase CLI v2; CLI v3 will ask you to confirm each command that changes the hosted project):

1. **Supabase:** create a project at [supabase.com](https://supabase.com), then from this folder:
   ```sh
   supabase login
   supabase link --project-ref <your-project-ref>
   supabase db push                      # creates the registrations table
   ```
2. **Resend:** add and verify your sending domain at [resend.com/domains](https://resend.com/domains) (SPF/DKIM records at your DNS host), then create an API key with sending access. Until the domain is verified, Resend only delivers to your own account's email address.
3. **Secrets and deploy:**
   ```sh
   supabase secrets set RESEND_API_KEY=re_... \
     RESEND_FROM="Pathways to Health <register@yourdomain.org>" \
     ALLOWED_ORIGIN=https://yourdomain.org
   supabase functions deploy register
   ```
   `verify_jwt = false` for this function is already set in `supabase/config.toml`. The function checks the publishable key itself.
4. **Connect the form:** in `register.html`, set the `<form class="register">` attributes:
   - `data-endpoint="https://<your-project-ref>.supabase.co/functions/v1/register"`
   - `data-key="sb_publishable_..."` (Project Settings → API Keys → publishable key; it's meant to be public)

To test without spamming real inboxes, register with `delivered@resend.dev`. To see sent mail and any failures, check [resend.com/emails](https://resend.com/emails) and the function's logs in the Supabase dashboard (Edge Functions → register → Logs).

Each email address can register once. A second attempt gets "This email is already registered."

### Questions for speakers

The form on `ask.html` works the same way: it posts to the `ask` Edge Function (`supabase/functions/ask`), which checks the data and saves it to the `questions` table. It sends no email. The table is locked down like `registrations`, so read questions in the Supabase dashboard (Table Editor → `questions`). Deploy it with `supabase functions deploy ask`; it uses the same `ALLOWED_ORIGIN` secret, and the form's `data-endpoint` ends in `/functions/v1/ask`.

The form closes itself: from the date in its `data-closes` attribute (the day after the deadline), the page shows a "Questions are closed" notice instead.

The contact email is a placeholder, `contact@example.com`, until a real one is chosen. It's in a TODO comment in the home page's FAQ and in `CONTACT_EMAIL` at the top of `supabase/functions/register/index.ts`. Find them all with `grep -rn "contact@example.com" *.html supabase/functions`.

### Feedback

`feedback.html` posts to the `feedback` Edge Function, which saves to the `feedback` table (read it in Table Editor → `feedback`). Only the rating is required; the email is optional, for people who want a reply. Deploy it with `supabase functions deploy feedback`.

## Link previews

Every page has Open Graph tags, so shared links show a title, description and `images/og.png`. Two things to keep up to date:

- `og:image` must be a full URL to work on most sites. Once the site has an address, change `content="images/og.png"` to `content="https://<your-domain>/images/og.png"` on every page.
- `images/og.png` has the date and school in it. If either changes, make a new 1200×630 image.

