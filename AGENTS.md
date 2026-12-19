# Vending Direct Learning

Role-based staff training for Vending Direct, hosted at `learning.vendingdirect.co.nz`: modules of video, step-by-step pictures and SOPs, then quizzes, observed sign-off, refreshers, and manager and CEO views. One business, so there is no tenant layer, and it makes no calls to VMP. The proposal and build plan are linked from `docs/SPEC.md`; the architecture and runbook are in `README.md`.

## Commands

- App only: `npm run dev` (port 8093). Server functions are not available in this mode.
- App and functions: `npm run dev:netlify` (port 8998). Needed for invites, password reset, video and deleting lessons.
- Type-check app and functions: `npm run type-check`
- Database: only the hosted Supabase project is used (no local database or Docker). Apply migrations with `npm run db:push`.
- Regenerate database types after a migration: `npm run db:types`

## Standards

The UI standards are VendPortal's (`VendPortal/src/AGENTS.md`), as in Reports. The ones that matter most here:

- Vue 3 `<script setup lang="ts">`, Pinia, Vue Router. Detail-page tabs are URL hashes (`#Lessons`).
- DevExtreme for grids, popups and editors. Bootstrap 5 and bootstrap-icons (`bi bi-…`) for layout, buttons and badges. No other icon sets.
- Tabular data on screen is a `DxDataGrid` with `key-expr` and a helpful `no-data-text`. Top-level grids have a search panel, header filter, column chooser, pager and `useDxGridState('Area:N')`; bump `N` when columns change.
- Dates: `data-type="date" format="dd/MM/yyyy"`.
- Buttons are small: `btn btn-primary btn-sm` for the primary action, `btn btn-outline-secondary btn-sm` for the rest.
- Status badges: `badge text-secondary bg-success-subtle` (or `bg-warning-subtle`, `bg-danger-subtle`).
- A dialog is a `DxPopup` with `height="auto"` and a `#title` slot using `DialogTitle`. Footer right-aligned: Cancel, then the primary action. DevExtreme moves a popup's content out of the page, so inside one don't let a `v-if` flip on state that changes while it is open or closing (use `v-show`, and read from values fixed when it opened); Vue then fails with "insertBefore" and the page stops responding.
- Report results with `notifyTop`; confirm destructive actions with `confirmDialog`.
- Dates use `luxon` only.

## Look

The same as Reports and the rest of the business's apps. Do not introduce a separate brand look.

- Colours come from Bootstrap utilities. The values are at the top of `src/scss/styles.scss` and match Reports: primary `#04a2c5`, success `#63A46C`. No hard-coded colours in components.
- Bootstrap's default typeface; no web fonts.
- `src/assets/dx.generic.vdl.css` is the shared DevExtreme theme file, copied unchanged from Reports. Do not recolour it.
- The navbar is Reports' (solid `bg-primary`, `navbar-dark`); sign-in screens use the same card as Reports' sign-in.
- One look for every screen, with standard Bootstrap buttons and cards. Screens staff learn on (My training, a module, sign-in) must also work on a phone. `src/scss/brand.scss` holds only the styles specific to Learning (module cards, progress rings, lesson steps, SOP text).
- Logos are in `src/assets/brand`. The app uses the four-dot mark (`logo-mark.png`) as its icon, in the navbar and on the sign-in screens; emails use the server's copy in `netlify/functions/_logo.ts`.

## Rules specific to Learning

- Everyone active is a learner. `profiles.roles` (an array) adds what else a person can do: `trainer`, `manager`, `author`, `executive`, `admin`. Use the auth store's `isAuthor`, `isAdmin` and so on to hide what a user can't do; row-level security is what enforces it.
- Who may see whom is decided in one SQL function, `can_see_person()`. Use it in every policy on a table with a `profile_id`; do not write a second version of the rule.
- Rows that prove competency (`quiz_attempts`, `competencies`) are written only by server functions using the service key. Learners never read `questions` or `question_options`: a function hands out questions without the answers and marks the attempt.
- Every function that uses the service key, Microsoft Graph or Mux starts with `requireUser(event, [roles])` from `_auth.ts`. Exception: `password-reset`, which is public by nature and answers the same whether or not the address exists.
- The service key bypasses row-level security, so a function that loads a row by id must ask the question the policy would have (see `video-token.ts`).
- Email goes through Microsoft Graph only (`_mail.ts`), including invites and password resets: Supabase's own emails are not used. Links in emails are built from `APP_URL`/`URL`, never from the request alone.
- Emailed links carry a one-time token that is spent when the form is submitted, not when the page opens (`SetPassword.vue`), so mail scanners cannot use them up.
- Video is Mux. Uploads go from the browser straight to Mux; playback ids are signed, and `video-token` issues short-lived tokens. Deleting or replacing a video must delete the Mux asset (`lesson-delete.ts`, `mux-upload.ts`).
- SOP text is shown with `cleanHtml()` from `src/lib/content.ts`, never raw `v-html`.
- Schema changes are a new file in `supabase/migrations` (`supabase migration new <name>`), never an edit to an existing migration. Every new table gets RLS in the same migration. Regenerate types afterwards.
- Secrets live in `.env` (git-ignored) and Netlify environment variables. Only `VITE_`-prefixed values reach the browser, so only public values get that prefix.

## Conventions

- Keep changes surgical. Don't restyle or refactor code the task doesn't touch.
- Commit messages start with a prefix: `Add:`, `Fix:`, `Change:`.
- Update `README.md` in the same commit when you change how something works.
