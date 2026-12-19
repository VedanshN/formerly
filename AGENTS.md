# AGENTS.md — Formerly: Extension-to-Website Migration Guide

This document defines the scope, architecture, and step-by-step migration procedure for removing the browser extension (`extension/`) and consolidating **Formerly** into a single web application powered by `landing/` (React + TypeScript + Vite) and `backend/` (Express + OpenAI).

---

## 1. Decision & Goal

- **Decision:** Remove the Chrome/Firefox MV3 browser extension (`extension/`) entirely.
- **Reason:** Avoid maintaining separate browser extension OAuth configurations, store listings, and cross-browser polyfills in favor of a single web-only architecture using one standard Google OAuth Web Application client.
- **Target Architecture:**
  - `landing/` — Single Vercel deployment containing the React web app (marketing + interactive Form Generator UI) **and** the serverless API route (`landing/api/generate-form.js`).
  - `extension/` — **Deleted**.
  - `backend/` — **Deleted** (merged into `landing/api/generate-form.js`).

> [!IMPORTANT]
> Do not delete `landing/public/googleb986cbd14b049ab6.html` or the `google-site-verification` meta tag in `landing/index.html`. These are used for Google domain verification.

---

## 2. Current Codebase Inventory

### `extension/` (To Be Removed)
| File | Role | Migration Action |
| --- | --- | --- |
| `extension/manifest.json` | MV3 manifest (`identity` permission, hardcoded Chrome `oauth2.client_id`, `host_permissions` for `https://cnhraouen4vy98avav8nqy8rsm4c.vercel.app/` and `https://forms.googleapis.com/`, `gecko.id`) | Delete. Do **not** reuse the Chrome Extension OAuth `client_id` for the web app. |
| `extension/background.js` | OAuth token retrieval (Chrome `chrome.identity.getAuthToken`, Firefox `launchWebAuthFlow`), token validation (`oauth2.googleapis.com/tokeninfo`), `handleGenerateForm(prompt)`, `buildBatchUpdates(aiData)` | **Port core logic** (`validateToken`, form creation, `buildBatchUpdates`, `batchUpdate`) to `landing/src/`. Replace extension OAuth and `browser.tabs.create`. |
| `extension/js/popup.js` | Auth-state UI machine (`check_auth` → `authenticate` → `generate_form`), prompt handling, status display | **Port UX flow** into a React component inside `landing/src/`. |
| `extension/static/popup.html` | Popup UI, Archival Modernism CSS tokens, and 4 quick-prompt chips (`Event RSVP`, `Feedback survey`, `Job application`, `Scheduling poll`) | **Port prompt chips & UX** to React. Design tokens already match `landing/src/index.css`. |
| `extension/js/browser-polyfill.js` | `webextension-polyfill` runtime script | Delete (no longer needed). |
| `extension/env.example.js` | Extension env template (`GOOGLE_CLIENT_ID_CHROME`, `GOOGLE_CLIENT_ID_FIREFOX`, `API_URL`) | Delete; replace with Vite env vars in `landing/.env.example`. |
| `extension/package.json`, `package-lock.json`, `.gitignore`, `static/icon*.png` | Extension metadata & assets (`icon.png` is 0 bytes; `landing/public/formerly.png` is the valid icon) | Delete. |

### `backend/` (Keep & Update)
| File | Role | Migration Action |
| --- | --- | --- |
| `backend/server.js` | Express 5 server exposing `POST /api/generate-form` using `openai` (`gpt-4o-mini`, `response_format: { type: "json_object" }`) | **Update CORS** to allow the web app's production origin (currently rejects everything except `!origin`, `chrome-extension://`, `moz-extension://`, and `http://localhost`). |
| `backend/package.json` | Dependencies (`cors`, `dotenv`, `express`, `openai`) | Keep. Optionally add `"start": "node server.js"` and fix `"main": "index.js"` → `"server.js"`. |

### `landing/` (Keep & Expand into Web App)
| File | Current State | Migration Action |
| --- | --- | --- |
| `landing/src/App.tsx` | Renders `Navbar`, `Hero`, `HowItWorks`, `Features`, `UseCases`, `Footer` | Mount the new interactive Form Generator section/modal/view (or route) and wire CTAs to it. |
| `landing/src/index.css` | Defines the shared design tokens (`--ink`, `--ink-soft`, `--ink-border`, `--parchment`, `--parchment-dim`, `--lime`, `--white`, `DM Serif Display`, `Geist Mono`, `Instrument Sans`) | Reuse as-is for the generator UI. |
| `landing/src/components/Navbar.tsx` | `"Get Extension"` button → `https://chrome.google.com/webstore` | Change to open/scroll to the web app generator (e.g., `"Open App"` / `"Try It"`). |
| `landing/src/components/Hero.tsx` | `"Chrome Extension"` eyebrow, `"Add to Chrome"` button → Chrome Web Store, `"No account required"` note | Update eyebrow to `"Web App"`, CTA to launch/scroll to generator, and clarify that users sign in with Google. |
| `landing/src/components/HowItWorks.tsx` | References Chrome toolbar, `chrome.identity.getAuthToken()`, and extension popup | Rewrite steps for the web flow (e.g., Sign in with Google → Describe your form → Open in Drive). |
| `landing/src/components/Features.tsx` | `"Install, sign in, go."` | Update copy to remove "install" language (e.g., `"Open, sign in, go."`). |
| `landing/src/components/UseCases.tsx` | `"Add to Chrome — it's free"` button → Chrome Web Store | Change CTA to launch/scroll to generator. |
| `landing/src/components/Footer.tsx` | Links to `/privacy.html`, GitHub, License | Keep. |
| `landing/public/privacy.html` | Explicitly says `"Formerly browser extension"`, `"extension's stated functionality"`, and `chrome.identity` | Update wording to refer to the Formerly **web application** and browser/in-memory OAuth handling via Google Identity Services. |
| `landing/index.html` | Fonts, title, `google-site-verification` meta tag | Keep existing tags. Add Google Identity Services script if loading GIS via `<script src="https://accounts.google.com/gsi/client" async defer></script>`. |

### Root Files
| File | Migration Action |
| --- | --- |
| `.gitignore` | Optionally clean up extension-specific entries (`*.crx`, `.env.js`). Keep `.env`, `.env.local`, `node_modules/`, `dist/`. |
| `LICENSE` | Keep (GPL-3.0). |

---

## 3. Technical Contract to Preserve

### Backend Endpoint: `POST /api/generate-form`
- **Production URL (referenced in `extension/manifest.json`):** `https://cnhraouen4vy98avav8nqy8rsm4c.vercel.app/api/generate-form` (verify current deployment URL before finalizing).
- **Request body:** `{ "prompt": string }`
- **Response schema (JSON):**
  ```json
  {
    "title": "string",
    "description": "string",
    "questions": [
      {
        "title": "string",
        "type": "SHORT_ANSWER | PARAGRAPH | MULTIPLE_CHOICE | CHECKBOXES | DROPDOWN | SCALE | SECTION_HEADER",
        "options": ["string"],
        "scale": { "low": 1, "high": 5, "lowLabel": "Poor", "highLabel": "Excellent" },
        "description": "string"
      }
    ]
  }
  ```

### Google Forms API Mapping (`buildBatchUpdates`)
Port the exact mapping from `extension/background.js`:
1. If `aiData.description` is present, push an `updateFormInfo` request with `updateMask: "description"`.
2. For each item in `aiData.questions` (at `location: { index }`):
   - `SECTION_HEADER` → `item.pageBreakItem = {}` (attach `item.description` if present).
   - `SHORT_ANSWER` → `item.questionItem.question.textQuestion = {}`.
   - `PARAGRAPH` → `item.questionItem.question.textQuestion = { paragraph: true }`.
   - `SCALE` → `item.questionItem.question.scaleQuestion = { low: q.scale?.low ?? 1, high: q.scale?.high ?? 5, lowLabel: q.scale?.lowLabel || "", highLabel: q.scale?.highLabel || "" }`.
     - Note: Google Forms API requires `low` to be `0` or `1`, and `high` to be `2`–`10`.
   - `MULTIPLE_CHOICE` / `CHECKBOXES` / `DROPDOWN` → `choiceQuestion` with `type` mapped to `RADIO` / `CHECKBOX` / `DROP_DOWN`, and `options` mapped to `{ value: opt }` (fallback `["Option 1"]`).
   - Unknown `type` → fallback to `textQuestion = {}`.
3. Form creation sequence:
   1. `POST https://forms.googleapis.com/v1/forms` with `{ info: { title: aiFormData.title || "Untitled Form" } }` and `Authorization: Bearer <token>`.
   2. Handle `401` by clearing the in-memory token and prompting the user to sign in again.
   3. `POST https://forms.googleapis.com/v1/forms/${formId}:batchUpdate` with `{ requests: updates }`.
   4. Open `https://docs.google.com/forms/d/${formId}/edit` in a new tab (`window.open(editUrl, "_blank", "noopener,noreferrer")`). Note: show a direct clickable link as fallback in case a popup blocker intercepts `window.open` after async `fetch` calls.

### Google OAuth Scope
- Required scope: `https://www.googleapis.com/auth/forms.body`
- Token validation endpoint: `GET https://oauth2.googleapis.com/tokeninfo?access_token=${token}`

---

## 4. Web OAuth Strategy (Replacing `chrome.identity`)

Replace both `getTokenChrome` and `getTokenFirefox` with **Google Identity Services (GIS)** Token Client in the browser:

- **Google Cloud Console setup (manual, done by repo owner):**
  1. Create or configure an OAuth 2.0 Client ID of type **Web application** (do **not** use the Chrome Extension Client ID).
  2. Add **Authorized JavaScript origins**:
     - `http://localhost:5173` (Vite dev server)
     - The deployed production origin (e.g., `https://<your-site>.vercel.app` or custom domain)
  3. Ensure the **Google Forms API** is enabled and the `https://www.googleapis.com/auth/forms.body` scope is listed on the OAuth consent screen.
- **Client-side flow:**
  - Load `https://accounts.google.com/gsi/client` in `landing/index.html`.
  - Initialize with `google.accounts.oauth2.initTokenClient({ client_id: import.meta.env.VITE_GOOGLE_CLIENT_ID, scope: "https://www.googleapis.com/auth/forms.body", callback })`.
  - Store the returned `access_token` **in memory only** (React state/ref). Do not persist access tokens to `localStorage` or send them to `backend/`.
  - Check token validity with `tokeninfo` or handle `401` responses by clearing state and prompting re-authentication.

### Required Environment Variables (`landing/.env` & `landing/.env.example`)
```env
VITE_GOOGLE_CLIENT_ID=YOUR_WEB_APP_OAUTH_CLIENT_ID.apps.googleusercontent.com
# Optional override; defaults to same-origin /api/generate-form
# VITE_API_URL=/api/generate-form

# Server-side only (set in Vercel Project Settings — never prefix with VITE_)
GEMINI_API_KEY=YOUR_GEMINI_API_KEY
```

---

## 5. Step-by-Step Migration Procedure

1. **Port core Forms & AI logic into `landing/src/lib/`**
   - Create `landing/src/lib/forms.ts` containing `buildBatchUpdates`, `createGoogleForm`, and `generateFormStructure` (calling `import.meta.env.VITE_API_URL`).
   - Create `landing/src/lib/auth.ts` wrapping Google Identity Services `initTokenClient`, token validation, and logout/clear-token helpers.
   - Add strong TypeScript interfaces matching the AI JSON schema.

2. **Build the interactive generator UI in `landing/src/components/`**
   - Create a generator component (e.g., `FormGenerator.tsx` + CSS) reusing the existing Archival Modernism tokens from `landing/src/index.css`.
   - Port the 4 quick-prompt chips from `extension/static/popup.html`:
     - `Event RSVP`
     - `Feedback survey`
     - `Job application`
     - `Scheduling poll`
   - States to handle cleanly: signed out, authenticating, ready, generating (AI + Forms API progress), success (include a direct clickable link to `https://docs.google.com/forms/d/${formId}/edit` alongside `window.open`), and error (including expired token / `401`).

3. **Integrate generator into `landing/src/App.tsx` and update marketing copy**
   - Mount the generator section (e.g., `#app`) or modal in `landing/src/App.tsx`.
   - Update `Navbar.tsx`, `Hero.tsx`, `HowItWorks.tsx`, `Features.tsx`, and `UseCases.tsx` to remove Chrome Web Store links and extension-specific terminology.
   - Add `landing/index.html` GIS `<script>` tag and create `landing/.env.example`.

4. **Update `landing/public/privacy.html`**
   - Replace references to the browser extension and `chrome.identity` with the web application and Google Identity Services.
   - Keep the Google API Services User Data Policy / Limited Use disclosure intact.

5. **Update `backend/server.js` CORS configuration**
   - Add the production web app origin to the allowed CORS origins list (e.g., via `process.env.ALLOWED_ORIGINS` comma-separated env var + `http://localhost` for dev).
   - Remove `chrome-extension://` and `moz-extension://` allowances once `extension/` is removed.
   - Optionally fix `backend/package.json` (`"main": "server.js"`, add `"start": "node server.js"`).

6. **Delete `extension/`**
   - Remove the entire `extension/` directory once all logic and prompt chips are ported.
   - Optionally remove `*.crx` and `.env.js` from root `.gitignore`.

7. **Verify**
   - From `landing/`: run `npm run build` and `npm run lint` — both must pass with zero errors.
   - Search the repository for leftover extension references (`chrome-extension`, `moz-extension`, `chrome.identity`, `webextension-polyfill`, `chrome.google.com/webstore`, `popup.html`) and confirm none remain.
   - Manually test end-to-end with a Web Application OAuth Client ID and running `backend/server.js`:
     - Sign in via GIS popup.
     - Submit a prompt (and test a quick-prompt chip).
     - Confirm form creation and `batchUpdate` succeed for all question types (`SHORT_ANSWER`, `PARAGRAPH`, `MULTIPLE_CHOICE`, `CHECKBOXES`, `DROPDOWN`, `SCALE`, `SECTION_HEADER`).
     - Confirm the generated form link opens cleanly in Google Forms.
     - Confirm expired/invalid token (`401`) resets UI back to sign-in.

---

## 6. Known Caveats & Out-of-Scope Notes

- **Do not commit secrets:** Never commit `GEMINI_API_KEY`, `.env`, or production OAuth client credentials.
- **No quiz grading yet:** `UseCases.tsx` currently mentions `"auto-graded quiz format"`, but neither `backend/server.js` nor `buildBatchUpdates()` implements Google Forms quiz settings. Do not promise quiz auto-grading unless implemented.
- **Popup blockers:** Calling `window.open()` after async `fetch` calls can be blocked by browsers. Always render the returned `editUrl` as a visible clickable `<a>` link in the success state.
- **No backend token storage:** Keep the current stateless design — the browser talks directly to `forms.googleapis.com` with the user's short-lived GIS access token.
