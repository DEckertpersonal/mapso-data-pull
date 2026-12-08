import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { Platform } from 'react-native';

import { AlertPrefs } from '@/state/follow';
import { supabase } from './supabase';

// Alerts are sent by the push-alerts function on the server. The phone only tells the server
// its anonymous push token and which alerts it wants per team. Nothing else is stored.

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

export type PermissionState = 'granted' | 'denied' | 'undetermined';

export async function getPermission(): Promise<PermissionState> {
  const p = await Notifications.getPermissionsAsync();
  if (p.granted) return 'granted';
  return p.canAskAgain ? 'undetermined' : 'denied';
}

export async function askPermission(): Promise<PermissionState> {
  const p = await Notifications.requestPermissionsAsync();
  return p.granted ? 'granted' : p.canAskAgain ? 'undetermined' : 'denied';
}

export type TokenResult = { token: string } | { error: string };

let cachedToken: string | null = null;

/** The Expo push token for this phone, or why there isn't one. */
export async function getPushToken(): Promise<TokenResult> {
  if (cachedToken) return { token: cachedToken };
  if (!Device.isDevice) return { error: 'Alerts only work on a real iPhone, not the simulator.' };
  const projectId = Constants.expoConfig?.extra?.eas?.projectId as string | undefined;
  if (!projectId) return { error: 'This build is not linked to an Expo project yet, so alerts are off.' };
  try {
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('default', { name: 'Alerts', importance: AndroidImportance.DEFAULT });
    }
    const { data } = await Notifications.getExpoPushTokenAsync({ projectId });
    cachedToken = data;
    return { token: data };
  } catch (e) {
    return { error: e instanceof Error ? e.message : 'Could not turn on alerts.' };
  }
}

/** Sends this phone's alert choices to the server. Teams with every alert off are left out. */
export async function syncAlertPrefs(token: string, prefs: Record<string, AlertPrefs>): Promise<void> {
  const teams = Object.fromEntries(Object.entries(prefs).filter(([, p]) => Object.values(p).some(Boolean)));
  const { error } = await supabase.rpc('push_register', { p_token: token, p_platform: Platform.OS, p_prefs: teams });
  if (error) throw new Error(error.message);
}
