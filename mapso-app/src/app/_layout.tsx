import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';
import { useColorScheme } from 'react-native';

import { Colors } from '@/constants/theme';
import { useAlertSync } from '@/hooks/use-alerts';
import { useOtaUpdates } from '@/hooks/use-ota-updates';
import { FollowProvider, useFollow } from '@/state/follow';

SplashScreen.preventAutoHideAsync();

function Navigator() {
  const { ready } = useFollow();
  const scheme = useColorScheme() === 'dark' ? 'dark' : 'light';
  const c = Colors[scheme];
  useAlertSync();
  useOtaUpdates();

  useEffect(() => {
    if (ready) SplashScreen.hideAsync();
  }, [ready]);

  if (!ready) return null;

  const base = scheme === 'dark' ? DarkTheme : DefaultTheme;
  return (
    <ThemeProvider value={{ ...base, colors: { ...base.colors, primary: c.accent, background: c.background, card: c.card, text: c.text, border: c.border } }}>
      <Stack screenOptions={{ headerTintColor: c.accent, headerTitleStyle: { color: c.text }, headerBackButtonDisplayMode: 'minimal' }}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="teams" options={{ presentation: 'modal', title: 'Teams I Follow' }} />
        <Stack.Screen name="notifications" options={{ title: 'Notifications' }} />
        <Stack.Screen name="game/[league]/[id]" options={{ title: 'Game' }} />
        <Stack.Screen name="past/[season]/[league]/[id]" options={{ title: 'Game' }} />
        <Stack.Screen name="team/[league]" options={{ title: '' }} />
        <Stack.Screen name="profile/[league]/[team]" options={{ title: '' }} />
        <Stack.Screen name="history" options={{ title: '' }} />
        <Stack.Screen name="non-jbl" options={{ title: '' }} />
        <Stack.Screen name="rules" options={{ title: '' }} />
        <Stack.Screen name="privacy" options={{ title: '' }} />
        <Stack.Screen name="stats" options={{ title: '' }} />
      </Stack>
    </ThemeProvider>
  );
}

export default function RootLayout() {
  return (
    <FollowProvider>
      <Navigator />
    </FollowProvider>
  );
}
