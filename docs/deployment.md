# SupportPilot Deployment Guide (Separate Hosting)

This guide covers deploying the SupportPilot **Frontend** and **Backend** as separate, decoupled services (e.g. Frontend on **Vercel** / **Netlify** and Backend on **Render**, **Railway**, or **Vercel**).

---

## 1. Architecture Overview

```mermaid
graph LR
    Browser[Client Browser]
    Frontend["Frontend (Vercel / Netlify)<br/>SPA on custom domain"]
    Backend["Backend (Render / Railway / Vercel)<br/>FastAPI on /api"]
    Mongo["MongoDB Atlas<br/>supportpilot db"]
    Google["Google OAuth 2.0<br/>accounts.google.com"]
    Gemini["Google Gemini AI<br/>gemini-3.1-flash-lite<br/>gemini-embedding-001"]

    Browser -->|Static SPA Assets| Frontend
    Browser -->|REST API Requests & JWT| Backend
    Browser -->|One-Tap / Sign-In| Google
    Backend -->|Verify ID Token| Google
    Backend -->|Read / Write Tickets & Vectors| Mongo
    Backend -->|Triage, Drafts & Embeddings| Gemini
```

---

## 2. Deploying the Backend

### Option A: Render (Recommended for Background Workers & WebSockets)
1. Go to [Render Dashboard](https://dashboard.render.com/) -> **New Web Service**.
2. Connect your Git repository.
3. Configure the service:
   - **Name**: `supportpilot-api`
   - **Root Directory**: `backend`
   - **Environment**: `Python 3`
   - **Build Command**: `pip install -r requirements.txt`
   - **Start Command**: `uvicorn app.main:app --host 0.0.0.0 --port $PORT`
   - **Health Check Path**: `/api/health`
4. Set Environment Variables:
   | Key | Value / Description |
   |---|---|
   | `APP_ENV` | `production` |
   | `DEMO_MODE` | `true` |
   | `SECRET_KEY` | *(Generate a 32+ char random string)* |
   | `MONGODB_URI` | `mongodb+srv://...` |
   | `MONGODB_DB` | `supportpilot` |
   | `GOOGLE_CLIENT_ID` | `669996052649-muu0lldmueohf1lvj04h4hiq6pnet044.apps.googleusercontent.com` |
   | `GOOGLE_CLIENT_SECRET` | `GOCSPX-...` *(Your Google OAuth Client Secret)* |
   | `LLM_PROVIDER` | `gemini` |
   | `GEMINI_API_KEY` | *(Your Gemini API Key)* |
   | `GEMINI_GENERATION_MODEL`| `gemini-3.1-flash-lite` |
   | `GEMINI_EMBEDDING_MODEL` | `gemini-embedding-001` |
   | `EMBEDDING_PROVIDER` | `gemini` |
   | `CORS_ORIGINS` | `https://*.vercel.app,https://*.netlify.app,https://your-frontend-domain.com` |
5. Note your deployed Backend URL (e.g. `https://supportpilot-api.onrender.com`).

---

## 3. Deploying the Frontend

### Option A: Vercel
1. Go to [Vercel Dashboard](https://vercel.com/new) -> **Import Project**.
2. Connect your Git repository.
3. In Project Settings:
   - **Framework Preset**: `Vite`
   - **Root Directory**: Click "Edit" and choose `frontend`.
   - **Build Command**: `npm run build`
   - **Output Directory**: `dist`
4. Add Environment Variables:
   | Key | Value |
   |---|---|
   | `VITE_API_URL` | `https://supportpilot-api.onrender.com/api` *(Your backend URL)* |
   | `VITE_GOOGLE_CLIENT_ID` | `669996052649-muu0lldmueohf1lvj04h4hiq6pnet044.apps.googleusercontent.com` |
5. Click **Deploy**. Vercel will build the frontend using `frontend/vercel.json` (SPA routing enabled).

### Option B: Netlify
1. Go to [Netlify Dashboard](https://app.netlify.com/) -> **Add new site** -> **Import an existing project**.
2. Connect your Git repository.
3. Configure Build Settings:
   - **Base directory**: `frontend`
   - **Build command**: `npm run build`
   - **Publish directory**: `frontend/dist`
4. Add Environment Variables:
   - `VITE_API_URL`: `https://supportpilot-api.onrender.com/api`
   - `VITE_GOOGLE_CLIENT_ID`: `669996052649-muu0lldmueohf1lvj04h4hiq6pnet044.apps.googleusercontent.com`
5. Click **Deploy Site**. `frontend/netlify.toml` and `frontend/public/_redirects` guarantee client-side SPA routing.

---

## 4. Google Cloud Console Configuration (OAuth)

To allow signing in with Google from your deployed frontend domain:

1. Open [Google Cloud Console - Credentials](https://console.cloud.google.com/apis/credentials).
2. Select your OAuth 2.0 Client ID:
   `669996052649-muu0lldmueohf1lvj04h4hiq6pnet044.apps.googleusercontent.com`.
3. Under **Authorized JavaScript origins**, add:
   - `http://localhost:5173`
   - `http://127.0.0.1:5173`
   - `https://your-app.vercel.app` *(Your Vercel URL)*
   - `https://your-app.netlify.app` *(Your Netlify URL)*
   - `https://your-custom-domain.com` *(If applicable)*
4. Under **Authorized redirect URIs**, add:
   - `http://localhost:5173/login`
   - `http://127.0.0.1:5173/login`
   - `https://your-app.vercel.app/login`
   - `https://your-app.netlify.app/login`
5. Click **Save**.
