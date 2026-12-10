# NEBULA AI

NEBULA AI is a responsive Slovak-first AI chat application with a FastAPI backend.

## Features

- Responsive chat interface for desktop and mobile
- Installable iPhone web app (PWA) with home-screen support
- One-owner registration protected by a private setup key
- User registration and sign-in using email and password
- Passwords stored as PBKDF2-HMAC-SHA256 hashes with individual random salts
- Opaque random session tokens; only token hashes are stored in SQLite
- HttpOnly, SameSite=Lax session cookie
- Authenticated AI chat using the OpenAI API (API key remains on the server)
- Docker-ready deployment

## Run locally

1. Install Python 3.11 or newer.
2. Create and activate a virtual environment.
3. Install dependencies:

   `pip install -r requirements.txt`

4. Copy `.env.example` to `.env` and set these secrets:

   - `OPENAI_API_KEY` — your OpenAI API key
   - `NEBULA_SETUP_KEY` — a long private random key (at least 16 characters); required to create the first account
   - `COOKIE_SECURE=false` for local HTTP testing; set it to `true` behind HTTPS

5. Start the server:

   `uvicorn app:app --reload`

6. Open http://127.0.0.1:8000 and create your account using the setup key.
7. On iPhone, open the deployed HTTPS address in Safari, tap Share, then Add to Home Screen.

## Configuration

- `OPENAI_API_KEY` — required secret. Keep it in `.env` or deployment secrets. Never commit it.
- `OPENAI_MODEL` — optional model name; defaults to `gpt-4.1-mini`.
- `NEBULA_DB_PATH` — optional SQLite database path; defaults to `nebula.db` in the project directory.
- `COOKIE_SECURE` — set to `true` when deployed behind HTTPS. Keep false only for local HTTP development.
- `NEBULA_SETUP_KEY` — private one-time registration key. Registration is hidden and blocked unless this secret is configured; after the first account is created, registration closes automatically. Never commit the real value.

## API

- `GET /api/health` — service status and whether an API key is configured.
- `GET /api/registration-status` — whether the one-time registration window is enabled.
- `POST /api/register` — create the single owner account using the setup key; registration then locks.
- `POST /api/login` — sign in.
- `GET /api/me` — get the current account.
- `POST /api/logout` — revoke the current session.
- `POST /api/chat` — authenticated AI chat.

## Railway deployment (private testing)

1. Connect the GitHub repository to a new Railway project and deploy from the included `Dockerfile`.
2. Add a Railway Volume mounted at `/data` so the SQLite account database survives redeploys.
3. Set these Railway variables:
   - `OPENAI_API_KEY` — your OpenAI API key
   - `OPENAI_MODEL` — `gpt-4.1-mini` (or another model available to your API project)
   - `NEBULA_SETUP_KEY` — a long random secret, at least 32 characters
   - `NEBULA_DB_PATH` — `/data/nebula.db`
   - `COOKIE_SECURE` — `true`
4. Generate a Railway domain and keep the URL private. Do not share it publicly.
5. Open the HTTPS address in Safari on iPhone, create the first account using the setup key, then use Share → Add to Home Screen.

The app does not become private merely because the GitHub repository is private. Keep the Railway URL undisclosed and retain the one-account registration lock. Anyone who knows the URL may still see the sign-in page.

## Docker

`docker build -t nebula-ai .`

`docker run --env-file .env -e NEBULA_DB_PATH=/data/nebula.db -e COOKIE_SECURE=false -p 8000:8000 -v nebula-data:/data nebula-ai`

For persistent Docker data, set `NEBULA_DB_PATH=/app/data/nebula.db` in the environment and mount a persistent volume at `/app/data`.

## Important production work still required

This is an initial account system, not a fully production-hardened identity service. Before public launch, add HTTPS, secure cookie configuration, login/registration rate limiting, email verification, password reset, CSRF protections appropriate to the deployment, backups, and monitoring. Chat history is currently held in the browser session and is not stored as a server-side account history.
