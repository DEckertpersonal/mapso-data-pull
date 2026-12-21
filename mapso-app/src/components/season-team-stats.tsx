import { HelpButton } from '@/components/help-button';
import { StatsHelpText } from '@/components/season-stats';
import { StickySection } from '@/components/sticky';
import { TeamStatHead, TeamStatList } from '@/components/team-stat-list';
import { Card, SectionTitle, T } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useReports } from '@/hooks/use-data';
import { TEAM_STATS_SOURCE } from '@/lib/data-sources';
import { reportRows } from '@/lib/report';

/** Season box score numbers for Map-SO next to its opponents. Shows nothing without report data. */
export function SeasonTeamStats({ league, played }: { league: string; played: number }) {
  // Season averages describe the JBL regular season: playoff and tournament games stay out.
  const games = (useReports(league).data ?? []).filter(g => (g.gameType ?? 'league') === 'league');
  if (games.length === 0) return null;
  return (
    <>
      <SectionTitle help={<HelpButton label="Where Team stats come from" title="Team stats" message={TEAM_STATS_SOURCE} />}>Team stats</SectionTitle>
      <StickySection bar={<TeamStatHead label="Team stats" opponent="Opponents" />}>
        <Card style={{ paddingVertical: Spacing.xs }}>
          <TeamStatList rows={reportRows(games)} opponent="Opponents" />
        </Card>
      </StickySection>
      <T variant="caption">
        Per game, from {games.length} of {Math.max(played, games.length)} games played. Percentages use all shots this season. Highlighted: the better number. “--” means not recorded.{' '}
        <StatsHelpText />
      </T>
    </>
  );
}
