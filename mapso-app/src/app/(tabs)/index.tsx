import { TeamOverview } from '@/components/team-overview';
import { PickTeamPrompt, useTeamMenu } from '@/components/team-switcher';
import { Logo, Screen } from '@/components/ui';
import { useClubTeams, useDivisionGames } from '@/hooks/use-data';
import { divisionName } from '@/lib/divisions';
import { CURRENT_SEASON } from '@/lib/supabase';
import { useFollow } from '@/state/follow';

export default function HomeScreen() {
  const { selected } = useFollow();
  const games = useDivisionGames(selected);
  const club = useClubTeams();
  const teamMenu = useTeamMenu();

  return (
    <Screen
      hero={<Logo height={36} />}
      title={selected ? divisionName(selected) : 'MAPSO Hoops'}
      onTitlePress={selected ? teamMenu : undefined}
      subtitle={selected ? `Map-SO · ${CURRENT_SEASON} season` : undefined}
      updatedAt={games.updatedAt}
      offline={games.offline}
      refreshing={games.refreshing}
      onRefresh={() => {
        games.refresh();
        club.refresh();
      }}>
      {selected ? <TeamOverview league={selected} /> : <PickTeamPrompt />}
    </Screen>
  );
}
