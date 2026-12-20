import { Stack } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { type ComponentRef, type ReactNode, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { type BarTeam, TeamBar } from '@/components/team-bar';
import { MAX_TEXT_SCALE } from '@/components/table';
import { Card, T, TeamBadge } from '@/components/ui';
import { Readable, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { openTeam } from '@/lib/team-profile';

/** Team badge size in the top card. */
const BADGE = 56;

export interface PageTeam extends BarTeam {
  /** Under the name: "Home · 4-0 · 2nd". */
  note: string;
}

/**
 * The frame every game page shares: a top card with both teams, which shrinks to a slim bar under
 * the navigation bar once the badges scroll away. Without `league`, the teams are not tappable.
 */
export function GamePage({ title, league, away, home, score, heading, footnote, children }: {
  title: string;
  league?: string;
  away: PageTeam;
  home: PageTeam;
  score?: [away: number, home: number];
  heading: ReactNode;
  footnote?: ReactNode;
  children: ReactNode;
}) {
  const t = useTheme();
  const headerHeight = useHeaderHeight();
  const page = useRef<ComponentRef<typeof View>>(null);
  const [pageY, setPageY] = useState(0);
  const covered = Math.max(0, headerHeight - pageY); // how much of the page sits behind the navigation bar
  const [cardY, setCardY] = useState(0);
  const [badgesY, setBadgesY] = useState(0);
  const [pastTeams, setPastTeams] = useState(false);

  const side = (team: PageTeam, i: 0 | 1) => {
    const won = !!score && score[i] > score[1 - i];
    return (
      <Pressable
        disabled={!league}
        accessibilityRole={league ? 'button' : undefined}
        accessibilityHint={league ? "Opens this team's page" : undefined}
        onPress={() => league && openTeam(league, team.name)}
        style={({ pressed }) => [styles.side, pressed && { opacity: 0.6 }]}>
        <TeamBadge name={team.name} town={team.town} size={BADGE} />
        <T variant="label" numberOfLines={2} style={{ textAlign: 'center' }}>{team.display}</T>
        <T variant="caption" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} maxFontSizeMultiplier={MAX_TEXT_SCALE}>{team.note}</T>
        {score ? <T style={{ marginTop: 'auto', fontSize: 40, fontWeight: won ? '800' : '500', color: won ? t.text : t.textSecondary, fontVariant: ['tabular-nums'] }}>{score[i]}</T> : null}
      </Pressable>
    );
  };

  return (
    <View ref={page} style={{ flex: 1 }} onLayout={() => page.current?.measureInWindow((_x, y) => setPageY(y))}>
      <ScrollView
        style={{ backgroundColor: t.background }}
        contentContainerStyle={[styles.body, Readable]}
        contentInsetAdjustmentBehavior="automatic"
        scrollEventThrottle={16}
        onScroll={e => setPastTeams(badgesY > 0 && e.nativeEvent.contentOffset.y + covered > cardY + badgesY + BADGE)}>
        <Stack.Screen options={{ title }} />
        <View onLayout={e => setCardY(e.nativeEvent.layout.y)}>
          <Card>
            <View style={styles.heading}>{heading}</View>
            <View style={styles.sides} onLayout={e => setBadgesY(e.nativeEvent.layout.y)}>
              {side(away, 0)}
              <T variant="heading" style={{ color: t.textSecondary, marginTop: 20 }}>@</T>
              {side(home, 1)}
            </View>
            {footnote}
          </Card>
        </View>
        {children}
      </ScrollView>
      {pastTeams ? <TeamBar league={league} away={away} home={home} score={score} top={covered} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  body: { padding: Spacing.lg, gap: Spacing.md, paddingBottom: 48 },
  heading: { alignItems: 'center', gap: 4, marginBottom: Spacing.md },
  sides: { flexDirection: 'row', alignItems: 'stretch', justifyContent: 'space-between' },
  side: { flex: 1, alignItems: 'center', gap: 4 },
});
