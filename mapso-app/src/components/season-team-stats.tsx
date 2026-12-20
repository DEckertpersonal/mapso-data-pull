import { StatsHelpText } from '@/components/season-stats';
import { TeamStatList } from '@/components/team-stat-list';
import { Card, SectionTitle, T } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useReports } from '@/hooks/use-data';
import { reportRows } from '@/lib/report';

/** Season box score numbers for Map-SO next to its opponents. Shows nothing without report data. */
export function SeasonTeamStats({ league, played }: { league: string; played: number }) {
  const games = useReports(league).data ?? [];
  if (games.length === 0) return null;
  return (
    <>
      <SectionTitle>Team stats</SectionTitle>
      <Card style={{ paddingVertical: Spacing.xs }}>
        <TeamStatList rows={reportRows(games)} opponent="Opponents" />
      </Card>
      <T variant="caption">
        Per game, from {games.length} of {Math.max(played, games.length)} games played. Percentages use all shots this season. Highlighted: the better number. “--” means not recorded.{' '}
        <StatsHelpText />
      </T>
    </>
  );
}
