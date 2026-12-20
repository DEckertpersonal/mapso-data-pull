import { StyleSheet } from 'react-native';

import { PastGameLink } from '@/components/past-game-link';
import { CELL_TEXT, useTableMetrics } from '@/components/table';
import { Card, T, TeamBadge } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { usePastReportId, useTeamNames } from '@/hooks/use-data';
import { useTheme } from '@/hooks/use-theme';
import type { PastGame } from '@/lib/api';
import { isPlayoff, mapSoResult } from '@/lib/history';
import { monthDay } from '@/lib/time';

const dateOf = (iso: string) => new Date(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10));

/** Map-SO's games, one row each. Playoff rows show the round where others show the date. Rows with a report open it. */
export function PastGameList({ games, league }: { games: PastGame[]; league: string }) {
  const t = useTheme();
  const m = useTableMetrics();
  const reportId = usePastReportId();
  const names = useTeamNames();
  const first = games.some(isPlayoff) ? m.w(58) : m.w(54);
  return (
    <Card style={{ paddingVertical: Spacing.xs }}>
      {games.map((g, i) => {
        const r = mapSoResult(g);
        return (
          <PastGameLink key={g.id ?? `${g.date}|${g.home}|${g.away}`} game={g} id={reportId(g)} arrow="aligned" style={[styles.row, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: t.border }]}>
            <T variant="secondary" {...CELL_TEXT} style={{ width: first }}>{isPlayoff(g) ? g.round : monthDay(dateOf(g.date))}</T>
            <T variant="secondary" {...CELL_TEXT} style={{ width: m.w(17) }}>{r.home ? 'vs' : '@'}</T>
            <TeamBadge name={r.opponent} size={22} />
            <T variant="body" {...CELL_TEXT} style={{ flex: 1, fontSize: 14 }}>{names.plain(league, r.opponent)}</T>
            <T variant="label" {...CELL_TEXT} style={{ color: r.result === 'W' ? t.win : r.result === 'L' ? t.accent : t.textSecondary, width: m.w(18) }}>{r.result}</T>
            <T variant="label" {...CELL_TEXT} style={styles.num}>{r.us}-{r.them}</T>
          </PastGameLink>
        );
      })}
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 10 },
  num: { textAlign: 'right', fontVariant: ['tabular-nums'] },
});
