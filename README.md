# NEBULA AI

NEBULA AI is a responsive Slovak-first AI chat application with a FastAPI backend and a lightweight browser interface.

## Features

- Responsive chat UI for desktop and mobile
- OpenAI API integration on the server (the API key is never sent to the browser)
- Conversation context retained while the page is open
- Health endpoint and clear configuration errors
- Docker-ready deployment

## Run locally

1. Install Python 3.11 or newer.
2. Create and activate a virtual environment.
3. Install dependencies:

   `pip install -r requirements.txt`

4. Copy `.env.example` to `.env` and set your API key:

   `OPENAI_API_KEY=your_real_api_key`

5. Start the server:

   `uvicorn app:app --reload`

6. Open http://127.0.0.1:8000

## Configuration

- `OPENAI_API_KEY` — required secret. Keep it in `.env` or deployment secrets. Never commit it.
- `OPENAI_MODEL` — optional model name; defaults to `gpt-4.1-mini`.

## API

- `GET /api/health` — service status and whether an API key is configured (does not reveal the key).
- `POST /api/chat` — accepts a list of user/assistant messages and returns `{"reply":"..." }`.

## Docker

`docker build -t nebula-ai .`

`docker run --env-file .env -p 8000:8000 nebula-ai`

## Current scope

This is the first working application foundation. It does not yet include user accounts, persistent server-side chat history, billing, or a production database. Add authentication and rate limiting before exposing it publicly.
