import { Stack, useLocalSearchParams } from 'expo-router';

import { TeamOverview } from '@/components/team-overview';
import { Button, Screen } from '@/components/ui';
import { useDivisionGames } from '@/hooks/use-data';
import { divisionName } from '@/lib/divisions';
import { CURRENT_SEASON } from '@/lib/supabase';
import { useFollow } from '@/state/follow';

/** Any Map-SO team, opened from the Map-SO tab. */
export default function TeamScreen() {
  const { league } = useLocalSearchParams<{ league: string }>();
  const games = useDivisionGames(league);
  const { followed, toggle } = useFollow();
  const following = followed.includes(league);

  return (
    <>
      <Stack.Screen options={{ title: '' }} />
      <Screen
        title={divisionName(league)}
        subtitle={`Map-SO · ${CURRENT_SEASON} season`}
        updatedAt={games.updatedAt}
        offline={games.offline}
        refreshing={games.refreshing}
        onRefresh={games.refresh}>
        <Button kind={following ? 'plain' : 'primary'} label={following ? 'Following ✓' : 'Follow this team'} onPress={() => toggle(league)} />
        <TeamOverview league={league} />
      </Screen>
    </>
  );
}
