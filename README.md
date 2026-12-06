# CivicAid

**CivicAid** is an inclusive, Gemini-powered assistant that turns messy real-world inputs—text, voice notes, photos, public notices, traffic or weather alerts, and medical-history notes—into clear, verified, practical next steps.

## Key Capabilities

1. **Concise Summary** of what the user's input says, with explicit provenance boundaries.
2. **Editable Key Facts, Uncertainties & Follow-Up Questions**, distinguishing:
   - **User-provided** details
   - **Sourced facts** (verified via Google Search grounding or official directories with timestamps)
   - **AI suggestions** (clearly marked to verify locally)
3. **Suggested Actions** ordered by urgency and effort (`Immediate`, `Urgent`, `Soon`, `Routine`).
4. **Relevant Resources & Services** with clickable official links, source attribution, verification status, and timestamps.
5. **Interactive Action Checklist** that users can check off, customize, save locally, copy, or export as Markdown.

## Safety & Trust Guardrails

- **Emergency Guardrail**: Shows a prominent instruction to contact local emergency services (e.g., 911) when appropriate and never implies CivicAid contacted them.
- **Medical Preparation Only**: Helps organize notes and suggest questions for a qualified clinician—never diagnoses, prescribes, or replaces professional medical care.
- **Explicit Permissions**: Asks permission before accessing microphone, camera, device location, uploaded files, or copying/exporting sensitive briefs, and provides a one-click **Clear My Data** option.
- **Honest Demo Mode**: When no `GEMINI_API_KEY` is configured on the server, CivicAid clearly indicates **Demo Mode** and provides realistic sample responses without pretending live AI verification occurred.

## Running Locally

### 1. Install dependencies
```bash
npm install
```

### 2. Configure Gemini API Key (optional for Demo Mode, required for Live Gemini)
Copy `.env.example` to `.env` and add your Google AI Studio API key:
```env
GEMINI_API_KEY=your_key_here
PORT=3001
```
CivicAid keeps `GEMINI_API_KEY` strictly on the Express server (`server/geminiService.ts`) using `@google/genai` (`gemini-4-hydrogen` via the Interactions API + `google_search` grounding).

### 3. Run in development
```bash
npm run dev
```
- Frontend: `http://localhost:5173`
- Backend API: `http://localhost:3001`

### 4. Build & run production bundle
```bash
npm run build
npm start
```

### 5. Run checks
```bash
npm run typecheck
npm test
npm run test:e2e
```

## Deploying to Google Cloud Run

CivicAid includes a multi-stage [`Dockerfile`](Dockerfile) configured for Cloud Run (`PORT=8080`, `0.0.0.0`):

1. **From Google Cloud Console (no local CLI required):**
   - Push this repository to a public GitHub repository.
   - Open **Cloud Run → Create Service → Continuously deploy from a repository (GitHub)**, select the repo, choose **Dockerfile**, allow unauthenticated invocations, and set `GEMINI_API_KEY` as a runtime environment variable (or Secret Manager secret).
2. **Or via Google Cloud Shell / `gcloud` CLI:**
   ```bash
   gcloud run deploy civicaid \
     --source . \
     --platform managed \
     --region us-central1 \
     --allow-unauthenticated \
     --set-env-vars GEMINI_API_KEY=your_api_key_here
   ```

## Deploying to Netlify

CivicAid also includes [`netlify.toml`](netlify.toml) and Netlify Functions (`netlify/functions/api-*.mts`) for `/api/health`, `/api/analyze`, `/api/analyze/stream`, and `/api/tts`:

1. Import the GitHub repository in Netlify (**Add new project → Import an existing project**).
2. Netlify auto-reads `netlify.toml` (`npm run build`, publish `dist/`, functions `netlify/functions/`).
3. *(Optional)* In **Project configuration → Environment variables**, add `GEMINI_API_KEY` (scoped to **Functions**, marked secret) for Live Gemini + Google Search grounding + Gemini 3.8 TTS; without it, the site runs in Demo Mode.
