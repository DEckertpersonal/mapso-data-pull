import { useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';

import { GamePage, type PageTeam } from '@/components/game-page';
import { PostGameReport } from '@/components/post-game-report';
import { Empty, Loading, Pill, T } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useDivisionGames, useTeamNames } from '@/hooks/use-data';
import { divisionName } from '@/lib/divisions';
import { clock, friendlyDay } from '@/lib/time';

/** A finished game from an earlier season that has a GameChanger report. */
export default function PastGameScreen() {
  const { season, league, id } = useLocalSearchParams<{ season: string; league: string; id: string }>();
  const games = useDivisionGames(league, season);
  const names = useTeamNames();

  if (games.loading && !games.data) return <Loading />;
  const game = games.data?.find(g => g.id === id);
  if (!game) return <View style={{ padding: Spacing.lg }}><Empty title="Couldn’t load this game" body="Go back and try again." /></View>;

  const start = new Date(game.start);
  const team = (name: string, note: string): PageTeam => ({ name, note, display: names.plain(league, name), town: names.town(league, name) });
  return (
    <GamePage
      title="Game"
      away={team(game.away, 'Away')}
      home={team(game.home, 'Home')}
      score={[game.awayScore, game.homeScore]}
      heading={
        <>
          <Pill label="FINAL" />
          <T variant="secondary">{friendlyDay(start)} · {clock(start)}</T>
          <T variant="caption">{divisionName(league)} · {season} season</T>
        </>
      }>
      <PostGameReport game={game} season={season} />
      {games.offline ? <T variant="caption" style={{ textAlign: 'center' }}>Offline: showing saved data.</T> : null}
    </GamePage>
  );
}
