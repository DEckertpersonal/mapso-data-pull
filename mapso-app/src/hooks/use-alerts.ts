import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { askPermission, getPermission, getPushToken, PermissionState, syncAlertPrefs } from '@/lib/notifications';
import { useFollow } from '@/state/follow';

/**
 * Keeps the server's copy of this phone's alert choices current: on launch, when the app
 * comes back to the front, and whenever the followed teams or alert switches change.
 * Also opens the right game when someone taps an alert.
 */
export function useAlertSync() {
  const { ready, followed, alertsFor } = useFollow();
  const key = JSON.stringify(followed.map(l => [l, alertsFor(l)]));

  useEffect(() => {
    if (!ready) return;
    let cancelled = false;
    const run = async () => {
      if ((await getPermission()) !== 'granted') return;
      const t = await getPushToken();
      if (cancelled || !('token' in t)) return;
      const prefs = Object.fromEntries(followed.map(l => [l, alertsFor(l)]));
      await syncAlertPrefs(t.token, prefs).catch(() => {
        // Tried again next launch or change.
      });
    };
    const timer = setTimeout(run, 800); // let quick toggles settle first
    const sub = AppState.addEventListener('change', s => s === 'active' && run());
    return () => {
      cancelled = true;
      clearTimeout(timer);
      sub.remove();
    };
    // `key` captures followed + alert choices.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, key]);

  // Tapping an alert opens its game, the team (standings), or the Map-SO tab (weekly recap).
  const response = Notifications.useLastNotificationResponse();
  useEffect(() => {
    const data = response?.notification.request.content.data as { league?: string; gameId?: string } | undefined;
    if (!data) return;
    if (data.league && data.gameId) {
      router.push({ pathname: '/game/[league]/[id]', params: { league: data.league, id: data.gameId } });
    } else if (data.league) {
      router.push({ pathname: '/team/[league]', params: { league: data.league } });
    } else {
      router.navigate('/club');
    }
  }, [response]);
}

/** Permission and token status for the Notifications screen. */
export function useAlertStatus() {
  const [permission, setPermission] = useState<PermissionState | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  const check = useCallback(async () => {
    const p = await getPermission();
    setPermission(p);
    if (p === 'granted') {
      const t = await getPushToken();
      setProblem('error' in t ? t.error : null);
    }
  }, []);

  useEffect(() => {
    const first = setTimeout(check, 0);
    const sub = AppState.addEventListener('change', s => s === 'active' && check());
    return () => {
      clearTimeout(first);
      sub.remove();
    };
  }, [check]);

  const request = useCallback(async () => {
    await askPermission();
    await check();
  }, [check]);

  return { permission, problem, request };
}
