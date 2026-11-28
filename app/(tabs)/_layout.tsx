import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Redirect, Tabs, router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { useI18n } from '../../src/i18n';
import { useStore } from '../../src/store';
import { colors } from '../../src/theme';

const ICONS: Record<string, [keyof typeof Ionicons.glyphMap, keyof typeof Ionicons.glyphMap]> = {
  index: ['home', 'home-outline'],
  vault: ['wallet', 'wallet-outline'],
  radar: ['radio', 'radio-outline'],
  profile: ['person', 'person-outline'],
};

function TabBar({ state, navigation }: BottomTabBarProps) {
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
  const routes = state.routes;
  const items = [routes[0], routes[1], null, routes[2], routes[3]];
  return (
    <View style={[st.bar, { paddingBottom: Math.max(insets.bottom, 10) }]}>
      {items.map((r, i) => {
        if (!r)
          return (
            <Pressable key="plus" accessibilityRole="button" accessibilityLabel={t('quick.title')} onPress={() => router.push('/quick-add')} style={st.plusWrap}>
              <View style={st.plus}>
                <Ionicons name="add" size={30} color={colors.white} />
              </View>
            </Pressable>
          );
        const focused = state.index === routes.indexOf(r);
        const [on, off] = ICONS[r.name] ?? ['ellipse', 'ellipse-outline'];
        return (
          <Pressable
            key={r.key}
            accessibilityRole="tab"
            accessibilityState={{ selected: focused }}
            onPress={() => {
              const e = navigation.emit({ type: 'tabPress', target: r.key, canPreventDefault: true });
              if (!focused && !e.defaultPrevented) navigation.navigate(r.name);
            }}
            style={st.item}
          >
            <Ionicons name={focused ? on : off} size={22} color={focused ? colors.cyan : colors.muted} />
            <Text style={[st.label, { color: focused ? colors.cyan : colors.muted }]}>{t(`tabs.${r.name}`)}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export default function TabsLayout() {
  const { mode, prefs } = useStore();
  if (!prefs.onboarded) return <Redirect href="/onboarding" />;
  if (mode === 'none') return <Redirect href="/login" />;
  return (
    <Tabs screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: colors.midnight } }} tabBar={(p) => <TabBar {...p} />}>
      <Tabs.Screen name="index" />
      <Tabs.Screen name="vault" />
      <Tabs.Screen name="radar" />
      <Tabs.Screen name="profile" />
    </Tabs>
  );
}

const st = StyleSheet.create({
  bar: { flexDirection: 'row', backgroundColor: colors.navy, borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 8 },
  item: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 3, minHeight: 48 },
  label: { fontSize: 11, fontWeight: '600' },
  plusWrap: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  plus: { width: 50, height: 50, borderRadius: 25, backgroundColor: colors.electric, alignItems: 'center', justifyContent: 'center', shadowColor: colors.electric, shadowOpacity: 0.5, shadowRadius: 10, shadowOffset: { width: 0, height: 2 }, elevation: 6 },
});
