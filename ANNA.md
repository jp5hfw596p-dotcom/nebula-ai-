# ANNA AI Assistant — development branch

This branch adds an ANNA assistant interface to the NEBULA AI repository without changing the `main` branch.

## Open ANNA

- Sign in to NEBULA AI first.
- Open `/anna` on the same deployment.
- ANNA uses the existing authenticated session and the server-side `OPENAI_API_KEY`.
- API endpoint: `POST /api/anna/chat`.

## Included in this first implementation

- Separate ANNA page at `static/anna.html`.
- Authenticated chat endpoint with an ANNA-specific system instruction.
- Browser speech input where supported by the browser and microphone permissions.
- Browser speech output using SpeechSynthesis.
- Local-only image preview for a reference photo (JPG, PNG, WebP, max 15 MB).

## Important limitations

This is a first working foundation, not the complete autonomous desktop assistant.

- The hologram is currently a CSS visual prototype, not a rigged 3D character.
- The selected photo stays in the browser as a local preview; it is not uploaded or used to generate an avatar.
- ANNA cannot see the screen, move the mouse, type into other apps, manage files, install software, or change operating-system settings.
- No background autonomous actions are implemented. The chat must not claim to have performed device actions.
- The existing NEBULA account/session system protects ANNA's chat endpoint.

## Configuration

Uses the existing NEBULA environment variables:

- `OPENAI_API_KEY`
- `OPENAI_MODEL` (defaults to `gpt-4.1-mini`)
- Existing authenticated NEBULA session and database

Never commit API keys or setup secrets.

## Local verification

```bash
pip install -r requirements.txt
python -m compileall -q app.py
uvicorn app:app --reload
```

Sign in at `http://127.0.0.1:8000`, then open `http://127.0.0.1:8000/anna`.
