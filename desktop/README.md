# ANNA Desktop

A standalone Windows desktop application shell for the ANNA assistant, built with Tauri 2 and Vite.

## Current milestone: desktop shell

- Native Tauri window configuration for Windows.
- Separate desktop frontend under this directory.
- Dark cyan ANNA interface and basic local UI interactions.
- No cloud API, Google dependency, microphone capture, screen capture, or operating-system control is enabled yet.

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

## Safety direction

OS access is deliberately absent in this first milestone. Future capabilities must use narrow, auditable commands, explicit permission prompts for consequential actions, and no stored administrator passwords.
