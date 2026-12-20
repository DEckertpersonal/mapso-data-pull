import Constants from 'expo-constants';
import { router } from 'expo-router';
import { ReactNode } from 'react';
import { Linking, Pressable, StyleSheet, View } from 'react-native';

import { Card, Logo, Screen, SectionTitle, T } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { otaLabel } from '@/hooks/use-ota-updates';
import { useTheme } from '@/hooks/use-theme';
import { divisionShort } from '@/lib/divisions';
import { previousSeason } from '@/lib/history';
import { useFollow } from '@/state/follow';

function Row({ label, detail, onPress, divider }: { label: string; detail?: string; onPress: () => void; divider?: boolean }) {
  const t = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.row, divider && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: t.border }, pressed && { opacity: 0.6 }]}>
      <T variant="body" style={{ flex: 1 }}>{label}</T>
      {detail ? <T variant="secondary" numberOfLines={1} style={{ maxWidth: '55%' }}>{detail}</T> : null}
      <T variant="secondary">›</T>
    </Pressable>
  );
}

function Group({ children }: { children: ReactNode }) {
  return <Card style={{ paddingVertical: 0 }}>{children}</Card>;
}

const open = (url: string) => () => Linking.openURL(url).catch(() => {});

export default function MoreScreen() {
  const { followed } = useFollow();
  const following = followed.map(divisionShort).join(', ') || 'None';

  return (
    <Screen title="More">
      <Group>
        <Row label="Teams I follow" detail={following} onPress={() => router.push('/teams')} />
        <Row divider label="Notifications" onPress={() => router.push('/notifications')} />
        <Row divider label="Data dictionary" detail="Standings stats" onPress={() => router.push('/stats')} />
      </Group>

      <SectionTitle>League</SectionTitle>
      <Group>
        <Row label="Ask about the rules" detail="AI answers" onPress={() => router.push('/rules')} />
        <Row divider label="Official JBL rules" detail="jbl-hoops.com" onPress={open('https://www.jbl-hoops.com/rules')} />
      </Group>

      <SectionTitle>Past seasons</SectionTitle>
      <Group>
        <Row label={`${previousSeason()} Results`} detail="Girls 5th Gold" onPress={() => router.push('/history')} />
        <Row divider label="Non-JBL games" detail="Tournaments" onPress={() => router.push('/non-jbl')} />
      </Group>

      <SectionTitle>Links</SectionTitle>
      <Group>
        <Row label="JBL Hoops" detail="jbl-hoops.com" onPress={open('https://www.jbl-hoops.com')} />
        <Row divider label="Map-SO Merch" onPress={open('https://amagb.printful.me')} />
        <Row divider label="Map-SO Instagram" detail="@mapsobasketball" onPress={open('https://www.instagram.com/mapsobasketball')} />
      </Group>

      <SectionTitle>About</SectionTitle>
      <Group>
        <Row label="Privacy policy" onPress={() => router.push('/privacy')} />
      </Group>

      <View style={{ marginTop: Spacing.lg, alignItems: 'center', gap: 2 }}>
        <Logo height={44} style={{ marginBottom: Spacing.sm }} />
        <T variant="caption">
          MAPSO Hoops {Constants.expoConfig?.version}
          {otaLabel() ? ` · ${otaLabel()}` : ''}
        </T>
        <T variant="caption">Scores from jbl-hoops.com. Not an official JBL app.</T>
        <T variant="caption">No accounts, no tracking, no personal data.</T>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, paddingVertical: 14 },
});
