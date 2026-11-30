// Extends app.json with build-time monetization settings.
// Real AdMob app IDs come from environment variables (GitHub secrets);
// without them Google's official TEST app IDs are used, so test builds
// never show live ads and never crash for a missing ID.
const TEST_ANDROID_APP_ID = 'ca-app-pub-3940256099942544~3347511713';
const TEST_IOS_APP_ID = 'ca-app-pub-3940256099942544~1458002511';

module.exports = ({ config }) => ({
  ...config,
  plugins: [
    ...(config.plugins ?? []),
    'expo-iap',
    [
      'react-native-google-mobile-ads',
      {
        androidAppId: process.env.ADMOB_ANDROID_APP_ID || TEST_ANDROID_APP_ID,
        iosAppId: process.env.ADMOB_IOS_APP_ID || TEST_IOS_APP_ID,
        delayAppMeasurementInit: true,
        userTrackingUsageDescription: 'LIFEKEY shows non-personalised ads to free users. Your documents are never used for advertising.',
      },
    ],
  ],
  extra: {
    ...(config.extra ?? {}),
    adsMode: process.env.ADMOB_ANDROID_APP_ID ? 'live' : 'test',
  },
});
