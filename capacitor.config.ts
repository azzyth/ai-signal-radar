import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.azzyth.equusradar',
  appName: 'Equus Radar',
  webDir: 'dist',
  android: {
    backgroundColor: '#0B121B',
    allowMixedContent: false,
  },
  server: {
    androidScheme: 'https',
    // Set CAPACITOR_SERVER_URL to your deployed Cloud Run URL when building a live APK
    ...(process.env.CAPACITOR_SERVER_URL ? { url: process.env.CAPACITOR_SERVER_URL } : {}),
  },
};

export default config;
