import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';

import { PickTeamPrompt, useTeamMenu } from '@/components/team-switcher';
import { Card, Empty, Loading, Screen, Segmented, T, TeamBadge } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useClubTeams, useStandings, useTeamNames } from '@/hooks/use-data';
import { useTheme } from '@/hooks/use-theme';
import { divisionName, isMapSo } from '@/lib/divisions';
import { openTeam } from '@/lib/team-profile';
import { useFollow } from '@/state/follow';

// From the website's standings definitions file.
const HELP: Record<string, string> = {
  W: 'Wins',
  L: 'Losses',
  T: 'Ties',
  PTS: 'Standings points: 3 for a win, 2 for a tie, 1 for a loss, 0 for a forfeit loss.',
  PF: 'Points for: total points scored in completed games.',
  PA: 'Points against: total points opponents scored.',
  STRK: 'Current streak: consecutive wins or losses from the most recent game.',
  PCT: 'Winning percentage: wins divided by games played.',
};

type Col = { key: keyof typeof HELP; width: number };
const DIVISION_COLS: Col[] = [
  { key: 'W', width: 28 },
  { key: 'L', width: 28 },
  { key: 'PTS', width: 36 },
  { key: 'PF', width: 36 },
  { key: 'PA', width: 36 },
];

function HeaderCell({ col }: { col: Col }) {
  return (
    <Pressable accessibilityRole="button" accessibilityHint="Explains this column" onPress={() => Alert.alert(col.key, HELP[col.key])} hitSlop={6}>
      <T variant="caption" style={[styles.num, { width: col.width, fontWeight: '700' }]}>{col.key}</T>
    </Pressable>
  );
}

export default function StandingsScreen() {
  const [view, setView] = useState<'division' | 'mapso'>('division');
  const { selected } = useFollow();
  const teamMenu = useTeamMenu();
  const standings = useStandings(view === 'division' ? selected : null);
  const club = useClubTeams();
  const active = view === 'division' ? standings : club;

  return (
    <Screen
      title="Standings"
      subtitle={view === 'division' && selected ? divisionName(selected) : 'All 13 Map-SO teams'}
      onSubtitlePress={view === 'division' && selected ? teamMenu : undefined}
      updatedAt={active.updatedAt}
      offline={active.offline}
      refreshing={active.refreshing}
      onRefresh={active.refresh}>
      <Segmented
        value={view}
        onChange={setView}
        options={[
          { value: 'division', label: 'Division' },
          { value: 'mapso', label: 'Map-SO' },
        ]}
      />
      {view === 'division' ? <DivisionTable /> : <ClubTable />}
    </Screen>
  );
}

function DivisionTable() {
  const t = useTheme();
  const { selected } = useFollow();
  const q = useStandings(selected);
  const names = useTeamNames();
  if (!selected) return <PickTeamPrompt />;
  return (
    <>
      {q.loading && !q.data ? <Loading /> : null}
      {q.error ? <Empty title="Couldn’t load standings" body="Pull down to try again." /> : null}
      {q.data ? (
        <Card style={{ paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm }}>
          <View style={styles.row}>
            <T variant="caption" style={{ width: 22 }}>#</T>
            <T variant="caption" style={{ flex: 1, fontWeight: '700' }}>Team</T>
            {DIVISION_COLS.map(c => <HeaderCell key={c.key} col={c} />)}
          </View>
          {q.data.map((s, i) => {
            const ours = isMapSo(s.team);
            return (
              <Pressable
                key={s.team}
                accessibilityRole="button"
                accessibilityHint="Opens this team's page"
                onPress={() => openTeam(selected, s.team)}
                style={({ pressed }) => [styles.row, styles.divider, { borderTopColor: t.border }, ours && { backgroundColor: t.highlight, marginHorizontal: -Spacing.md, paddingHorizontal: Spacing.md }, pressed && { opacity: 0.6 }]}>
                <T variant="caption" style={{ width: 22 }}>{s.gp > 0 ? i + 1 : '-'}</T>
                <View style={styles.teamCell}>
                  <TeamBadge name={s.team} town={names.town(selected, s.team)} size={22} />
                  <T variant="body" numberOfLines={1} style={[{ flex: 1, fontSize: 15 }, ours && { fontWeight: '700' }]}>{names.compact(selected, s.team)}</T>
                </View>
                {[s.wins, s.loss, s.points, s.pf, s.pa].map((v, j) => (
                  <T key={j} variant="body" style={[styles.num, { width: DIVISION_COLS[j].width, fontSize: 15 }, j === 2 && { fontWeight: '700' }]}>{v}</T>
                ))}
              </Pressable>
            );
          })}
        </Card>
      ) : null}
      <T variant="caption">Tap a team to see its page, or a column heading to see what it means.</T>
    </>
  );
}

function ClubTable() {
  const t = useTheme();
  const q = useClubTeams();
  if (q.loading && !q.data) return <Loading />;
  if (q.error) return <Empty title="Couldn’t load standings" body="Pull down to try again." />;
  const pct = (w: number, l: number, tie: number) => (w + l + tie ? (w + tie / 2) / (w + l + tie) : -1);
  const rows = [...(q.data ?? [])].sort(
    (a, b) => pct(b.wins, b.loss, b.tie) - pct(a.wins, a.loss, a.tie) || b.wins - a.wins || a.rank / a.teams - b.rank / b.teams,
  );
  return (
    <>
      <Card style={{ paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm }}>
        <View style={styles.row}>
          <T variant="caption" style={{ flex: 1, fontWeight: '700' }}>Team</T>
          <T variant="caption" style={[styles.num, { width: 52, fontWeight: '700' }]}>W-L</T>
          <T variant="caption" style={[styles.num, { width: 56, fontWeight: '700' }]}>Place</T>
        </View>
        {rows.map(r => (
          <Pressable
            key={r.league}
            onPress={() => router.push({ pathname: '/team/[league]', params: { league: r.league } })}
            style={({ pressed }) => [styles.row, styles.divider, { borderTopColor: t.border }, pressed && { opacity: 0.6 }]}>
            <T variant="body" style={{ flex: 1, fontSize: 15, fontWeight: '600' }} numberOfLines={1}>{divisionName(r.league)}</T>
            <T variant="body" style={[styles.num, { width: 52, fontSize: 15 }]}>{r.wins}-{r.loss}{r.tie ? `-${r.tie}` : ''}</T>
            <T variant="body" style={[styles.num, { width: 56, fontSize: 15 }]}>
              {r.wins + r.loss + r.tie > 0 ? `${r.rank}/${r.teams}` : '--'}
            </T>
          </Pressable>
        ))}
      </Card>
      <T variant="caption">Ranked by winning percentage. Place is each team’s spot in its own division.</T>
    </>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, gap: 4 },
  divider: { borderTopWidth: StyleSheet.hairlineWidth },
  teamCell: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 },
  num: { textAlign: 'right', fontVariant: ['tabular-nums'] },
});
