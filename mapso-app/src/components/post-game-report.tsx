import { StyleSheet, View } from 'react-native';

import { GameFlow } from '@/components/game-flow';
import { HelpButton } from '@/components/help-button';
import { StatsHelpText } from '@/components/season-stats';
import { CELL_TEXT, COLUMN_GAP, useTableMetrics } from '@/components/table';
import { TeamStatList } from '@/components/team-stat-list';
import { Card, SectionTitle, T } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useReports, useTeamNames } from '@/hooks/use-data';
import { useTheme } from '@/hooks/use-theme';
import { Game } from '@/lib/api';
import { GAME_STATS_SOURCE } from '@/lib/data-sources';
import { isMapSo } from '@/lib/divisions';
import { GameReport, madeShotRows, madeShotsOnly, onePeriod, periodLabel, recap, reportRows, scoreCorrection } from '@/lib/report';

/** Everything the scorebook adds to a finished game. Shows nothing for games without a report. */
export function PostGameReport({ game, season }: { game: Game; season?: string }) {
  const names = useTeamNames();
  const reports = useReports(game.league, season);
  const report = reports.data?.find(r => r.gameId === game.id);
  if (!report || !(isMapSo(game.home) || isMapSo(game.away))) return null;

  const weAreHome = isMapSo(game.home);
  const opponent = names.plain(game.league, weAreHome ? game.away : game.home);
  const rows = reportRows([report]);
  const partial = madeShotsOnly(report);
  const corrections = ([['Map-SO', scoreCorrection(report.us)], [opponent, scoreCorrection(report.them)]] as const).filter(([, by]) => by !== 0);
  return (
    <>
      {onePeriod(report) ? null : (
        <>
          <SectionTitle>Score by period</SectionTitle>
          <LineScore report={report} opponent={opponent} weAreHome={weAreHome} />
        </>
      )}

      <GameFlow league={game.league} season={season} report={report} opponent={opponent} weAreHome={weAreHome} />

      <SectionTitle>Recap</SectionTitle>
      <Card>
        <T variant="body" style={{ lineHeight: 23 }}>{recap(report, opponent)}</T>
      </Card>

      <SectionTitle help={<HelpButton label="Where Team stats come from" title="Team stats" message={GAME_STATS_SOURCE} />}>Team stats</SectionTitle>
      <Card style={{ paddingVertical: Spacing.xs }}>
        <TeamStatList rows={partial ? madeShotRows(rows) : rows} opponent={opponent} opponentFirst={weAreHome} centered />
      </Card>
      <T variant="caption">
        {partial ? 'Only made shots are shown. Missed shots weren’t fully recorded in this game.' : 'Highlighted: the better number. “--” means not recorded.'}
        {corrections.map(([name, by]) => ` The scorekeeper ${by < 0 ? 'took' : 'added'} ${Math.abs(by)} point${Math.abs(by) === 1 ? '' : 's'} ${by < 0 ? 'away from' : 'to'} ${name} during the game, so ${name}’s made shots add up to ${by < 0 ? 'more' : 'less'} than the final score.`)}{' '}
        <StatsHelpText />
      </T>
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
