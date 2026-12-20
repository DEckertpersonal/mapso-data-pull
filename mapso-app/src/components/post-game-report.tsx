import { StyleSheet, View } from 'react-native';

import { CompareTable } from '@/components/compare-table';
import { GameFlow } from '@/components/game-flow';
import { CELL_TEXT, COLUMN_GAP, useTableMetrics } from '@/components/table';
import { Card, SectionTitle, T } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useReports, useTeamNames } from '@/hooks/use-data';
import { useTheme } from '@/hooks/use-theme';
import { Game } from '@/lib/api';
import { isMapSo } from '@/lib/divisions';
import { GameReport, ourOnlyRows, periodLabel, recap, reportRows } from '@/lib/report';

/** Everything the scorebook adds to a finished game. Shows nothing for games without a report. */
export function PostGameReport({ game }: { game: Game }) {
  const names = useTeamNames();
  const reports = useReports(game.league);
  const report = reports.data?.find(r => r.gameId === game.id);
  if (!report || !(isMapSo(game.home) || isMapSo(game.away))) return null;

  const weAreHome = isMapSo(game.home);
  const opponent = names.plain(game.league, weAreHome ? game.away : game.home);
  const rows = reportRows([report]);
  return (
    <>
      <SectionTitle>Score by period</SectionTitle>
      <LineScore report={report} opponent={opponent} weAreHome={weAreHome} />

      <GameFlow league={game.league} report={report} opponent={opponent} weAreHome={weAreHome} />

      <SectionTitle>Recap</SectionTitle>
      <Card>
        <T variant="body" style={{ lineHeight: 23 }}>{recap(report, opponent)}</T>
      </Card>

      <SectionTitle>Team comparison</SectionTitle>
      <Card style={{ paddingVertical: Spacing.sm }}>
        <CompareTable
          left={weAreHome ? opponent : 'Map-SO'}
          right={weAreHome ? 'Map-SO' : opponent}
          rows={[
            ...rows.map((r, i) => ({
              key: r.key,
              label: r.label,
              left: weAreHome ? r.them : r.us,
              right: weAreHome ? r.us : r.them,
              better: weAreHome ? r.better : -r.better,
              group: rows[i - 1]?.group !== r.group ? r.group : undefined,
            })),
            // Not recorded for opponents, so their side stays empty.
            ...ourOnlyRows([report]).map((r, i) => ({
              key: r.key,
              label: r.label,
              left: weAreHome ? '' : r.value,
              right: weAreHome ? r.value : '',
              better: 0,
              group: i === 0 ? 'Map-SO only' : undefined,
            })),
          ]}
        />
        <T variant="caption" style={{ textAlign: 'center', marginTop: Spacing.sm }}>Highlighted: the better number in each row.</T>
      </Card>
    </>
  );
}

/** Points in each period and the final, away team on top as on a scoreboard. */
function LineScore({ report, opponent, weAreHome }: { report: GameReport; opponent: string; weAreHome: boolean }) {
  const t = useTheme();
  const m = useTableMetrics();
  const order = weAreHome ? (['them', 'us'] as const) : (['us', 'them'] as const);
  const columns = [
    ...report.periods.map((p, i) => ({ head: periodLabel(report.periodType, i), cells: order.map(s => p[s]), bold: false })),
    { head: 'Final', cells: order.map(s => report[s].pts), bold: true },
  ];
  const line = { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: t.border };
  return (
    <Card style={styles.lineScore}>
      <View style={styles.names}>
        <View style={{ height: m.rowHeight }} />
        {order.map(s => (
          <View key={s} style={[styles.cell, line, { height: m.rowHeight }]}>
            <T variant="label" {...CELL_TEXT} adjustsFontSizeToFit minimumFontScale={0.7}>{s === 'us' ? 'Map-SO' : opponent}</T>
          </View>
        ))}
      </View>
      {columns.map(c => (
        <View key={c.head}>
          <View style={[styles.cell, styles.gap, { height: m.rowHeight }]}>
            <T variant="caption" {...CELL_TEXT} style={styles.num}>{c.head}</T>
          </View>
          {c.cells.map((v, i) => (
            <View key={order[i]} style={[styles.cell, styles.gap, line, { height: m.rowHeight }]}>
              <T variant={c.bold ? 'label' : 'body'} {...CELL_TEXT} style={[styles.num, c.bold && { fontWeight: '800' }]}>{v}</T>
            </View>
          ))}
        </View>
      ))}
    </Card>
  );
}

const styles = StyleSheet.create({
  lineScore: { flexDirection: 'row', paddingVertical: Spacing.xs },
  names: { flex: 1 },
  cell: { justifyContent: 'center' },
  gap: { paddingLeft: COLUMN_GAP },
  num: { textAlign: 'right', fontVariant: ['tabular-nums'] },
});
