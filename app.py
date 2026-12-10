import os
from pathlib import Path
from typing import List, Literal

from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from openai import OpenAI
from pydantic import BaseModel, Field

load_dotenv()
BASE_DIR = Path(__file__).resolve().parent
app = FastAPI(title="NEBULA AI", version="0.1.0")
app.mount("/static", StaticFiles(directory=BASE_DIR / "static"), name="static")


class Message(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(min_length=1, max_length=12000)


class ChatRequest(BaseModel):
    messages: List[Message] = Field(min_length=1, max_length=40)


@app.get("/")
def home():
    return FileResponse(BASE_DIR / "static" / "index.html")


@app.get("/api/health")
def health():
    return {"status": "ok", "name": "NEBULA AI", "configured": bool(os.getenv("OPENAI_API_KEY"))}


@app.post("/api/chat")
def chat(request: ChatRequest):
    api_key = os.getenv("OPENAI_API_KEY")
    if not api_key:
        raise HTTPException(status_code=503, detail="AI nie je nakonfigurovaná. Nastav OPENAI_API_KEY v súbore .env.")
    try:
        client = OpenAI(api_key=api_key)
        response = client.chat.completions.create(
            model=os.getenv("OPENAI_MODEL", "gpt-4.1-mini"),
            messages=[
                {"role": "system", "content": (
                    "You are NEBULA AI, a clear, capable and helpful AI assistant. "
                    "Reply in the language used by the user. Be accurate and say when you are unsure."
                )},
                *[m.model_dump() for m in request.messages],
            ],
            temperature=0.7,
        )
        answer = response.choices[0].message.content
        return {"reply": answer or "Nepodarilo sa vytvoriť odpoveď."}
    except Exception as exc:
        # Do not expose credentials or internal tracebacks to the browser.
        print(f"NEBULA AI request failed: {type(exc).__name__}: {exc}")
        raise HTTPException(status_code=502, detail="AI služba momentálne neodpovedá. Skontroluj API kľúč a pripojenie.") from exc
