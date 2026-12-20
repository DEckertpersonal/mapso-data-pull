import { CompareTable } from '@/components/compare-table';
import { Card, SectionTitle, T } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useReports } from '@/hooks/use-data';
import { ourOnlyRows, reportRows } from '@/lib/report';

/** Season box score numbers for Map-SO next to its opponents. Shows nothing without report data. */
export function SeasonTeamStats({ league, played }: { league: string; played: number }) {
  const games = useReports(league).data ?? [];
  if (games.length === 0) return null;
  const rows = reportRows(games);
  return (
    <>
      <SectionTitle>Team stats</SectionTitle>
      <Card style={{ paddingVertical: Spacing.sm }}>
        <CompareTable
          left="Map-SO"
          right="Opponents"
          rows={[
            ...rows.map((r, i) => ({ key: r.key, label: r.label, left: r.us, right: r.them, better: -r.better, group: rows[i - 1]?.group !== r.group ? r.group : undefined })),
            ...ourOnlyRows(games).map((r, i) => ({ key: r.key, label: r.label, left: r.value, right: '', better: 0, group: i === 0 ? 'Map-SO only' : undefined })),
          ]}
        />
      </Card>
      <T variant="caption">
        Per game, from {games.length} of {Math.max(played, games.length)} games played. Percentages use all shots this season.
      </T>
    </>
  );
}
