import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.mytravel.app',
  appName: 'MyTravel',
  webDir: 'www',
  backgroundColor: '#061957',
  server: {
    androidScheme: 'https',
    iosScheme: 'capacitor',
  },
  ios: {
    contentInset: 'automatic',
    allowsLinkPreview: false,
  },
  android: {
    backgroundColor: '#061957',
  },
  plugins: {
    StatusBar: {
      style: 'DARK',
      backgroundColor: '#061957',
      overlaysWebView: false,
    },
    Keyboard: {
      resizeOnFullScreen: true,
    },
  },
};

export default config;
