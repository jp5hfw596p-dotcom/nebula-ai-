# ANNA Desktop

Standalone Windows desktop application shell for ANNA, built with Tauri 2 and Vite.

## Current milestone: local AI connection

- Native Tauri desktop window and separate frontend.
- Dark cyan ANNA interface.
- Optional local AI connection through Ollama at `127.0.0.1:11434`.
- Model discovery and local chat; prompts are sent only to the local Ollama service.
- No Google dependency and no cloud AI API.
- No microphone, screen capture, or operating-system control is enabled.

## Prepare local AI on Windows

1. Install Ollama from its official website: https://ollama.com
2. Open PowerShell or Windows Terminal.
3. Download a starter model:

   ```powershell
   ollama pull qwen2.5:3b
   ```

4. Keep Ollama running, then launch ANNA Desktop. It detects installed models automatically.

The 3B model is a starting point, not a guarantee of fast performance on every PC. RAM and CPU/GPU capability affect speed. The model is downloaded separately and uses disk space.

## Development prerequisites

- Node.js 20+
- Rust stable toolchain
- Tauri 2 Windows prerequisites: Microsoft C++ Build Tools and WebView2 Runtime.

## Run in development

From this directory:

```bash
npm install
npm run tauri dev
```

## Build Windows installers

```bash
npm install
npm run tauri build
```

Installers are produced under `src-tauri/target/release/bundle/`.

## Safety

The app currently exposes only two AI commands: check local model availability and send a chat prompt to the local Ollama API. It does not execute shell commands, read files, capture the screen, or control Windows. Future system capabilities must use narrow, auditable commands, explicit confirmations for consequential actions, and no stored administrator passwords.
