# TEO AI – child-friendly mobile prototype

TEO AI is a separate bilingual Slovak/English mobile app prototype for a young child.

## Current prototype
- React Native + Expo shared app for Android and iOS.
- Separate app identity: `com.teo.ai` (Android) and `com.teo.ai` (iOS).
- Slovak and English conversation; the assistant prompt asks the local model to follow the child's current language.
- Local conversation history on the device.
- Connects to an Ollama server on a trusted local Wi-Fi network.
- Tests the Ollama connection and validates private/local server addresses.
- Stores the parent PIN using the platform secure-storage API.

## Important limitations
- This is a prototype, not a finished child-safe product.
- Use only with active parent supervision.
- The system prompt is not a substitute for technical parental controls or content filtering.
- Text-to-speech is integrated using the device's installed Slovak (`sk-SK`) or Irish English (`en-IE`) system voice; speech language is selected from the reply text. The user can replay or stop speech and disable automatic spoken replies.
- The supplied child's recording is not cloned or uploaded; TEO uses the device's built-in synthetic voice. Microphone speech input, 3D avatar, and on-device offline model are not implemented.
- A basic in-app parent PIN gate now protects the settings screen and exposes a clear-history action. The PIN uses platform secure storage, but remains an in-app gate and does not replace OS-level parental controls or a production security review.
- Do not expose an unauthenticated Ollama server to the public internet.
- A production child app needs independent safety testing, parental controls, privacy review, and age-appropriate design before use.

## Run
```bash
npm install
npx expo start
```
