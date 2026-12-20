import { router, Stack, useLocalSearchParams } from 'expo-router';
import { Linking, Pressable, ScrollView, StyleSheet, Switch, View } from 'react-native';

import { Button, Card, Empty, T } from '@/components/ui';
import { Readable, Spacing } from '@/constants/theme';
import { useAlertStatus } from '@/hooks/use-alerts';
import { useTheme } from '@/hooks/use-theme';
import { divisionName } from '@/lib/divisions';
import { ALERT_KINDS, AlertKind, useFollow } from '@/state/follow';

const LABELS: Record<AlertKind, { title: string; detail: string }> = {
  final: { title: 'Final scores', detail: 'When the league posts the result' },
  standings: { title: 'Standings', detail: 'When the team moves up or down in the division' },
  gameday: { title: 'Game day', detail: 'Morning of each game: time and gym' },
  change: { title: 'Schedule changes', detail: 'New time, date or gym, or a cancellation' },
  recap: { title: 'Weekly recap', detail: 'Monday morning: last week’s results' },
};

/** Alert switches per followed team. Also the last onboarding step. */
export default function NotificationsScreen() {
  const t = useTheme();
  const { onboarding } = useLocalSearchParams<{ onboarding?: string }>();
  const isOnboarding = onboarding === '1';
  const { followed, alertsFor, setAlert } = useFollow();
  const { permission, problem, request } = useAlertStatus();

  const finish = () => router.back();

  return (
    <>
      <Stack.Screen
        options={{
          title: isOnboarding ? 'Alerts' : 'Notifications',
          headerRight: isOnboarding
            ? () => (
                <Pressable onPress={finish} hitSlop={8}>
                  <T variant="label" style={{ color: t.accent }}>Not now</T>
                </Pressable>
              )
            : undefined,
        }}
      />
      <ScrollView style={{ backgroundColor: t.background }} contentContainerStyle={[styles.body, Readable]} contentInsetAdjustmentBehavior="automatic">
        {isOnboarding ? (
          <>
            <T variant="title" style={{ fontSize: 28 }}>Get game alerts?</T>
            <T variant="secondary">
              Final scores, standings moves, game-day reminders with the gym, schedule changes and a Monday recap. You choose which ones, per team.
            </T>
          </>
        ) : null}

        {permission === 'undetermined' ? (
          <Card>
            <T variant="label">Alerts are off</T>
            <T variant="secondary" style={{ marginVertical: Spacing.sm }}>Allow notifications so we can tell you about scores and schedule changes.</T>
            <Button label="Turn on alerts" onPress={request} />
          </Card>
        ) : null}
        {permission === 'denied' ? (
          <Card>
            <T variant="label">Notifications are turned off for this app</T>
            <T variant="secondary" style={{ marginVertical: Spacing.sm }}>Turn them on in the iPhone Settings app to get alerts.</T>
            <Button label="Open Settings" onPress={() => Linking.openSettings()} />
          </Card>
        ) : null}
        {permission === 'granted' && problem ? (
          <Card style={{ backgroundColor: t.pendingSoft }}>
            <T variant="secondary" style={{ color: t.pending }}>{problem}</T>
          </Card>
        ) : null}

        {followed.length === 0 ? (
          <Empty title="No teams followed" body="Follow a team to choose its alerts." action={<Button label="Pick a team" onPress={() => router.push('/teams')} />} />
        ) : null}

        {followed.map(league => {
          const prefs = alertsFor(league);
          return (
            <View key={league} style={{ gap: Spacing.sm }}>
              <T variant="heading" style={{ marginTop: Spacing.sm }}>{divisionName(league)}</T>
              <Card style={{ paddingVertical: 0 }}>
                {ALERT_KINDS.map((kind, i) => (
                  <View key={kind} style={[styles.row, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: t.border }]}>
                    <View style={{ flex: 1 }}>
                      <T variant="body">{LABELS[kind].title}</T>
                      <T variant="caption">{LABELS[kind].detail}</T>
                    </View>
                    <Switch
                      accessibilityLabel={`${LABELS[kind].title} for ${divisionName(league)}`}
                      value={prefs[kind]}
                      onValueChange={on => setAlert(league, kind, on)}
                      trackColor={{ true: t.accent }}
                    />
                  </View>
                ))}
              </Card>
            </View>
          );
        })}

        {isOnboarding && permission !== 'undetermined' ? <Button label="Done" onPress={finish} /> : null}
        <T variant="caption">Alerts use an anonymous device code. No name, email or phone number is collected.</T>
      </ScrollView>
    </>
  );
}

const styles = StyleSheet.create({
  body: { padding: Spacing.lg, gap: Spacing.md, paddingBottom: 48 },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md, paddingVertical: 12 },
});
