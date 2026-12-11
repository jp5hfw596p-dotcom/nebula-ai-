# TEO AI — clean Android prototype

TEO is a Slovak/English child-friendly app prototype. This clean baseline focuses on stable navigation, daily routines, parent settings and an app-level night schedule.

## Included in version 0.2.0
- Morning and evening task lists saved locally per calendar day.
- Parent settings protected by a 4–6 digit PIN stored with Android SecureStore.
- Configurable bedtime and wake time (24-hour HH:MM).
- Night screen blocks activities inside TEO until the configured wake time.
- Optional Slovak/English text-to-speech.
- Simple offline conversation placeholder and activity menu.

## Important boundaries
- This is an app prototype, not a complete operating system.
- Night mode restricts only the TEO app. It does not lock Android, other apps, settings or calls.
- The conversation in this baseline is a simple offline placeholder, not a connected or local LLM. The on-device AI model will be reintroduced only after the clean app and emulator test are stable.
- The PIN screen is a basic parent gate, not a substitute for Android parental controls or a managed-device policy.
- Emergency calling remains controlled by Android and is not blocked by TEO.

## Build and test
```bash
npm install
npx tsc --noEmit
npx expo export --platform all
npx expo prebuild --platform android --non-interactive
cd android
./gradlew assembleRelease
```

The GitHub Actions workflow on branch `teo-ai` builds the APK, installs it in an Android emulator, launches it, and uploads screenshots and diagnostics.
