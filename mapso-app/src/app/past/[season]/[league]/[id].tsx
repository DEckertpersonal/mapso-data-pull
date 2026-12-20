import { useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';

import { GamePage, type PageTeam } from '@/components/game-page';
import { PostGameReport } from '@/components/post-game-report';
import { Empty, Loading, Pill, T } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useDivisionGames, useHistory, useNonJblGames, useTeamNames } from '@/hooks/use-data';
import { divisionName } from '@/lib/divisions';
import { pastAsGame } from '@/lib/history';
import { clock, friendlyDay } from '@/lib/time';

/** A finished game that has a GameChanger report and is not on this season's JBL pages: an earlier season's JBL game,
 * a playoff game JBL never posted, or a non-JBL (tournament) game from any season. */
export default function PastGameScreen() {
  const { season, league, id } = useLocalSearchParams<{ season: string; league: string; id: string }>();
  const games = useDivisionGames(league, season);
  const history = useHistory();
  const nonJbl = useNonJblGames();
  const names = useTeamNames();

  const playoff = history.data?.find(g => g.kind === 'playoff' && g.id === id && g.season === season && g.league === league);
  const tournament = nonJbl.data?.find(g => g.id === id && g.season === season && g.league === league);
  const extra = playoff ?? tournament;
  const game = games.data?.find(g => g.id === id) ?? (extra ? pastAsGame(extra) : undefined);
  if (!game && ((games.loading && !games.data) || (history.loading && !history.data) || (nonJbl.loading && !nonJbl.data))) return <Loading />;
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
          <T variant="secondary">{extra ? friendlyDay(start) : `${friendlyDay(start)} · ${clock(start)}`}</T>
          <T variant="caption">
            {playoff ? `Playoffs · ${playoff.round} · ` : ''}
            {tournament ? `Non-JBL game · ${season} season` : `${divisionName(league)} · ${season} season`}
          </T>
        </>
      }>
      <PostGameReport game={game} season={season} />
      {games.offline ? <T variant="caption" style={{ textAlign: 'center' }}>Offline: showing saved data.</T> : null}
    </GamePage>
  );
}
