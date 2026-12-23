# IFIE Browser — Android Conversion Readiness Guide

**Brand Identity:** IFIE Browser (`com.ifie.browser`)

## Hybrid Engine Architecture
The React + TypeScript frontend communicates strictly with `BrowserEngineAdapter` (`src/engines/BrowserEngineAdapter.ts`) via `EngineFactory.ts`.

- **Web Runtime (`WebBrowserAdapter`)**: Uses Live Frame (`<iframe>`) for embed-friendly sites and Safe Reader extraction (`/api/browser/reader`) when `X-Frame-Options` or `CSP frame-ancestors` blocks iframe embedding.
- **Android APK Runtime (`AndroidWebViewAdapter`)**: Detects Capacitor Android (`window.Capacitor.isNativePlatform()`) and routes browsing directly to local on-device Android `WebView` instances via `IfieWebViewPlugin.kt` (`android/native/IfieWebViewPlugin.kt`).

## Conversion Steps (When Ready to Build APK)
1. Build the production web bundle:
   ```bash
   npm run build
   ```
2. Install Capacitor Android packages:
   ```bash
   npm install @capacitor/core @capacitor/cli @capacitor/android
   npx cap init "IFIE Browser" com.ifie.browser --web-dir=dist
   npx cap add android
   ```
3. Copy `android/native/IfieWebViewPlugin.kt`, `android/native/IfieWebViewManager.kt`, `android/native/IfieVpnService.kt`, and `android/native/IfieVpnPlugin.kt` into `android/app/src/main/java/com/ifie/browser/plugins/`, and copy `android/native/userscript/*.kt` into `android/app/src/main/java/com/ifie/browser/userscript/`. Register `IfieWebViewPlugin`, `IfieVpnPlugin`, and `IfieUserscriptPlugin` in `MainActivity.kt`.
4. Merge permissions, `BIND_VPN_SERVICE`, and `<meta-data android:name="android.webkit.WebView.EnableSafeBrowsing" android:value="true" />` from `android/native/AndroidManifest.permissions.xml`.
5. Sync and open in Android Studio:
   ```bash
   npx cap sync android
   npx cap open android
   ```

## Native Userscript Engine (`android/native/userscript/`)
- **Zero heavy dependencies**: Uses built-in `SQLiteOpenHelper` (`ifie_userscripts.db`, parameterized queries only), `HttpURLConnection` (CORS-bypassing native HTTP client for `GM_xmlhttpRequest`, `@require`, and `@resource`), `NotificationManager` (`GM_notification`), and standard `android.webkit.WebView`.
- **Supported lifecycle**: `onPageStarted` (`document-start`), `onPageFinished` (`document-body`, `document-end`, `document-idle`), plus SPA URL observer (`pushState` / `replaceState` / `popstate` + `MutationObserver`).
- **Verification note for `document-start`**: `WebViewClient.onPageStarted` is standard and dependency-free, but does not strictly guarantee JS finishes executing before the HTML parser begins. For guaranteed pre-parse injection when building the APK, verify that `androidx.webkit` is added to Gradle and register `document-start` scripts via `WebViewCompat.addDocumentStartJavaScript`.
- **Standard fingerprint posture**: Leaves `navigator.platform`, `canvas`, `WebGL`, `timezone`, and global `EventTarget.addEventListener` untouched. Disables third-party cookies, `allowFileAccess`, and `allowContentAccess`. Only overrides `userAgentString` when the user explicitly toggles Desktop mode.
- **Note**: Kotlin files in `android/native/` cannot be compiled inside the Web container; compile and verify them in Android Studio when generating the APK.

