# IFIE Browser — Android build

The Android wrapper is generated from Capacitor 7 during CI so the native Gradle project always matches the pinned Capacitor major version.

## Local build

Requirements: Node.js 22+, JDK 21, Android SDK (platform 35 and build-tools), and npm.

```bash
npm install
npm run build
npx cap add android
node scripts/prepare-android.mjs
npx cap sync android
cd android
./gradlew assembleDebug
cd ..
npm run android:validate
```

The validated APK is copied to `build-outputs/app-debug.apk`.

## CI

Every push to `main` and manual workflow dispatch runs `.github/workflows/build.yml`. The workflow builds the Vite bundle, generates the Capacitor Android project, installs the IFIE Kotlin plugin sources, registers both native plugins, builds the debug APK, validates its package metadata and size, and uploads the APK as the `IFIE-Android-debug` artifact.

## Native bridge

Kotlin sources remain version-controlled under `android/native`. The CI preparation script copies them into the generated Android application package and registers the plugins with Capacitor's `BridgeActivity`.

The current Android native VPN service is a DNS-configured TUN service scaffold. It does not implement a complete packet-forwarding or encrypted DNS-over-HTTPS tunnel and must not be represented as a production VPN. Android native WebView sessions are not yet embedded into the React viewport; the current UI still uses its existing iframe/reader rendering path. The APK build verifies packaging, not those unfinished browser-engine capabilities.
