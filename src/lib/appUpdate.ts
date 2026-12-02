import { Alert, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as InAppUpdates from 'expo-in-app-updates';

/**
 * Google Play In-App Updates (Android only).
 *
 * - Runs only in production Android builds installed from Google Play.
 *   Sideloaded APKs and dev builds never see an update prompt.
 * - Any network or Play error is swallowed: the app keeps working offline.
 * - Immediate updates are started by Play (Play shows its own full-screen flow).
 * - Flexible updates ask first ("Update now" / "Later"). "Later" hides the prompt
 *   for that store version only; the next version prompts again.
 * - When a flexible download finishes, the library calls Play's completeUpdate(),
 *   which installs and restarts the app.
 */

const SNOOZE_KEY = 'lifekey.update.snoozedVersion';

type Translate = (key: string, vars?: Record<string, string | number>) => string;

let started = false;

export async function checkForAppUpdate(t: Translate): Promise<void> {
  if (Platform.OS !== 'android' || __DEV__ || started) return;
  started = true;
  try {
    const info = await InAppUpdates.checkForUpdate();
    if (!info.updateAvailable || info.updateInProgress) return;

    // Mandatory / high-priority update that Play allows immediately: Play takes over.
    if (info.serverUpdateType === 'IMMEDIATE' && info.immediateAllowed) {
      await InAppUpdates.startUpdate(true);
      return;
    }

    if (!info.flexibleAllowed) return;

    const snoozed = await AsyncStorage.getItem(SNOOZE_KEY).catch(() => null);
    if (snoozed === info.storeVersion) return;

    Alert.alert(
      t('update.title'),
      t('update.body', { version: info.storeVersion }),
      [
        {
          text: t('update.later'),
          style: 'cancel',
          onPress: () => {
            AsyncStorage.setItem(SNOOZE_KEY, info.storeVersion).catch(() => {});
          },
        },
        {
          text: t('update.now'),
          onPress: () => {
            InAppUpdates.startUpdate(false).catch(() => {});
          },
        },
      ],
    );
  } catch {
    // Offline, Play unavailable, or not installed from Play: stay silent.
  }
}
