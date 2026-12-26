import hashlib
import hmac
import os
import re
import secrets
import sqlite3
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import List, Literal

from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException, Request, Response
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from openai import AuthenticationError, OpenAI, RateLimitError
from pydantic import BaseModel, Field

load_dotenv()
BASE_DIR = Path(__file__).resolve().parent
DB_PATH = Path(os.getenv("NEBULA_DB_PATH", str(BASE_DIR / "nebula.db")))
SESSION_DAYS = 14
COOKIE_SECURE = os.getenv("COOKIE_SECURE", "false").lower() == "true"
PBKDF2_ROUNDS = 310_000

app = FastAPI(title="NEBULA AI", version="0.3.0")


@app.middleware("http")
async def security_headers(request: Request, call_next):
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    response.headers["Permissions-Policy"] = "camera=(), geolocation=(), microphone=(self)"
    response.headers["Content-Security-Policy"] = "default-src 'self'; script-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self' https://cdn.jsdelivr.net; manifest-src 'self'; worker-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'"
    return response


app.mount("/static", StaticFiles(directory=BASE_DIR / "static"), name="static")


def db():
    connection = sqlite3.connect(DB_PATH)
    connection.row_factory = sqlite3.Row
    return connection


def init_db():
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    with db() as con:
        con.execute("""
            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                email TEXT NOT NULL UNIQUE COLLATE NOCASE,
                password_hash TEXT NOT NULL,
                salt TEXT NOT NULL,
                created_at TEXT NOT NULL
            )
        """)
        con.execute("""
            CREATE TABLE IF NOT EXISTS sessions (
                token_hash TEXT PRIMARY KEY,
                user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                expires_at TEXT NOT NULL
            )
        """)
        con.execute("CREATE INDEX IF NOT EXISTS idx_sessions_expiry ON sessions(expires_at)")


@app.on_event("startup")
def startup():
    init_db()


def hash_password(password: str, salt: bytes) -> str:
    return hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, PBKDF2_ROUNDS).hex()


def token_digest(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def issue_session(response: Response, user_id: int):
    token = secrets.token_urlsafe(32)
    expires = datetime.now(timezone.utc) + timedelta(days=SESSION_DAYS)
    with db() as con:
        con.execute(
            "INSERT INTO sessions(token_hash,user_id,expires_at) VALUES(?,?,?)",
            (token_digest(token), user_id, expires.isoformat()),
        )
        con.execute("DELETE FROM sessions WHERE expires_at < ?", (datetime.now(timezone.utc).isoformat(),))
    response.set_cookie(
        "nebula_session", token, httponly=True, secure=COOKIE_SECURE,
        samesite="lax", max_age=SESSION_DAYS * 86400, path="/"
    )
    return token


def current_user(request: Request):
    authorization = request.headers.get("authorization", "")
    bearer = authorization[7:].strip() if authorization.lower().startswith("bearer ") else ""
    token = bearer or request.cookies.get("nebula_session")
    if not token:
        raise HTTPException(status_code=401, detail="Prihlás sa do NEBULA AI.")
    with db() as con:
        row = con.execute("""
            SELECT users.id, users.email FROM sessions
            JOIN users ON users.id = sessions.user_id
            WHERE sessions.token_hash = ? AND sessions.expires_at > ?
        """, (token_digest(token), datetime.now(timezone.utc).isoformat())).fetchone()
    if not row:
        raise HTTPException(status_code=401, detail="Relácia vypršala. Prihlás sa znova.")
    return {"id": row["id"], "email": row["email"]}


class Credentials(BaseModel):
    email: str = Field(min_length=5, max_length=254)
    password: str = Field(min_length=10, max_length=128)


class RegistrationCredentials(Credentials):
    pass


class Message(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(min_length=1, max_length=12000)


class ChatRequest(BaseModel):
    messages: List[Message] = Field(min_length=1, max_length=40)


class AnnaChatRequest(BaseModel):
    messages: List[Message] = Field(min_length=1, max_length=30)


@app.get("/")
def home():
    return FileResponse(BASE_DIR / "static" / "index.html")


@app.get("/manifest.webmanifest")
def manifest():
    return FileResponse(BASE_DIR / "static" / "manifest.webmanifest", media_type="application/manifest+json")


@app.get("/sw.js")
def service_worker():
    return FileResponse(BASE_DIR / "static" / "sw.js", media_type="application/javascript")


@app.get("/api/health")
def health():
    return {"status": "ok", "name": "NEBULA AI", "configured": bool(os.getenv("OPENAI_API_KEY"))}


@app.get("/api/registration-status")
def registration_status():
    with db() as con:
        count = con.execute("SELECT COUNT(*) FROM users").fetchone()[0]
    return {"enabled": count < 2, "remaining": max(0, 2 - count)}


@app.post("/api/register")
def register(data: RegistrationCredentials, response: Response):
    email = data.email.strip().lower()
    if not re.fullmatch(r"[^\s@]+@[^\s@]+\.[^\s@]+", email):
        raise HTTPException(status_code=400, detail="Zadaj platnú e-mailovú adresu.")
    salt = secrets.token_bytes(16)
    password_hash = hash_password(data.password, salt)
    try:
        with db() as con:
            con.execute("BEGIN IMMEDIATE")
            count = con.execute("SELECT COUNT(*) FROM users").fetchone()[0]
            if count >= 2:
                raise HTTPException(status_code=403, detail="Registrácia je uzamknutá. TEO AI už má maximálny počet dvoch účtov.")
            cursor = con.execute(
                "INSERT INTO users(email,password_hash,salt,created_at) VALUES(?,?,?,?)",
                (email, password_hash, salt.hex(), datetime.now(timezone.utc).isoformat()),
            )
            user_id = cursor.lastrowid
    except sqlite3.IntegrityError:
        raise HTTPException(status_code=409, detail="Účet s týmto e-mailom už existuje.")
    access_token = issue_session(response, user_id)
    return {"user": {"email": email}, "access_token": access_token}


@app.post("/api/login")
def login(data: Credentials, response: Response):
    email = data.email.strip().lower()
    with db() as con:
        row = con.execute("SELECT id,email,password_hash,salt FROM users WHERE email = ?", (email,)).fetchone()
    if not row:
        raise HTTPException(status_code=401, detail="Nesprávny e-mail alebo heslo.")
    expected = hash_password(data.password, bytes.fromhex(row["salt"]))
    if not hmac.compare_digest(expected, row["password_hash"]):
        raise HTTPException(status_code=401, detail="Nesprávny e-mail alebo heslo.")
    access_token = issue_session(response, row["id"])
    return {"user": {"email": row["email"]}, "access_token": access_token}


@app.get("/api/me")
def me(request: Request):
    user = current_user(request)
    return {"user": {"email": user["email"]}}


@app.post("/api/logout")
def logout(request: Request, response: Response):
    authorization = request.headers.get("authorization", "")
    bearer = authorization[7:].strip() if authorization.lower().startswith("bearer ") else ""
    token = bearer or request.cookies.get("nebula_session")
    if token:
        with db() as con:
            con.execute("DELETE FROM sessions WHERE token_hash = ?", (token_digest(token),))
    response.delete_cookie("nebula_session", path="/", httponly=True, secure=COOKIE_SECURE, samesite="lax")
    return {"ok": True}


@app.post("/api/chat")
def chat(request: ChatRequest, http_request: Request):
    current_user(http_request)
    api_key = os.getenv("OPENAI_API_KEY")
    if not api_key:
        raise HTTPException(status_code=503, detail="AI nie je nakonfigurovaná. Nastav OPENAI_API_KEY v súbore .env.")
    try:
        client = OpenAI(api_key=api_key, base_url=os.getenv("OPENAI_BASE_URL") or None)
        response = client.chat.completions.create(
            model=os.getenv("OPENAI_MODEL", "gpt-4.1-mini"),
            messages=[
                {"role": "system", "content": (
                    "You are TEO, a friendly, patient and encouraging AI companion for children. "
                    "IMPORTANT LANGUAGE RULE: Your default response language is Slovak. Always answer in natural, "
                    "grammatical Slovak, even if the app interface, system instructions, previous assistant messages, "
                    "or technical context are in English. Do not start or continue in English. Use another language "
                    "only when the user explicitly asks you to do so. If the user speaks Slovak, answer in Slovak. "
                    "Keep sentences short, clear and age-appropriate. Be kind, accurate, and admit when you are unsure. "
                    "For games and learning activities, guide the child step by step and ask only one question at a time. "
                    "Do not ask children to share passwords, addresses, phone numbers, or other private information."
                )},
                *[m.model_dump() for m in request.messages],
            ],
            temperature=0.7,
        )
        answer = response.choices[0].message.content
        return {"reply": answer or "Nepodarilo sa vytvoriť odpoveď."}
    except AuthenticationError as exc:
        print(f"NEBULA AI authentication failed: {type(exc).__name__}")
        raise HTTPException(status_code=503, detail="OpenAI API kľúč nie je platný. Skontroluj OPENAI_API_KEY v Railway.") from exc
    except RateLimitError as exc:
        print(f"NEBULA AI quota/rate limit: {type(exc).__name__}: {exc}")
        message = str(exc).lower()
        if "insufficient_quota" in message or "credit_balance_exhausted" in message or "no credits remaining" in message:
            raise HTTPException(status_code=503, detail="TEO potrebuje dostupný kredit v OpenAI API. Doplň kredit alebo nastav fakturáciu v OpenAI Billing.") from exc
        raise HTTPException(status_code=429, detail="TEO je momentálne vyťažený. Skús to o chvíľu znova.") from exc
    except Exception as exc:
        print(f"NEBULA AI request failed: {type(exc).__name__}: {exc}")
        raise HTTPException(status_code=502, detail="TEO sa teraz nevie pripojiť k AI službe. Skús to znova o chvíľu.") from exc



@app.get("/anna")
def anna_home():
    return FileResponse(BASE_DIR / "static" / "anna.html")


@app.post("/api/anna/chat")
def anna_chat(data: AnnaChatRequest, http_request: Request):
    current_user(http_request)
    api_key = os.getenv("OPENAI_API_KEY")
    if not api_key:
        raise HTTPException(status_code=503, detail="ANNA potrebuje nakonfigurovaný OPENAI_API_KEY.")
    try:
        client = OpenAI(api_key=api_key)
        response = client.chat.completions.create(
            model=os.getenv("OPENAI_MODEL", "gpt-4.1-mini"),
            messages=[
                {"role": "system", "content": (
                    "You are ANNA, a capable personal desktop and digital assistant. "
                    "Reply in the user's language, normally Slovak. Be concise, practical, honest, "
                    "and distinguish actions you can actually perform from advice. You cannot control "
                    "the user's device, inspect its screen, or change system settings unless a connected "
                    "tool explicitly provides that ability. Never claim to have performed an action you "
                    "did not perform. Ask for confirmation before consequential or destructive actions."
                )},
                *[m.model_dump() for m in data.messages],
            ],
            temperature=0.5,
        )
        return {"reply": response.choices[0].message.content or "ANNA nevytvorila odpoveď."}
    except Exception as exc:
        print(f"ANNA request failed: {type(exc).__name__}: {exc}")
        raise HTTPException(status_code=502, detail="ANNA momentálne nedostala odpoveď od AI služby.") from exc
