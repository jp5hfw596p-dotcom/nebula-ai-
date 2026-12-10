#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use serde::{Deserialize, Serialize};
use std::time::Duration;

const OLLAMA_BASE: &str = "http://127.0.0.1:11434";

#[derive(Serialize)]
struct LocalAiStatus {
    available: bool,
    models: Vec<String>,
    message: String,
}

#[derive(Deserialize)]
struct TagsResponse {
    models: Option<Vec<ModelInfo>>,
}

#[derive(Deserialize)]
struct ModelInfo {
    name: String,
}

#[derive(Deserialize)]
struct ChatResponse {
    message: Option<ChatMessage>,
}

#[derive(Deserialize)]
struct ChatMessage {
    content: Option<String>,
}

#[derive(Serialize)]
struct ChatRequest<'a> {
    model: &'a str,
    messages: Vec<ChatInput<'a>>,
    stream: bool,
}

#[derive(Serialize)]
struct ChatInput<'a> {
    role: &'a str,
    content: &'a str,
}

#[tauri::command]
async fn local_ai_status() -> LocalAiStatus {
    let client = match reqwest::Client::builder().timeout(Duration::from_secs(3)).build() {
        Ok(client) => client,
        Err(_) => return LocalAiStatus {
            available: false,
            models: vec![],
            message: "Nepodarilo sa pripraviť lokálne spojenie.".into(),
        },
    };

    match client.get(format!("{OLLAMA_BASE}/api/tags")).send().await {
        Ok(response) if response.status().is_success() => {
            match response.json::<TagsResponse>().await {
                Ok(data) => LocalAiStatus {
                    available: true,
                    models: data.models.unwrap_or_default().into_iter().map(|m| m.name).collect(),
                    message: "Lokálny AI runtime je dostupný.".into(),
                },
                Err(_) => LocalAiStatus {
                    available: false,
                    models: vec![],
                    message: "Lokálny runtime odpovedal neplatnými dátami.".into(),
                },
            }
        }
        _ => LocalAiStatus {
            available: false,
            models: vec![],
            message: "Ollama nie je spustená. Nainštalujte ju a stiahnite lokálny model.".into(),
        },
    }
}

#[tauri::command]
async fn chat_local(model: String, prompt: String) -> Result<String, String> {
    let prompt = prompt.trim();
    if prompt.is_empty() {
        return Err("Správa je prázdna.".into());
    }
    if prompt.chars().count() > 8000 {
        return Err("Správa je príliš dlhá (maximum 8 000 znakov).".into());
    }
    if model.trim().is_empty() || model.len() > 128 {
        return Err("Vyberte platný názov lokálneho modelu.".into());
    }

    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(180))
        .build()
        .map_err(|_| "Nepodarilo sa pripraviť lokálne spojenie.".to_string())?;

    let request = ChatRequest {
        model: &model,
        messages: vec![
            ChatInput {
                role: "system",
                content: "Voláš sa ANNA. Odpovedaj jasne a vecne. Si lokálna desktopová asistentka. Nevykonávaj ani netvrď, že si vykonala akcie v počítači; v tejto verzii nemáš povolenie ovládať operačný systém.",
            },
            ChatInput { role: "user", content: prompt },
        ],
        stream: false,
    };

    let response = client
        .post(format!("{OLLAMA_BASE}/api/chat"))
        .json(&request)
        .send()
        .await
        .map_err(|_| "Nepodarilo sa spojiť s Ollama na tomto počítači.".to_string())?;

    if !response.status().is_success() {
        return Err(format!("Lokálny model vrátil chybu HTTP {}.", response.status()));
    }

    let data = response
        .json::<ChatResponse>()
        .await
        .map_err(|_| "Odpoveď lokálneho modelu sa nepodarilo prečítať.".to_string())?;

    data.message
        .and_then(|message| message.content)
        .filter(|content| !content.trim().is_empty())
        .ok_or_else(|| "Lokálny model vrátil prázdnu odpoveď.".into())
}

fn main() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![local_ai_status, chat_local])
        .run(tauri::generate_context!())
        .expect("error while running ANNA Desktop");
}
