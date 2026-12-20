import { useState } from 'react';

import { PastGameList } from '@/components/past-game-list';
import { Card, Empty, Loading, Screen, Segmented, T } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useNonJblGames } from '@/hooks/use-data';
import { divisionName } from '@/lib/divisions';
import { previousSeason, record } from '@/lib/history';
import { CURRENT_SEASON } from '@/lib/supabase';

const short = (season: string) => season.slice(2); // 2025-26 -> 25-26

/** Map-SO's games outside the JBL (tournaments), by season. They never count in JBL standings or stats. */
export default function NonJblScreen() {
  const q = useNonJblGames();
  const seasons = [previousSeason(), CURRENT_SEASON];
  const [season, setSeason] = useState(CURRENT_SEASON);
  const games = (q.data ?? []).filter(g => g.season === season);
  const r = record(games);
  return (
    <Screen title="Non-JBL games" updatedAt={null} offline={q.offline} refreshing={q.refreshing} onRefresh={q.refresh}>
      <Segmented value={season} onChange={setSeason} options={seasons.map(s => ({ value: s, label: short(s) }))} />
      {q.loading && !q.data ? (
        <Loading />
      ) : q.error && !q.data ? (
        <Empty title="Couldn’t load these games" body="Pull down to try again." />
      ) : games.length === 0 ? (
        <Empty title={`No non-JBL games in ${season}`} />
      ) : (
        <>
          <Card style={{ paddingVertical: Spacing.sm }}>
            <T variant="label">Tournaments {r.w}-{r.l}{r.t ? `-${r.t}` : ''}</T>
            <T variant="caption" style={{ marginTop: 2 }}>{season} · {divisionName(games[0].league)}</T>
          </Card>
          <PastGameList games={games} league={games[0].league} />
          <T variant="caption">
            Tournament games, newest first. They don’t count in JBL standings, records or Team stats.
            {games.some(g => g.hasReport) ? ' Games with an arrow have a game report.' : ''}
          </T>
        </>
      )}
    </Screen>
  );
}
