# Vending Direct Learning

Role-based staff training for Vending Direct, to be hosted at `learning.vendingdirect.co.nz`. It takes a new starter from day one to "cleared to work unsupervised", keeps that training current, and shows managers and the CEO where every person stands.

The proposal and build plan are linked from [docs/SPEC.md](docs/SPEC.md). Coding standards are in [AGENTS.md](AGENTS.md).

**Stack:** Vue 3 (`<script setup lang="ts">`) · TypeScript (strict) · DevExtreme + Bootstrap 5 (the same theme and look as Reports) · Pinia · Vite · Supabase (Auth, Postgres, Storage) · Netlify Functions · Microsoft Graph (email) · Mux (video).

## 1. What is built

| Area | State |
| --- | --- |
| Sign in, password reset, set password from an invite | Built; not yet run against a live project |
| People: invite by email (company or personal), branch, manager, job roles, start date, what else they can do | Built |
| Email through Microsoft Graph, branded, for invites and password resets | Built; needs the Graph app registration |
| Branches, job roles, defaults and a configuration check (Settings) | Built |
| Modules: create, details, publish with version and change notes, retire, delete drafts | Built |
| Lessons: SOP editor, step-by-step pictures with captions, video (upload to Mux, or a link) | Built; video upload needs the Mux keys |
| Learner view: My training (assigned modules first, with due dates), working through a module, marking lessons done | Built |
| Paths (the modules a job role is given, in order, with due days) and assignments (automatic from job roles, or by a manager) | Built |
| Database schema for the whole system, with row-level security | Built; applied to the hosted Supabase project |
| Quizzes: authors write questions on a module's Quiz tab (or have AI draft them from the lessons); learners take them after the lessons and the server marks them (pass mark 100% by default, unlimited attempts unless Settings says otherwise) | Built |
| Manager sign-off: managers or trainers (chosen per module) confirm they watched someone do the job; "cleared to work unsupervised" on My training | Built |
| Team (people, who is overdue, who is cleared to work), skills matrix and a person's record for managers and trainers; Overview by branch and module for executives | Built |
| Refreshers and reminders, SOP re-acknowledgement, licences, records and exports | Day 3: tables exist, screens do not |
| Phone pass, shared-computer idle sign-out, deployment, how-to videos | Day 4 |

The code type-checks and builds. It has not been run in a browser against a Supabase project yet, so expect small fixes on first run.
Run `npm test` for the draft module deletion and media-cleanup tests.

## 2. First-time setup

1. `npm install`
2. Copy `.env.example` to `.env` and fill it in (see section 4 for where each value comes from).
3. Database: create a Supabase project in the Sydney region, then `npx supabase login`, `npx supabase link`, `npm run db:push`, `npm run db:types`. Only the hosted project is used; there is no local database. The Supabase CLI 3.x only targets the linked project when given `--remote`, which those two scripts pass.
4. In the Supabase project: Authentication → Sign In / Providers → switch off "Allow new users to sign up".
5. Run `npx netlify link --name vdl-learning` once to link the local project to the existing Netlify site, then `npm run dev:netlify` and open the address it prints (port 8998). The linked site supplies server settings such as Mux to the local functions; restart the dev server after linking. If you run `npm run dev` instead, the server functions are not available.
6. Create the first user in Supabase (Authentication → Users → Add user, auto-confirm). **The first user becomes the administrator.** Everyone after that is invited from the People screen.
7. In Settings, add the three branches and check the configuration list is all green.

## 3. How it fits together

```
Browser (Vue app)
  ├─ Supabase directly: sign-in, and its own data under row-level security
  ├─ Mux directly: video upload (to a one-off address) and playback (with a short-lived token)
  └─ /api/* (Netlify Functions): anything that needs the service key, Graph or Mux's API
        ├─ _auth.ts         verifies the caller's Supabase session and roles
        ├─ _mail.ts         Microsoft Graph sendMail, branded HTML
        ├─ _mux.ts          Mux API client, playback and thumbnail tokens, captions
        ├─ _ai.ts           Anthropic API client; the model is chosen in Settings
        ├─ invite-user      creates the account, emails the set-password link   (admin)
        ├─ password-reset   emails a set-password link                          (public)
        ├─ quiz-start       the questions for a module's quiz, without answers   (any staff)
        ├─ quiz-submit      marks an attempt and records where the person stands  (any staff)
        ├─ quiz-generate    drafts quiz questions from a module's lessons        (author)
        ├─ ai-models        the Claude models the key can use, for Settings      (admin)
        ├─ signoff          someone confirms they watched the person do the job (manager, trainer)
        ├─ mux-upload       starts a video upload for a lesson                  (author)
        ├─ mux-asset        where an uploaded video has got to                  (author)
        ├─ video-token      what the player needs to play a lesson's video      (any staff)
        ├─ lesson-delete    deletes a lesson with its video and pictures        (author)
        ├─ module-delete    deletes draft modules with their videos and pictures (author)
        └─ health           which server settings are present                   (admin)
```

- **People.** Everyone active is a learner. `profiles.roles` adds trainer, manager, author, executive and admin; a person can hold several. A profile also has a branch, a manager, a start date and one or more job roles.
- **Who sees whom** is one SQL function, `can_see_person()`: yourself, everyone below you in the manager chain, your branch if you are a trainer, and everyone if you are an executive or admin.
- **Content.** A module is one job skill. It holds lessons in order: a video, a set of step-by-step pictures, or an SOP. A module is a draft until published; publishing bumps its version and records what changed. Only authors and admins see drafts. Preview on a draft module works through the lessons without recording anything, and its Quiz step lists the question bank with the right answers marked (learners never see those). Select drafts on the Modules screen and use Action → Delete to remove them and their lessons, quiz questions, videos and pictures. Published and retired modules are kept to preserve training history; retire a published module instead of deleting it.
- **Paths and assignments.** A job role has one path: an ordered list of modules, each with an optional due figure in days after the person's start date. People are given the published modules on the paths of their job roles automatically, by database triggers (`assign_path_modules`): when they are given a job role, when a module is added to a path or a path is switched on, and when a module on a path is published. Nothing is ever taken away automatically, and changing a due figure only affects people given the module afterwards. Managers (and admins) can also assign a module by hand and remove an assignment, for the people they manage. "Check assignments" on the Paths screen (`sync_assignments()`) fills in anyone missed.
- **What to learn next.** When someone passes a module (or opens one they are already signed off on), the quiz screen offers "What to learn next": the next unfinished module on their job role's path, then the modules an author listed as related (Details tab → Related modules, kept in `module_related`). They are suggestions only: nothing is assigned or locked, and only published modules are shown (row-level security hides the rest).
- **Quizzes and sign-off.** Learners can't read the question tables. `quiz-start` hands out the questions (a random subset if the module sets "questions per attempt") with a signed token naming exactly which were given; `quiz-submit` marks those, so leaving questions out counts against the person. Being right means choosing exactly the correct options. An "order" question (`questions.kind = 'order'`) asks the learner to pick the steps that belong and put them in order: its correct options are the steps and their `position` is their place in the right sequence, the other options are decoys, `quiz-start` sends them shuffled with no position, and `quiz-submit` marks it all or nothing (exactly the right steps in exactly the right order). A module's pass mark is its own (100% unless the author changes it). The person must finish every lesson first. Passing makes them `competent`, or `quiz_passed` when the module needs a manager's sign-off; `signoff` then records the sign-off and makes them `competent`. Each module says who signs it off: the person's manager, a trainer, or either (default: the manager). Managers sign off the people they manage; trainers can sign off anyone, in any branch (training is often done over Teams), but not other trainers; administrators can sign off anyone; nobody signs themselves off. That rule is one SQL function, `can_sign_off`, which the `signoff` function asks as the caller, and the Sign-offs screen reads `signoffs_waiting()` / `signoffs_recent()` because a trainer is not limited to their own branch. Only the server writes `quiz_attempts`, `signoffs` and `competencies`. Settings can cap attempts (counted from when the module was last assigned, so assigning it again gives a fresh set) and set how many failed attempts in a row email the person's manager. A module with a refresher (`refresh_months`, left empty for most) gets an expiry date when the person becomes competent. A person is "cleared to work unsupervised" when every required-before-unsupervised module they have been given is signed off and in date.
- **Team and Overview.** Both read the `assignment_status` view: one row per assignment with where the person stands (`competent`, `awaiting_signoff`, `expired`, `overdue`, `in_progress`, `not_started`), worked out in SQL so every screen agrees. It is a security-invoker view, so row-level security applies to whoever reads it: a manager sees the people they manage, a trainer their branch, an executive or admin everyone. The screens add the numbers up in the browser, fetching in pages of 1000 (`src/lib/training.ts`). "Cleared to work unsupervised" means every required-before-unsupervised module the person has been given is `competent`.
- **Email.** Supabase creates accounts and one-time tokens but sends nothing itself. Invites and resets are sent through Microsoft Graph from `learning@vendingdirect.co.nz`. The link goes to `/set-password` and the token is spent only when the form is submitted, so a mail scanner opening the link does not use it up.
- **Video.** Uploaded videos go from the browser straight to Mux, which converts them to play on any device. Playback is private: the server issues a six-hour token per video to signed-in staff. A lesson can also link to a video hosted elsewhere, such as the unlisted YouTube walkthroughs made with the VendPortal video harness.
- **Pictures** are scaled down in the browser before upload (1600 px, JPEG) and kept in the private `content` storage bucket; the app shows them through one-hour signed links. Pictures inside an SOP are kept in the SOP's own text.
- **AI quiz questions.** "Write with AI" on a module's Quiz tab calls `quiz-generate`, which sends Claude the module's lessons: for each uploaded video, the captions Mux writes of what is said and up to 16 stills from it; the text of each SOP; the captions of each set of pictures. Videos linked from elsewhere cannot be read. Uploads ask Mux for captions up front; a video uploaded before that has them requested on the first try, and the author is told to try again in a few minutes. The questions are saved with "In quiz" unticked, so an author reads and edits them first. The model is an admin's choice in Settings (`app_settings.ai_model`, default `claude-sonnet-5`). Only the lessons' text and stills go to Anthropic, never any staff data.

## 4. Environment

| Variable | Where it comes from |
| --- | --- |
| `VITE_SUPABASE_URL` | Supabase → Project settings → API. Public; used by the app and, as the only copy of the address, by the functions |
| `VITE_SUPABASE_ANON_KEY` | Supabase → Project settings → API (the publishable key). Public. The `signoff` function also reads it, to ask the database "may this person manage that one?" as the caller, so it must be set in Netlify too |
| `SUPABASE_SECRET_KEY` | Supabase → Project settings → API (the secret key). Server only |
| `SUPABASE_PWD` | The database password, for the Supabase CLI. Local only |
| `VITE_DX_LICENCE` | The DevExtreme key in VendPortal's `.env`. It is a v26.1 key, so `devextreme` and `devextreme-vue` are pinned to `~26.1.7` in `package.json`; a newer minor version shows an "evaluation" banner. Move the key and the packages together |
| `APP_URL` | Leave blank on Netlify (it sets `URL`). Locally `netlify dev` sets `URL` too |
| `GRAPH_TENANT_ID`, `GRAPH_CLIENT_ID`, `GRAPH_CLIENT_SECRET` | An app registration in Microsoft Entra with the application permission `Mail.Send`, admin-consented |
| `GRAPH_SENDER` | `learning@vendingdirect.co.nz` |
| `MUX_TOKEN_ID`, `MUX_TOKEN_SECRET` | Mux → Settings → Access tokens, with Mux Video read and write |
| `MUX_SIGNING_KEY_ID`, `MUX_SIGNING_PRIVATE_KEY` | Mux → Settings → Signing keys. The private key is the base64 text shown once when the key is made |
| `ANTHROPIC_KEY` | An Anthropic API key, for drafting quiz questions. Deliberately not `ANTHROPIC_API_KEY`: Netlify's AI Gateway sets that one itself (with its own token) and it overrides `.env` |

**Limit the Graph app to one mailbox.** `Mail.Send` as an application permission can otherwise send as anyone in the organisation. In Exchange Online, restrict the app to `learning@vendingdirect.co.nz` (an application access policy, or RBAC for Applications).

## 5. Database

One migration, `supabase/migrations/20261219160000_init.sql`, creates all 21 tables with row-level security.

| Group | Tables |
| --- | --- |
| People | `profiles`, `branches`, `job_roles`, `profile_job_roles` |
| Content | `modules`, `module_versions`, `lessons`, `lesson_pictures` |
| Quizzes | `questions`, `question_options` |
| Paths | `paths`, `path_modules`, `assignments` |
| Progress | `lesson_progress`, `quiz_attempts`, `signoffs`, `competencies` |
| Compliance and admin | `licences`, `reminder_log`, `audit_log`, `app_settings` |

- A learner writes only their own `lesson_progress`. `quiz_attempts` and `competencies` have no write policy: only server functions write them.
- `questions` and `question_options` hold the answers, so only authors read them.
- Storage: `content` (lesson pictures; staff read, authors write) and `evidence` (sign-off photos and licence copies; no policies, reached through server functions).
- `supabase/tests/rls.test.sql` holds pgTAP policy tests. No script runs them: they need a local database, and the project only uses the hosted Supabase project.
- `src/types/database.ts` is generated from the hosted project with `npm run db:types`; regenerate it after each migration.

## 6. Deploying

Netlify, as Reports: build command `npm run build`, publish `dist`, functions in `netlify/functions` (see `netlify.toml`).

- **Site:** `vdl-learning` (https://vdl-learning.netlify.app), in the Vending Direct team, linked to this folder (`.netlify` is git-ignored).
- **Deploy:** `npx netlify deploy --build --prod`. It builds with the variables set on the site, so VITE_ values are baked in at build time; change one and redeploy. There is no git repository yet, so deploys are by hand; connecting a GitHub repository would make them automatic.
- **Variables:** every variable in `.env.example` is set on the site except `SUPABASE_PWD`, which is for the Supabase CLI on a developer machine only and must not be put on Netlify. `APP_URL` is where emailed links point: it is `https://learning.vendingdirect.co.nz`.
- **Domain:** `learning.vendingdirect.co.nz` is live. Like the other `vendingdirect.co.nz` sites, DNS is at discountdomains.co.nz with one record: `learning` CNAME `vdl-learning.netlify.app`. Netlify issues and renews the HTTPS certificate by itself, and plain http redirects to https.

## 7. Next

Day 2: quiz authoring and the quiz function, paths per job role with prerequisites, automatic assignment and due dates, sign-off with evidence, and the cleared-to-work status. See the build plan in the proposal.
