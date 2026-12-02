import React, { useEffect, useRef } from 'react';
import { Animated, Dimensions, Easing, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import Svg, { Defs, RadialGradient, Stop, Ellipse, Circle } from 'react-native-svg';
import { KeyLogo } from '../src/components/KeyLogo';
import { BrandLine } from '../src/components/BrandLine';
import { useStore } from '../src/store';
import { useI18n } from '../src/i18n';
import { colors } from '../src/theme';

const { width, height } = Dimensions.get('window');

// Fixed star positions (deterministic, no per-render randomness).
const STARS = Array.from({ length: 40 }, (_, i) => ({ x: (i * 97) % width, y: ((i * 61) % (height * 0.55)) + 20, r: (i % 3) * 0.4 + 0.5 }));

/** Branded splash: key over a glowing horizon, then route to the right place. */
export default function Splash() {
  const { prefs, mode } = useStore();
  const { t } = useI18n();
  const fade = useRef(new Animated.Value(0)).current;
  const rise = useRef(new Animated.Value(16)).current;
  const bar = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(fade, { toValue: 1, duration: 650, useNativeDriver: true }),
      Animated.timing(rise, { toValue: 0, duration: 650, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
      Animated.timing(bar, { toValue: 1, duration: 1300, easing: Easing.inOut(Easing.quad), useNativeDriver: false }),
    ]).start();
    const timer = setTimeout(() => {
      if (!prefs.onboarded) router.replace('/onboarding');
      else if (mode === 'none') router.replace('/login');
      else router.replace('/(tabs)');
    }, 1500);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <View style={st.root} accessibilityLabel="LIFEKEY">
      <Svg width={width} height={height} style={StyleSheet.absoluteFill}>
        <Defs>
          <RadialGradient id="glow" cx="50%" cy="0%" rx="70%" ry="40%">
            <Stop offset="0" stopColor="#42D6FF" stopOpacity="0.55" />
            <Stop offset="0.35" stopColor="#269FFF" stopOpacity="0.18" />
            <Stop offset="1" stopColor="#080E1B" stopOpacity="0" />
          </RadialGradient>
          <RadialGradient id="planet" cx="50%" cy="0%" rx="60%" ry="35%">
            <Stop offset="0" stopColor="#143A6B" />
            <Stop offset="1" stopColor="#080E1B" />
          </RadialGradient>
        </Defs>
        {STARS.map((p, i) => (
          <Circle key={i} cx={p.x} cy={p.y} r={p.r} fill="#FFFFFF" opacity={0.35} />
        ))}
        <Ellipse cx={width / 2} cy={height * 0.58 + width} rx={width * 1.25} ry={width * 1.05} fill="url(#planet)" stroke="#42D6FF" strokeOpacity={0.7} strokeWidth={1.5} />
        <Ellipse cx={width / 2} cy={height * 0.58} rx={width * 0.9} ry={height * 0.18} fill="url(#glow)" />
      </Svg>
      <Animated.View style={{ alignItems: 'center', opacity: fade, transform: [{ translateY: rise }] }}>
        <KeyLogo size={130} />
        <Text style={st.word}>
          LIFE<Text style={{ color: colors.electric }}>KEY</Text>
        </Text>
        <Text style={st.slogan}>{t('brand.slogan')}</Text>
        <BrandLine style={{ marginTop: 18 }} />
      </Animated.View>
      <View style={st.track}>
        <Animated.View style={[st.fill, { width: bar.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }) }]} />
      </View>
    </View>
  );
}

const st = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.midnight, alignItems: 'center', justifyContent: 'center', paddingBottom: height * 0.12 },
  word: { color: colors.white, fontSize: 40, fontWeight: '700', letterSpacing: 6, marginTop: 22 },
  slogan: { color: colors.white, opacity: 0.85, fontSize: 15, marginTop: 8 },
  track: { position: 'absolute', bottom: 60, width: 110, height: 3, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.12)', overflow: 'hidden' },
  fill: { height: 3, backgroundColor: colors.cyan },
});
