import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';

import { CELL_TEXT } from '@/components/table';
import { T, TeamBadge } from '@/components/ui';
import { Readable, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { openTeam } from '@/lib/team-profile';

export interface BarTeam {
  /** Name as the schedule writes it. */
  name: string;
  display: string;
  town?: string;
}

/**
 * Both teams in one slim row, frozen under the navigation bar while a game page scrolls.
 * Away is on the left and home on the right, the same sides as the stat columns below.
 * Without `league`, the teams are not tappable.
 */
export function TeamBar({ league, away, home, score, top }: { league?: string; away: BarTeam; home: BarTeam; score?: [away: number, home: number]; top: number }) {
  const t = useTheme();
  const side = (team: BarTeam, right: boolean) => (
    <Pressable
      disabled={!league}
      accessibilityRole={league ? 'button' : undefined}
      accessibilityLabel={`${team.display}, ${right ? 'home' : 'away'}`}
      accessibilityHint={league ? "Opens this team's page" : undefined}
      onPress={() => league && openTeam(league, team.name)}
      style={({ pressed }) => [styles.side, right && styles.right, pressed && { opacity: 0.6 }]}>
      <TeamBadge name={team.name} town={team.town} size={28} />
      <T variant="label" {...CELL_TEXT} adjustsFontSizeToFit minimumFontScale={0.75} style={styles.name}>{team.display}</T>
    </Pressable>
  );
  return (
    <Animated.View
      entering={FadeIn.duration(150)}
      exiting={FadeOut.duration(150)}
      style={[styles.bar, { paddingTop: top, backgroundColor: t.card, borderBottomColor: t.border }]}>
      <View style={[styles.row, Readable]}>
        {side(away, false)}
        <T variant="label" {...CELL_TEXT} style={[styles.middle, !score && { color: t.textSecondary }]}>
          {score ? `${score[0]}-${score[1]}` : '@'}
        </T>
        {side(home, true)}
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  bar: { position: 'absolute', top: 0, left: 0, right: 0, borderBottomWidth: StyleSheet.hairlineWidth },
  // Page padding plus card padding, so names line up with the stat columns.
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, paddingHorizontal: Spacing.lg * 2 },
  side: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, minHeight: 44 },
  right: { flexDirection: 'row-reverse' },
  name: { flexShrink: 1 },
  middle: { fontVariant: ['tabular-nums'] },
});
