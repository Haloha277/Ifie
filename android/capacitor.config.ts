// Capacitor configuration blueprint for IFIE Browser Android conversion
// Run `npx cap init "IFIE Browser" com.ifie.browser` & `npx cap add android` when converting to APK.

export interface IfieCapacitorConfig {
  appId: string;
  appName: string;
  webDir: string;
  server: {
    androidScheme: 'https';
    cleartext: boolean;
  };
  android: {
    allowMixedContent: boolean;
    captureInput: boolean;
    webContentsDebuggingEnabled: boolean;
  };
  plugins: {
    IfieWebView: {
      enableSafeBrowsing: boolean;
      isolatedPrivateCookieStore: boolean;
      maxActiveWebViews: number;
    };
  };
}

const capacitorConfig: IfieCapacitorConfig = {
  appId: 'com.ifie.browser',
  appName: 'IFIE Browser',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
    cleartext: false,
  },
  android: {
    allowMixedContent: false,
    captureInput: true,
    webContentsDebuggingEnabled: false,
  },
  plugins: {
    IfieWebView: {
      enableSafeBrowsing: true,
      isolatedPrivateCookieStore: true,
      maxActiveWebViews: 4,
    },
  },
};

export default capacitorConfig;
