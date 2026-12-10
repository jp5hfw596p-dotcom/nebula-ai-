# TEO AI – on-device Android prototype

TEO AI is a Slovak/English child-oriented prototype for Android, configured for a Redmi A5 with 3 GB RAM.

## On-device AI
- Uses `llama.rn` (llama.cpp) for local GGUF inference.
- Model: Qwen3 0.6B Q4_K_M GGUF (about 484 MB).
- Downloads the model once into the app's private document directory.
- After the download, text inference runs locally and does not require Ollama, a PC, or internet access.
- Context is limited to 1,024 tokens and CPU threads to 2 for lower-memory devices.
- Conversation history is stored locally with AsyncStorage.
- Speech output uses the phone's installed system voices via Expo Speech.

## First use
1. Install the Android APK.
2. Open the parent settings and create/use the parent PIN.
3. Connect to Wi-Fi and download the AI model (about 484 MB).
4. Wait for the model download to finish. Then chat; internet can be turned off.
5. The model loads into RAM when the first message is sent.

## Important limitations
- The Redmi A5 has 3 GB RAM. This small model is a compromise; generation may be slow and some responses may be inaccurate.
- This build has not yet been tested on the physical Redmi A5. A successful CI build is not proof of device runtime performance.
- Text-to-speech is not offline-guaranteed; it depends on voices installed on Android. No microphone speech input or 3D avatar is included.
- This is not a finished child-safe product. Use only with active parent supervision. A system prompt and PIN screen are not robust content moderation or parental controls.
- No Google services are required by the app's AI engine. Model download requires internet once.
- Model weights are provided by the Hugging Face repository; check the upstream model license before redistribution.

## Development
```bash
npm install
npx expo prebuild --platform android --non-interactive
cd android
./gradlew assembleRelease
```
