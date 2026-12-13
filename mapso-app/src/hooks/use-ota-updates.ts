import * as Updates from 'expo-updates';
import { useEffect } from 'react';
import { AppState } from 'react-native';

// Over-the-air updates (EAS Update, channel set per build profile in eas.json).
// expo-updates already downloads a new update when the app cold-starts, but iOS
// rarely cold-starts an app, so on its own an update could take days to show.
// Here we also check whenever the app comes back to the foreground, and apply a
// downloaded update the next time the app goes to the background, so nobody
// sees the app reload in front of them.
const MIN_CHECK_GAP_MS = 15 * 60 * 1000;

export function useOtaUpdates() {
  useEffect(() => {
    if (__DEV__ || !Updates.isEnabled) return;

    let lastCheck = 0;
    let pending = false;
    let busy = false;

    async function check() {
      const now = Date.now();
      if (busy || pending || now - lastCheck < MIN_CHECK_GAP_MS) return;
      busy = true;
      lastCheck = now;
      try {
        const result = await Updates.checkForUpdateAsync();
        if (result.isAvailable) {
          const fetched = await Updates.fetchUpdateAsync();
          pending = fetched.isNew || fetched.isRollBackToEmbedded;
        }
      } catch {
        // Offline or rate-limited: try again on a later foreground.
      } finally {
        busy = false;
      }
    }

    check();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        check();
      } else if (state === 'background' && pending) {
        pending = false;
        Updates.reloadAsync().catch(() => {});
      }
    });
    return () => sub.remove();
  }, []);
}

// Short label for the code that's running, shown on the More screen, so testers
// can tell which over-the-air update they have. Empty for the code built into
// the App Store build.
export function otaLabel(): string {
  if (!Updates.isEnabled || Updates.isEmbeddedLaunch || !Updates.updateId) return '';
  return `update ${Updates.updateId.slice(0, 8)}`;
}
