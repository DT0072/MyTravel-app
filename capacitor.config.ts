import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.kelvindt.mytravel.app',
  appName: 'MyTravel',
  webDir: 'www',
  backgroundColor: '#061957',
  server: {
    androidScheme: 'https',
    iosScheme: 'capacitor',
  },
  ios: {
    contentInset: 'never',
    allowsLinkPreview: false,
  },
  android: {
    backgroundColor: '#061957',
  },
  plugins: {
    StatusBar: {
      style: 'DARK',
      backgroundColor: '#061957',
      overlaysWebView: true,
    },
    Keyboard: {
      resizeOnFullScreen: true,
    },
    FirebaseAuthentication: {
      skipNativeAuth: true,
      providers: ['google.com'],
    },
  },
};

export default config;
