import React from 'react';
import Svg, { Circle, Defs, LinearGradient, Path, Stop, G } from 'react-native-svg';

/** The LIFEKEY digital key symbol (same geometry as brand/symbol.svg). */
export function KeyLogo({ size = 96, mono }: { size?: number; mono?: string }) {
  const stroke = mono ?? 'url(#lkg)';
  const dot = mono ?? '#42D6FF';
  return (
    <Svg width={size} height={size} viewBox="0 0 512 512">
      <Defs>
        <LinearGradient id="lkg" x1="0" y1="40" x2="0" y2="440" gradientUnits="userSpaceOnUse">
          <Stop offset="0" stopColor="#42D6FF" />
          <Stop offset="1" stopColor="#269FFF" />
        </LinearGradient>
      </Defs>
      <G fill="none" stroke={stroke} strokeLinecap="round" strokeLinejoin="round">
        <Circle cx="256" cy="196" r="92" strokeWidth="44" />
        <Path d="M256 288 V430" strokeWidth="44" />
        <Path d="M256 360 H318 M256 414 H300" strokeWidth="40" />
        <Path d="M256 104 V58" strokeWidth="18" />
      </G>
      <Circle cx="256" cy="50" r="18" fill={dot} />
      <Circle cx="256" cy="196" r="30" fill={dot} />
    </Svg>
  );
}
