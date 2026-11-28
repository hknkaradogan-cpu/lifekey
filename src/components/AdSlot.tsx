import React from 'react';
import { ADS_ENABLED, AD_FREE_PLACEMENTS } from '../lib/monetization';
import { useStore } from '../store';

/**
 * Reserved ad placement. Renders nothing for Premium users, on sensitive
 * screens, or while AdMob is not configured. When AdMob is enabled, mount a
 * non-personalised BannerAd here (no document data is ever used for targeting).
 */
export function AdSlot({ placement }: { placement: string }) {
  const { isPremium } = useStore();
  if (!ADS_ENABLED || isPremium || AD_FREE_PLACEMENTS.has(placement)) return null;
  return null;
}
