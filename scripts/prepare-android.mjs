import { copyFile, mkdir, readFile, writeFile, readdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const androidRoot = path.join(root, 'android');
const appRoot = path.join(androidRoot, 'app');
const javaRoot = path.join(appRoot, 'src/main/java/com/ifie/browser');
const pluginRoot = path.join(javaRoot, 'plugins');
const userscriptRoot = path.join(javaRoot, 'userscript');

if (!existsSync(path.join(appRoot, 'build.gradle'))) {
  throw new Error('Capacitor Android project was not generated. Run npx cap add android first.');
}

await mkdir(pluginRoot, { recursive: true });
await mkdir(userscriptRoot, { recursive: true });
for (const name of ['IfieWebViewPlugin.kt', 'IfieWebViewManager.kt', 'IfieVpnPlugin.kt', 'IfieVpnService.kt']) {
  await copyFile(path.join(root, 'android/native', name), path.join(pluginRoot, name));
}
for (const name of await readdir(path.join(root, 'android/native/userscript'))) {
  if (name.endsWith('.kt')) await copyFile(path.join(root, 'android/native/userscript', name), path.join(userscriptRoot, name));
}

const activityCandidates = [
  path.join(javaRoot, 'MainActivity.java'),
  path.join(javaRoot, 'MainActivity.kt'),
];
const activityPath = activityCandidates.find(existsSync);
if (!activityPath) throw new Error('Capacitor MainActivity was not found in the expected package.');

let activity = await readFile(activityPath, 'utf8');
if (activityPath.endsWith('.kt')) {
  if (!activity.includes('registerPlugin(IfieWebViewPlugin::class.java)')) {
    activity = activity.replace(
      /class MainActivity\s*:\s*BridgeActivity\(\)\s*\{/,
      'class MainActivity : BridgeActivity() {\n    override fun onCreate(savedInstanceState: android.os.Bundle?) {\n        registerPlugin(IfieWebViewPlugin::class.java)\n        registerPlugin(IfieVpnPlugin::class.java)\n        super.onCreate(savedInstanceState)\n    }'
    );
    activity = activity.replace(/^package ([^\n]+)$/m, '$&\n\nimport com.ifie.browser.plugins.IfieWebViewPlugin\nimport com.ifie.browser.plugins.IfieVpnPlugin\nimport com.ifie.browser.userscript.IfieUserscriptPlugin');
  }
} else if (!activity.includes('IfieWebViewPlugin.class')) {
  activity = activity.replace(
    /public class MainActivity extends BridgeActivity\s*\{/,
    'public class MainActivity extends BridgeActivity {\n    @Override\n    public void onCreate(android.os.Bundle savedInstanceState) {\n        registerPlugin(com.ifie.browser.plugins.IfieWebViewPlugin.class);\n        registerPlugin(com.ifie.browser.plugins.IfieVpnPlugin.class);\n        super.onCreate(savedInstanceState);\n    }'
  );
}
await writeFile(activityPath, activity);

const manifestPath = path.join(appRoot, 'src/main/AndroidManifest.xml');
let manifest = await readFile(manifestPath, 'utf8');
const permissions = [
  'android.permission.INTERNET',
  'android.permission.ACCESS_NETWORK_STATE',
  'android.permission.FOREGROUND_SERVICE',
  'android.permission.FOREGROUND_SERVICE_SPECIAL_USE',
  'android.permission.POST_NOTIFICATIONS',
];
for (const permission of permissions) {
  if (!manifest.includes(permission)) {
    manifest = manifest.replace('<manifest', '<manifest');
    manifest = manifest.replace(/(<manifest[^>]*>)/, `$1\n    <uses-permission android:name="${permission}" />`);
  }
}
if (!manifest.includes('IfieVpnService')) {
  manifest = manifest.replace(
    '</application>',
    '        <service android:name="com.ifie.browser.plugins.IfieVpnService" android:permission="android.permission.BIND_VPN_SERVICE" android:foregroundServiceType="specialUse" android:exported="false"><property android:name="android.app.PROPERTY_SPECIAL_USE_FGS_SUBTYPE" android:value="User-requested local DNS filtering service" /><intent-filter><action android:name="android.net.VpnService" /></intent-filter></service>\n        <meta-data android:name="android.webkit.WebView.EnableSafeBrowsing" android:value="true" />\n    </application>'
  );
}
await writeFile(manifestPath, manifest);

const rootGradlePath = path.join(androidRoot, 'build.gradle');
let rootGradle = await readFile(rootGradlePath, 'utf8');
if (!rootGradle.includes('kotlin-gradle-plugin')) {
  rootGradle = rootGradle.replace(
    /(classpath\s+['"]com\.android\.tools\.build:gradle:[^'"]+['"])/,
    "$1\n        classpath 'org.jetbrains.kotlin:kotlin-gradle-plugin:2.0.21'"
  );
}
await writeFile(rootGradlePath, rootGradle);

const gradlePath = path.join(appRoot, 'build.gradle');
let gradle = await readFile(gradlePath, 'utf8');
if (!gradle.includes('kotlin-android') && !gradle.includes('org.jetbrains.kotlin.android')) {
  if (/plugins\s*\{/.test(gradle)) {
    gradle = gradle.replace(/plugins\s*\{/, "plugins {\n    id 'org.jetbrains.kotlin.android'");
  } else {
    gradle = gradle.replace(
      /apply plugin: ['"]com\.android\.application['"]/,
      "$&\napply plugin: 'kotlin-android'"
    );
  }
}
if (!gradle.includes('androidx.webkit:webkit')) {
  gradle = gradle.replace(/dependencies\s*\{/, "dependencies {\n    implementation 'androidx.webkit:webkit:1.14.0'");
}
if (!gradle.includes('androidx.core:core-ktx')) {
  gradle = gradle.replace(/dependencies\s*\{/, "dependencies {\n    implementation 'androidx.core:core-ktx:1.15.0'");
}
await writeFile(gradlePath, gradle);
console.log('Android native bridge sources and manifest configured.');
