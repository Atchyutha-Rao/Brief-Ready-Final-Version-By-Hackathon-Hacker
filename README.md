# BriefReady

BriefReady turns an informal client request into an editable six-part project brief with an explainable clarity score, revision tracking, and handoff exports.

## What it does

- **Six editable sections**: confirmed requirements, unclear wording, missing decisions, verbatim quotes, a deliverables checklist, and client clarification questions.
- **Explainable clarity score**: recalculates as items are edited, resolved, or completed, with a reset back to the AI score.
- **Gap resolution**: turn vague wording or missing decisions into client questions, or record the decision directly.
- **Revisions**: snapshot a brief, analyse a follow-up message, and compare what changed in scope.
- **Projects library**: every saved brief in one place, with search, status filters, and a 0–100 clarity bar.
- **Handoff exports**: client clarification message, kickoff handoff, Markdown download, and copyable full brief.
- **Accounts**: Google sign-in or a username and password. Either way, the same projects, revisions, and checklists come back on any device.

The app shell has five views reached from the navigation drawer: **Home**, **Workspace**, **Projects**, **Settings**, and **Profile**. The drawer is closed by default and opens from the three-line menu button.

## Stack

- Node.js (>=22), Express 4, vanilla JavaScript
- Tailwind CSS 3.4 (CDN), inline SVG icons, no client framework
- Supabase Postgres for accounts, sessions, projects, and settings
- OpenRouter or Google Gemini for analysis
- Vercel serverless wrapper in `api/`

## Run locally

1. Install dependencies:
   ```powershell
   npm.cmd install
   ```
2. Create `.env` from `.env.example` and fill in:
   ```env
   OPENROUTER_API_KEY=your_openrouter_api_key
   # or GEMINI_API_KEY=your_gemini_api_key
   PORT=3000
   SUPABASE_URL=https://your-project-ref.supabase.co
   SUPABASE_ANON_KEY=your_publishable_or_anon_key
   ```
3. Start the server:
   ```powershell
   npm.cmd start
   ```
4. Open <http://localhost:3000>.

Use `npm.cmd run dev` for watch mode. The server is the only entry point; the browser never receives server secrets.

## Accounts and storage

Accounts use two sign-in methods that share the same app session:

- **Google** through Supabase Auth. The server starts a PKCE OAuth flow, exchanges the one-time code, verifies the Google identity, links it to an app account, and sets the same `br_session` cookie. No Supabase token reaches the browser.
- **Username + password** with bcrypt hashing inside Postgres (`pgcrypto`).
- Usernames are case-insensitive and match `^[A-Za-z0-9][A-Za-z0-9_.-]{2,31}$`.
- Passwords are 8–128 characters.
- The browser only holds an opaque `HttpOnly` cookie named `br_session` (30 days, `SameSite=Lax`, `Secure` on HTTPS). JavaScript cannot read the session token.
- The server calls `SECURITY DEFINER` RPCs (`br_signup`, `br_login`, `br_oauth_login`, `br_logout`, `br_me`, `br_state`, `br_project_put`, `br_project_delete`, `br_projects_clear`, `br_settings_put`) with the anon key.
- Tables live in the non-exposed `app` schema with RLS enabled and no anon grants. The browser cannot query them directly.
- Google accounts store the verified email and provider subject on `app.users`; the username is derived from the email and de-duplicated automatically.
- A user can store up to 60 projects, each up to roughly 400 KB.
- After eight failed password logins the account locks for 15 minutes. Auth routes also have an in-memory per-IP throttle.

For Google sign-in, enable the Google provider in Supabase **Authentication → Providers**, and add these redirect URLs in **Authentication → URL Configuration**:

- Production: `https://brief-ready-liart.vercel.app/api/auth/google/callback`
- Local: `http://localhost:3000/api/auth/google/callback`

If the local callback is not allowlisted, Google sign-in will return to the production Site URL instead. Test Google on the deployed URL.

On the first sign-in for a given user on a device, existing local projects are imported once. Afterwards the server is the source of truth and `localStorage` is only a cache.

## API

| Method | Route | Purpose |
| --- | --- | --- |
| `GET` | `/api/health` | Provider, model, `hasServerApiKey`, `accountsConfigured`. |
| `GET` | `/api/auth/session` | Current user or `null`. |
| `POST` | `/api/auth/signup` | `{ username, password }` → creates account and session. |
| `POST` | `/api/auth/login` | `{ username, password }` → session cookie. |
| `GET` | `/api/auth/google` | Starts Google OAuth (PKCE) via Supabase Auth. |
| `GET` | `/api/auth/google/callback` | Exchanges the OAuth code, links the account, sets the session cookie, redirects to `/#workspace`. |
| `POST` | `/api/auth/logout` | Clears the session cookie and session row. |
| `GET` | `/api/data` | `{ projects, settings }` for the signed-in user. |
| `POST` | `/api/data/project` | Upsert `{ project }`. |
| `DELETE` | `/api/data/project/:clientId` | Delete one project. |
| `DELETE` | `/api/data/projects` | Delete all projects for the account. |
| `POST` | `/api/data/settings` | Save active project, revision index, mode, and context. |
| `POST` | `/api/analyze` | `{ rawText, mode?, existingBrief?, followUpText?, projectMeta? }` → `{ brief, provider, modelUsed, fallbackUsed, revisionSummary? }`. |

## Project structure

```text
├── api/
│   ├── [...slug].js      # Vercel handler for single-segment /api/* routes
│   ├── auth/
│   │   └── [...slug].js  # /api/auth/session, /login, /signup, /logout
│   ├── data/
│   │   ├── [...slug].js  # /api/data, /settings, /projects
│   │   └── project/
│   │       └── [clientId].js  # DELETE /api/data/project/:clientId
│   └── index.js          # Vercel root handler
├── public/
│   └── index.html        # SPA: auth gate, app shell, five views, brief editor
├── server.js             # Express server, account API, RPC client, AI analysis
├── package.json
├── vercel.json
├── .env.example
└── README.md
```

## Deployment notes

- Production: <https://brief-ready-liart.vercel.app>
- Repository: <https://github.com/Atchyutha-Rao/Brief-Ready-By-Hackathon-Hacker>
- Deploy from this folder with `vercel --prod` (Vercel CLI) after linking the project.
- Set `OPENROUTER_API_KEY` (or `GEMINI_API_KEY`), `SUPABASE_URL`, and `SUPABASE_ANON_KEY` in the Vercel project's Production environment variables.
- Enable Google under Supabase **Authentication → Providers**, and allow the callback URL above in **Authentication → URL Configuration**.
- `PUBLIC_ORIGIN` is optional. Set it only if the app is served behind a custom domain or proxy and the forwarded host is wrong.
- Never put a Supabase service-role key in the frontend or in `public/`. Only the publishable/anon key is used.
- Behind a proxy, Express trusts the forwarded protocol so the session cookie is marked `Secure` only on HTTPS.
