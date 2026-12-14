import { router } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { PickTeamPrompt, useTeamMenu } from '@/components/team-switcher';
import { Card, Empty, Loading, Screen, Segmented, T } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useClubTeams, useDivisionGames, useStandings, useTeamNames } from '@/hooks/use-data';
import { useTheme } from '@/hooks/use-theme';
import { divisionName, isMapSo } from '@/lib/divisions';
import { RATINGS_NOTE } from '@/lib/stat-glossary';
import { STAT_COLS, statRows, type StatCol, type StatRow } from '@/lib/team-stats';
import { openTeam } from '@/lib/team-profile';
import { useFollow } from '@/state/follow';

type Row = StatRow;
type Col = StatCol;
const COLS = STAT_COLS;

const ROW_H = 40;
const RANK_W = 24;
const TEAM_W = 112; // fits 12 characters (see useTeamNames().short)

function showHelp() {
  Alert.alert(
    'Standings stats',
    'Tap a column heading to sort by it; tap again to flip the order, or tap # to go back to the official order. Swipe the table sideways to see every column.\n\n' + RATINGS_NOTE,
    [
      { text: 'Close', style: 'cancel' },
      { text: 'Data dictionary', onPress: () => router.push('/stats') },
    ],
  );
}

export default function StandingsScreen() {
  const t = useTheme();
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
      onRefresh={active.refresh}
      titleAccessory={
        <Pressable accessibilityRole="button" accessibilityLabel="What the columns mean" onPress={showHelp} hitSlop={10} style={({ pressed }) => pressed && { opacity: 0.6 }}>
          <SymbolView name="questionmark.circle" size={22} tintColor={t.textSecondary} fallback={<T variant="heading" style={{ color: t.textSecondary }}>?</T>} />
        </Pressable>
      }>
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
  const games = useDivisionGames(selected);
  const names = useTeamNames();
  const [sort, setSort] = useState<{ key: string; desc: boolean } | null>(null);
  const withRatings = useMemo(() => statRows(q.data ?? [], games.data ?? []), [q.data, games.data]);
  if (!selected) return <PickTeamPrompt />;

  // Official order and rank come from the query; sorting only reorders the rows.
  const official: (Row & { rank: number | null })[] = withRatings.map((s, i) => ({ ...s, rank: s.gp > 0 ? i + 1 : null }));
  const col = sort && COLS.find(c => c.key === sort.key);
  const rows = col
    ? [...official].sort((a, b) => {
        const va = col.value(a);
        const vb = col.value(b);
        if (va === null || vb === null) return va === null ? (vb === null ? 0 : 1) : -1; // "--" always last
        return (sort.desc ? vb - va : va - vb) || (a.rank ?? 99) - (b.rank ?? 99);
      })
    : official;
  const tap = (c: Col) =>
    setSort(sort?.key === c.key ? { key: c.key, desc: !sort.desc } : { key: c.key, desc: !c.lowFirst });

  const rowStyle = (ours: boolean, first: boolean) => [
    styles.cellRow,
    !first && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: t.border },
    ours && { backgroundColor: t.highlight },
  ];

  return (
    <>
      {q.loading && !q.data ? <Loading /> : null}
      {q.error ? <Empty title="Couldn’t load standings" body="Pull down to try again." /> : null}
      {q.data ? (
        <Card style={{ paddingHorizontal: 0, paddingVertical: Spacing.xs, overflow: 'hidden' }}>
          <View style={{ flexDirection: 'row' }}>
            {/* Frozen: rank and team */}
            <View style={{ width: Spacing.md + RANK_W + TEAM_W, borderRightWidth: StyleSheet.hairlineWidth, borderRightColor: t.border }}>
              <View style={[styles.cellRow, { paddingLeft: Spacing.md }]}>
                <Pressable accessibilityRole="button" accessibilityLabel="Official order" onPress={() => setSort(null)} hitSlop={6}>
                  <T variant="caption" style={[{ width: RANK_W, fontWeight: '700' }, !sort && { color: t.accent }]}>#</T>
                </Pressable>
                <T variant="caption" style={{ fontWeight: '700' }}>Team</T>
              </View>
              {rows.map(r => {
                const ours = isMapSo(r.team);
                return (
                  <Pressable
                    key={r.team}
                    accessibilityRole="button"
                    accessibilityHint="Opens this team's page"
                    onPress={() => openTeam(selected, r.team)}
                    style={({ pressed }) => [rowStyle(ours, false), { paddingLeft: Spacing.md }, pressed && { opacity: 0.6 }]}>
                    <T variant="caption" style={{ width: RANK_W }}>{r.rank ?? '-'}</T>
                    <T variant="body" numberOfLines={1} style={[{ width: TEAM_W - 4, fontSize: 15 }, ours && { fontWeight: '700' }]}>
                      {names.short(selected, r.team)}
                    </T>
                  </Pressable>
                );
              })}
            </View>
            {/* Scrolls sideways */}
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flex: 1 }}>
              <View>
                <View style={[styles.cellRow, { paddingRight: Spacing.md }]}>
                  {COLS.map(c => {
                    const on = sort?.key === c.key;
                    return (
                      <Pressable key={c.key} accessibilityRole="button" accessibilityLabel={`Sort by ${c.key}`} onPress={() => tap(c)} hitSlop={4}>
                        <T variant="caption" style={[styles.num, { width: c.width, fontWeight: '700' }, on && { color: t.accent }]}>
                          {on ? (sort.desc ? '▾' : '▴') : ''}{c.key}
                        </T>
                      </Pressable>
                    );
                  })}
                </View>
                {rows.map(r => {
                  const ours = isMapSo(r.team);
                  return (
                    <Pressable key={r.team} onPress={() => openTeam(selected, r.team)} style={({ pressed }) => [rowStyle(ours, false), { paddingRight: Spacing.md }, pressed && { opacity: 0.6 }]}>
                      {COLS.map(c => (
                        <T key={c.key} variant="body" style={[styles.num, { width: c.width, fontSize: 15 }, (c.bold || sort?.key === c.key) && { fontWeight: '700' }]}>
                          {c.text(r)}
                        </T>
                      ))}
                    </Pressable>
                  );
                })}
              </View>
            </ScrollView>
          </View>
        </Card>
      ) : null}
      <T variant="caption">Tap a team to see its page, or a column heading to sort. Swipe the table to see more columns. {RATINGS_NOTE}</T>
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
  cellRow: { flexDirection: 'row', alignItems: 'center', height: ROW_H, gap: 4 },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, gap: 4 },
  divider: { borderTopWidth: StyleSheet.hairlineWidth },
  num: { textAlign: 'right', fontVariant: ['tabular-nums'] },
});
