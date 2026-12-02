import React, { useEffect } from 'react';
import { View } from 'react-native';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import * as SystemUI from 'expo-system-ui';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StoreProvider, useStore } from '../src/store';
import { I18nProvider, Lang, DICTIONARIES } from '../src/i18n';
import { colors } from '../src/theme';
import { initAds } from '../src/lib/ads';
import { checkForAppUpdate } from '../src/lib/appUpdate';
import { useI18n } from '../src/i18n';

SplashScreen.preventAutoHideAsync().catch(() => {});
SystemUI.setBackgroundColorAsync(colors.midnight).catch(() => {});

function UpdateCheck() {
  const { t } = useI18n();
  useEffect(() => {
    checkForAppUpdate(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return null;
}

function Gate() {
  const { ready, prefs, setPrefs } = useStore();
  useEffect(() => {
    if (!ready) return;
    SplashScreen.hideAsync().catch(() => {});
    initAds();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);
  if (!ready) return <View style={{ flex: 1, backgroundColor: colors.midnight }} />;
  const initial = (prefs.language in DICTIONARIES ? prefs.language : 'en') as Lang;
  return (
    <I18nProvider initial={initial} onChange={(l) => setPrefs({ language: l })}>
      <UpdateCheck />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.midnight },
          animation: 'fade_from_bottom',
        }}
      >
        <Stack.Screen name="index" options={{ animation: 'fade' }} />
        <Stack.Screen name="(tabs)" options={{ animation: 'fade' }} />
        <Stack.Screen name="quick-add" options={{ presentation: 'transparentModal', animation: 'fade' }} />
      </Stack>
    </I18nProvider>
  );
}

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: colors.midnight }}>
      <SafeAreaProvider>
        <StatusBar style="light" />
        <StoreProvider>
          <Gate />
        </StoreProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
