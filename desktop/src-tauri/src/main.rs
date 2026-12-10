#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use serde::{Deserialize, Serialize};
use std::{fs, path::PathBuf, time::Duration};
use tauri::{AppHandle, Manager};

const OLLAMA_BASE: &str = "http://127.0.0.1:11434";
const MAX_HISTORY_MESSAGES: usize = 60;
const MAX_HISTORY_CHARS: usize = 30_000;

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
struct ChatRequest {
    model: String,
    messages: Vec<ChatInput>,
    stream: bool,
}

#[derive(Serialize, Deserialize, Clone)]
struct ChatInput {
    role: String,
    content: String,
}

fn history_path(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app.path().app_data_dir()
        .map_err(|_| "Nepodarilo sa nájsť dátový priečinok aplikácie.".to_string())?;
    fs::create_dir_all(&dir)
        .map_err(|_| "Nepodarilo sa pripraviť dátový priečinok ANNA.".to_string())?;
    Ok(dir.join("conversation.json"))
}

fn validate_history(messages: &[ChatInput]) -> Result<(), String> {
    if messages.len() > MAX_HISTORY_MESSAGES {
        return Err("História obsahuje príliš veľa správ.".into());
    }
    let mut total = 0usize;
    for message in messages {
        if message.role != "user" && message.role != "assistant" {
            return Err("História obsahuje nepovolený typ správy.".into());
        }
        let length = message.content.chars().count();
        if length > 8000 {
            return Err("Jedna správa v histórii je príliš dlhá.".into());
        }
        total += length;
    }
    if total > MAX_HISTORY_CHARS {
        return Err("História je príliš veľká.".into());
    }
    Ok(())
}

#[tauri::command]
fn load_history(app: AppHandle) -> Result<Vec<ChatInput>, String> {
    let path = history_path(&app)?;
    if !path.exists() {
        return Ok(vec![]);
    }
    let raw = fs::read_to_string(path)
        .map_err(|_| "Históriu sa nepodarilo načítať.".to_string())?;
    let messages: Vec<ChatInput> = serde_json::from_str(&raw)
        .map_err(|_| "Súbor histórie je poškodený alebo neplatný.".to_string())?;
    validate_history(&messages)?;
    Ok(messages)
}

#[tauri::command]
fn save_history(app: AppHandle, messages: Vec<ChatInput>) -> Result<(), String> {
    validate_history(&messages)?;
    let path = history_path(&app)?;
    let json = serde_json::to_string(&messages)
        .map_err(|_| "Históriu sa nepodarilo pripraviť na uloženie.".to_string())?;
    fs::write(path, json)
        .map_err(|_| "Históriu sa nepodarilo uložiť.".to_string())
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
async fn chat_local(model: String, prompt: String, history: Vec<ChatInput>) -> Result<String, String> {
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
    validate_history(&history)?;

    let mut messages = vec![ChatInput {
        role: "system".into(),
        content: "Voláš sa ANNA. Odpovedaj jasne a vecne. Si lokálna desktopová asistentka. Nevykonávaj ani netvrď, že si vykonala akcie v počítači; v tejto verzii nemáš povolenie ovládať operačný systém.".into(),
    }];
    messages.extend(history.into_iter().rev().take(20).collect::<Vec<_>>().into_iter().rev());
    messages.push(ChatInput { role: "user".into(), content: prompt.into() });

    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(180))
        .build()
        .map_err(|_| "Nepodarilo sa pripraviť lokálne spojenie.".to_string())?;

    let request = ChatRequest { model, messages, stream: false };
    let response = client
        .post(format!("{OLLAMA_BASE}/api/chat"))
        .json(&request)
        .send()
        .await
        .map_err(|_| "Nepodarilo sa spojiť s Ollama na tomto počítači.".to_string())?;

    if !response.status().is_success() {
        return Err(format!("Lokálny model vrátil chybu HTTP {}.", response.status()));
    }

    let data = response.json::<ChatResponse>().await
        .map_err(|_| "Odpoveď lokálneho modelu sa nepodarilo prečítať.".to_string())?;

    data.message
        .and_then(|message| message.content)
        .filter(|content| !content.trim().is_empty())
        .ok_or_else(|| "Lokálny model vrátil prázdnu odpoveď.".into())
}

fn main() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![
            local_ai_status, chat_local, load_history, save_history
        ])
        .run(tauri::generate_context!())
        .expect("error while running ANNA Desktop");
}
