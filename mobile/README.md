# ANNA Mobile (Android + iOS)

Initial React Native / Expo mobile client for ANNA. This is a separate mobile app scaffold; it does not change the desktop application or either DG OS NEBULA repository.

## Current functionality
- Shared dark cyan ANNA interface for Android and iOS.
- Chat UI and local conversation history stored on the device.
- Optional connection to an Ollama server on a trusted local Wi-Fi network.
- No Google AI or cloud AI API dependency.

## Important limitations
- The mobile app currently connects to Ollama running on the user's computer. The phone and computer must be on the same trusted Wi-Fi network, and Ollama must be configured to accept LAN connections.
- Do not expose Ollama's unauthenticated API to the public internet. Use only a trusted private network.
- A standalone on-device offline model is not yet included. Without the computer/Ollama connection, chat inference is unavailable.
- Microphone, speech output, 3D avatar, background tasks, iOS Shortcuts/App Intents, and Android system integrations are not implemented yet.
- iOS and Android do not permit unrestricted control of the whole phone by a normal third-party app.

## Development
Requires Node.js 20+.

```bash
cd mobile
npm install
npx expo start
```

Scan the development QR code with Expo Go (Android or iOS) for a preview. For installable store/device builds, configure Expo Application Services (EAS) and the required Apple/Google signing accounts. These credentials must never be committed to this repository.
