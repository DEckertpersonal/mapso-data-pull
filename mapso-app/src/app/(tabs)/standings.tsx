import { router } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { type ReactNode, useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { PickTeamPrompt, useTeamMenu } from '@/components/team-switcher';
import { CELL_TEXT, COLUMN_GAP, TABLE_INSET, useTableMetrics } from '@/components/table';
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
  const m = useTableMetrics();
  const [pressed, setPressed] = useState<string | null>(null);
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

  const ourRow = (team: string) => isMapSo(team);

  return (
    <>
      {q.loading && !q.data ? <Loading /> : null}
      {q.error ? <Empty title="Couldn’t load standings" body="Pull down to try again." /> : null}
      {q.data ? (
        <Card style={{ paddingHorizontal: 0, paddingVertical: Spacing.xs, overflow: 'hidden' }}>
          <View style={{ flexDirection: 'row' }}>
            {/* Frozen: rank and team. Laid out column by column, so each column is as wide as its widest cell. */}
            <View style={{ flexDirection: 'row', borderRightWidth: StyleSheet.hairlineWidth, borderRightColor: t.border }}>
              <Column
                first
                header={
                  <Pressable accessibilityRole="button" accessibilityLabel="Official order" onPress={() => setSort(null)} hitSlop={8}>
                    <T variant="caption" {...CELL_TEXT} style={[styles.head, !sort && { color: t.accent }]}>#</T>
                  </Pressable>
                }
                rows={rows}
                pressed={pressed}
                onPress={r => openTeam(selected, r.team)}
                onPressed={setPressed}
                cell={r => <T variant="caption" {...CELL_TEXT} style={styles.num}>{r.rank ?? '-'}</T>}
              />
              <Column
                last
                header={<T variant="caption" {...CELL_TEXT} style={styles.head}>Team</T>}
                rows={rows}
                pressed={pressed}
                onPress={r => openTeam(selected, r.team)}
                onPressed={setPressed}
                cell={r => (
                  <T variant="body" {...CELL_TEXT} style={[styles.cell, { maxWidth: m.w(104) }, ourRow(r.team) && { fontWeight: '700' }]}>
                    {names.short(selected, r.team)}
                  </T>
                )}
              />
            </View>
            {/* Scrolls sideways */}
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flex: 1 }}>
              <View style={{ flexDirection: 'row' }}>
                {COLS.map((c, i) => {
                  const on = sort?.key === c.key;
                  return (
                    <Column
                      key={c.key}
                      last={i === COLS.length - 1}
                      header={
                        <Pressable accessibilityRole="button" accessibilityLabel={`Sort by ${c.name}`} onPress={() => tap(c)} hitSlop={8}>
                          <T variant="caption" {...CELL_TEXT} style={[styles.head, styles.num, on && { color: t.accent }]}>
                            {/* The arrow always takes its space, so sorting never shifts the columns. */}
                            <T variant="caption" style={{ color: on ? t.accent : 'transparent' }}>{on && !sort.desc ? '▴' : '▾'}</T>
                            {c.key}
                          </T>
                        </Pressable>
                      }
                      rows={rows}
                      pressed={pressed}
                      onPress={r => openTeam(selected, r.team)}
                      onPressed={setPressed}
                      cell={r => (
                        <T variant="body" {...CELL_TEXT} style={[styles.cell, styles.num, (c.bold || on) && { fontWeight: '700' }]}>
                          {c.text(r)}
                        </T>
                      )}
                    />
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

/**
 * One table column: a header cell and one cell per row, stacked. The column takes the width of
 * its widest cell, and every column has the same gap (COLUMN_GAP), so text never wraps or crowds.
 */
function Column<R extends { team: string }>({
  header,
  rows,
  cell,
  onPress,
  pressed,
  onPressed,
  first,
  last,
}: {
  header: ReactNode;
  rows: R[];
  cell: (r: R) => ReactNode;
  onPress: (r: R) => void;
  pressed: string | null;
  onPressed: (team: string | null) => void;
  first?: boolean;
  last?: boolean;
}) {
  const t = useTheme();
  const m = useTableMetrics();
  const pad = { paddingLeft: first ? TABLE_INSET : COLUMN_GAP / 2, paddingRight: last ? TABLE_INSET : COLUMN_GAP / 2 };
  return (
    <View>
      <View style={[styles.cellBox, pad, { height: m.rowHeight }]}>{header}</View>
      {rows.map(r => (
        <Pressable
          key={r.team}
          accessibilityRole="button"
          accessibilityHint="Opens this team's page"
          onPress={() => onPress(r)}
          onPressIn={() => onPressed(r.team)}
          onPressOut={() => onPressed(null)}
          style={[
            styles.cellBox,
            pad,
            { height: m.rowHeight, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: t.border },
            isMapSo(r.team) && { backgroundColor: t.highlight },
            pressed === r.team && { opacity: 0.6 },
          ]}>
          {cell(r)}
        </Pressable>
      ))}
    </View>
  );
}

function ClubTable() {
  const t = useTheme();
  const m = useTableMetrics();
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
          <T variant="caption" {...CELL_TEXT} style={[styles.head, { flex: 1 }]}>Team</T>
          <T variant="caption" {...CELL_TEXT} style={[styles.head, styles.num, { width: m.w(48) }]}>W-L</T>
          <T variant="caption" {...CELL_TEXT} style={[styles.head, styles.num, { width: m.w(48) }]}>Place</T>
        </View>
        {rows.map(r => (
          <Pressable
            key={r.league}
            onPress={() => router.push({ pathname: '/team/[league]', params: { league: r.league } })}
            style={({ pressed }) => [styles.row, styles.divider, { borderTopColor: t.border }, pressed && { opacity: 0.6 }]}>
            <T variant="body" {...CELL_TEXT} style={[styles.cell, { flex: 1, fontWeight: '600' }]}>{divisionName(r.league)}</T>
            <T variant="body" {...CELL_TEXT} style={[styles.cell, styles.num, { width: m.w(48) }]}>{r.wins}-{r.loss}{r.tie ? `-${r.tie}` : ''}</T>
            <T variant="body" {...CELL_TEXT} style={[styles.cell, styles.num, { width: m.w(48) }]}>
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
  cellBox: { justifyContent: 'center' },
  head: { fontWeight: '700' },
  cell: { fontSize: 15 },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, gap: COLUMN_GAP },
  divider: { borderTopWidth: StyleSheet.hairlineWidth },
  num: { textAlign: 'right', fontVariant: ['tabular-nums'] },
});
