import { access, copyFile, mkdir, readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);
const root = process.cwd();
const apk = path.join(root, 'android/app/build/outputs/apk/debug/app-debug.apk');
const output = path.join(root, 'build-outputs/app-debug.apk');

await access(apk);
const info = await stat(apk);
if (info.size < 100_000) throw new Error(`APK is unexpectedly small: ${info.size} bytes`);

const sdk = process.env.ANDROID_SDK_ROOT || process.env.ANDROID_HOME;
if (!sdk) throw new Error('ANDROID_SDK_ROOT or ANDROID_HOME is required for APK validation.');
const buildToolsDir = path.join(sdk, 'build-tools');
const { readdir } = await import('node:fs/promises');
const versions = (await readdir(buildToolsDir)).sort((a, b) => b.localeCompare(a, undefined, { numeric: true }));
if (versions.length === 0) throw new Error('Android build-tools are not installed.');
const aapt = path.join(buildToolsDir, versions[0], process.platform === 'win32' ? 'aapt.exe' : 'aapt');
const { stdout } = await execFileAsync(aapt, ['dump', 'badging', apk]);
if (!stdout.includes("package: name='com.ifie.browser'")) {
  throw new Error('APK package id does not match com.ifie.browser.');
}
if (!stdout.includes("application-label:'IFIE Browser'")) {
  throw new Error('APK application label is missing or incorrect.');
}
await mkdir(path.dirname(output), { recursive: true });
await copyFile(apk, output);
const copied = await stat(output);
if (copied.size !== info.size) throw new Error('Copied APK size does not match the validated APK.');
console.log(`SUCCESS: ${output} (${copied.size} bytes), package com.ifie.browser`);
