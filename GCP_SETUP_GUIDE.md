# Google Cloud & Gemini Setup Guide (`GCP_SETUP_GUIDE.md`)

> **Who this guide is for:** Kedar Jadhav (solo builder — existing GCP account, Windows 11, Node v22.17.1, Docker 29.4.2, Git 2.48.1 installed; `gcloud` CLI not yet installed).
> **Purpose:** Complete all pre-event Google Cloud & Google AI Studio readiness steps **before Saturday, Dec 5, 2026**, including the organizer-required test Cloud Run deployment (`cloudrun-smoke-test/`).

---

## 1. Prerequisites Checklist

Before starting, confirm you have:
- [ ] An active **Google Cloud account** with a **Billing Account** enabled (required by Cloud Run & Cloud Build even within free-tier quotas).
- [ ] A **Google AI Studio account** (`https://aistudio.google.com`) for generating your `GEMINI_API_KEY`.
- [ ] Local tools already verified on Windows: `node -v` (`v22.17.1+`), `git --version` (`2.48+`), `docker --version` (`29.4+`).

---

## 2. Step 1 — Create/Select Your GCP Project & Verify Billing

1. Open the [Google Cloud Console](https://console.cloud.google.com/).
2. Click the project selector in the top bar → **New Project**:
   - **Project name:** `ITC-Lock DevFest 2026`
   - **Project ID:** e.g., `itc-lock-devfest-2026` *(note your exact Project ID; GCP may append digits if taken)*.
3. Open **Billing** in the left navigation menu and confirm your active Billing Account is linked to `itc-lock-devfest-2026`.

---

## 3. Step 2 — Install `gcloud` CLI on Windows (or Use Cloud Shell)

You have two options. **Option A** installs `gcloud` locally on Windows so you can deploy directly from your laptop during the Dec 5 Metro sprint. **Option B** works immediately in any browser with zero local install.

### Option A: Install `gcloud` CLI on Windows (Recommended for Dec 5)

Open **PowerShell** (outside any restricted sandbox) and run:

```powershell
winget install Google.CloudSDK
```

*(Alternative: Download `GoogleCloudSDKInstaller.exe` from [cloud.google.com/sdk/docs/install](https://cloud.google.com/sdk/docs/install) and run the graphical installer.)*

Close and reopen PowerShell, then verify installation and authenticate:

```powershell
gcloud --version
gcloud auth login
gcloud config set project itc-lock-devfest-2026
gcloud config set run/region asia-south1
```

> **Why `asia-south1`?** `asia-south1` is Mumbai — the lowest-latency Google Cloud region to Pune for both live Metro testing and jury evaluation.

### Option B: Browser Fallback — Google Cloud Shell (Zero Install)

If Windows installation is blocked or slow:
1. Open [https://shell.cloud.google.com/](https://shell.cloud.google.com/) inside your GCP Console.
2. Clone your repo inside Cloud Shell:
   ```bash
   git clone https://github.com/KedarJ10-design/itc-lock.git
   cd itc-lock
   gcloud config set project itc-lock-devfest-2026
   gcloud config set run/region asia-south1
   ```

---

## 4. Step 3 — Enable Required Google Cloud APIs

Run this single command in Windows PowerShell (or Cloud Shell) to enable **Cloud Run**, **Cloud Build** (builds your container remotely from source), and **Artifact Registry** (stores the built container image):

```powershell
# Windows PowerShell (single line)
gcloud services enable run.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com
```

```bash
# macOS / Linux / Cloud Shell (multiline)
gcloud services enable \
  run.googleapis.com \
  cloudbuild.googleapis.com \
  artifactregistry.googleapis.com
```

Verify they are enabled:

```bash
gcloud services list --enabled --filter="name:(run.googleapis.com OR cloudbuild.googleapis.com OR artifactregistry.googleapis.com)"
```

Expected output shows all three services listed as `ENABLED`.

---

## 5. Step 4 — Obtain `GEMINI_API_KEY` from Google AI Studio

1. Visit [Google AI Studio — API Keys](https://aistudio.google.com/app/apikey).
2. Sign in with your Google account and click **Create API key**.
3. Select your GCP project (`itc-lock-devfest-2026`) or create a key in a new project.
4. Copy the generated key (`AIza...`).
5. Store it locally in `.env` (which is gitignored — **never commit it to GitHub**):

```powershell
Copy-Item .env.example .env
# Then edit .env and replace your_google_ai_studio_api_key_here with your real key
```

*(Optional quick test with `curl` to confirm your key works with `gemini-2.5-flash`:)*

```bash
curl "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=YOUR_GEMINI_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"contents":[{"parts":[{"text":"Reply with JSON: {\"ok\":true}"}]}]}'
```

---

## 6. Step 5 — Run the Pre-Event Cloud Run Smoke-Test Deployment

The hackathon organizers require **at least one test Cloud Run deployment completed before Dec 5**. This repository includes `cloudrun-smoke-test/` specifically for that check without writing any prototype app code beforehand.

From the repository root (`c:\Users\Admin\Downloads\metro`):

```bash
cd cloudrun-smoke-test
gcloud run deploy itc-lock-smoke \
  --source . \
  --region asia-south1 \
  --allow-unauthenticated
```

When prompted `Allow unauthenticated invocations to [itc-lock-smoke]? (y/N)?`, enter `y` (or if prompted to create the Artifact Registry repository `cloud-run-source-deploy`, enter `y`).

### Verify the Live Smoke-Test URL

`gcloud` outputs a public HTTPS URL such as `https://itc-lock-smoke-xxxxxxxxxx-el.a.run.app`. Test both `/` and `/health`:

```bash
curl https://itc-lock-smoke-xxxxxxxxxx-el.a.run.app/health
```

Expected `200 OK` JSON response:

```json
{
  "status": "ok",
  "service": "itc-lock-smoke",
  "phase": "pre-event-readiness",
  "compliance": "Plan and sketch beforehand; prototype built on 5 Dec",
  "port": 8080,
  "timestamp": "2026-12-03T14:45:00.000Z"
}
```

---

## 7. Step 6 — Dec 5 Live Sprint Production Deploy Reference

On **Saturday, Dec 5, 2026** (target deploy window: **1:15 PM – 1:45 PM IST**, well before the 2:00 PM freeze), after building the Next.js 15 + SQLite + `@google/genai` prototype in the root project, deploy with:

```bash
gcloud run deploy itc-lock \
  --source . \
  --region asia-south1 \
  --port 8080 \
  --memory 1Gi \
  --min-instances 1 \
  --max-instances 3 \
  --allow-unauthenticated \
  --set-env-vars "NODE_ENV=production,GEMINI_API_KEY=YOUR_ACTUAL_KEY,DATABASE_PATH=/tmp/itc-lock.db"
```

> **Smart Use of $5 GCP Credits (`--min-instances 1` during Judging):** Keeping 1 warm instance during the 3-hour judging window (~$0.15) eliminates Cloud Run cold starts and keeps `/tmp/itc-lock.db` persistent across judge demos. After judging ends at 5:00 PM, scale back to zero (`gcloud run services update itc-lock --region asia-south1 --min-instances 0`).

> **Note on SQLite in Cloud Run:** Cloud Run containers have an ephemeral writable filesystem (`/tmp` in memory) and persist `/app` read-only layers baked into the image. On Dec 5, auto-seeding SQLite on cold boot from the baked-in `fixtures/` directory (e.g., copying/initializing to `/tmp/itc-lock.db` if absent) guarantees every new Cloud Run instance starts demo-ready in `<100ms`.

---

## 8. Pre-Event Readiness Checklist for Kedar

- [ ] `gcloud --version` returns current SDK version
- [ ] `run.googleapis.com`, `cloudbuild.googleapis.com`, `artifactregistry.googleapis.com` enabled
- [x] `GEMINI_API_KEY` verified working with `gemini-3.5-flash-lite` & `gemini-3.5-flash`
- [ ] `itc-lock-smoke` deployed to `asia-south1` and `/health` returned `200 OK` JSON
- [ ] Keep `itc-lock-smoke` URL handy in case Stage 1 / organizer check asks for proof of Cloud Run readiness
