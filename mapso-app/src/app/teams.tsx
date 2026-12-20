import { router, Stack, useLocalSearchParams } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { Button, Card, T } from '@/components/ui';
import { Readable, Spacing } from '@/constants/theme';
import { useClubTeams } from '@/hooks/use-data';
import { useTheme } from '@/hooks/use-theme';
import { divisionName, FALLBACK_DIVISIONS, sortDivisions } from '@/lib/divisions';
import { useFollow } from '@/state/follow';

/** Pick the teams to follow. Also the one-screen onboarding on first launch. */
export default function TeamsScreen() {
  const t = useTheme();
  const { onboarding } = useLocalSearchParams<{ onboarding?: string }>();
  const isOnboarding = onboarding === '1';
  const club = useClubTeams();
  const { followed, toggle, makePrimary, finishOnboarding } = useFollow();
  const leagues = sortDivisions(club.data?.length ? club.data.map(c => c.league) : FALLBACK_DIVISIONS);

  const done = () => {
    finishOnboarding();
    if (isOnboarding && followed.length > 0) {
      // Last onboarding step: offer alerts.
      router.replace({ pathname: '/notifications', params: { onboarding: '1' } });
      return;
    }
    router.back();
    if (followed.length === 0) router.navigate('/club');
  };

  return (
    <>
      <Stack.Screen
        options={{
          title: isOnboarding ? 'Welcome' : 'Teams I Follow',
          gestureEnabled: !isOnboarding,
          headerRight: () => (
            <Pressable onPress={done} hitSlop={8}>
              <T variant="label" style={{ color: t.accent }}>{isOnboarding && followed.length === 0 ? 'Skip' : 'Done'}</T>
            </Pressable>
          ),
        }}
      />
      <ScrollView style={{ backgroundColor: t.background }} contentContainerStyle={[styles.body, Readable]} contentInsetAdjustmentBehavior="automatic">
        <T variant="title" style={{ fontSize: 28 }}>Which team is yours?</T>
        <T variant="secondary">
          Pick one or more Map-SO teams. Home, Scores and Standings follow your pick. You can change this any time in More.
        </T>
        <Card style={{ paddingVertical: 0 }}>
          {leagues.map((l, i) => {
            const on = followed.includes(l);
            const primary = followed[0] === l && followed.length > 1;
            return (
              <Pressable
                key={l}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: on }}
                onPress={() => toggle(l)}
                onLongPress={() => on && makePrimary(l)}
                style={[styles.row, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: t.border }]}>
                <View style={{ flex: 1 }}>
                  <T variant="body" style={on && { fontWeight: '600' }}>{divisionName(l)}</T>
                </View>
                {primary ? <T variant="caption" style={{ color: t.accent }}>Primary</T> : null}
                <View style={[styles.check, { borderColor: on ? t.accent : t.border, backgroundColor: on ? t.accent : 'transparent' }]}>
                  {on ? <T style={{ color: t.onAccent, fontWeight: '800', fontSize: 14 }}>✓</T> : null}
                </View>
              </Pressable>
            );
          })}
        </Card>
        {followed.length > 1 ? <T variant="caption">Press and hold a team to make it your primary team.</T> : null}
        {isOnboarding ? <Button label={followed.length ? 'Continue' : 'Skip for now'} onPress={done} /> : null}
      </ScrollView>
    </>
  );
}

const styles = StyleSheet.create({
  body: { padding: Spacing.lg, gap: Spacing.md, paddingBottom: 48 },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md, paddingVertical: 12 },
  check: { width: 24, height: 24, borderRadius: 12, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
});
