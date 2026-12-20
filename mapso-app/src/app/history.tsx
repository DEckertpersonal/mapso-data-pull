import { StyleSheet, View } from 'react-native';

import { CELL_TEXT, COLUMN_GAP, MAX_TEXT_SCALE, useTableMetrics } from '@/components/table';
import { PastGameLink } from '@/components/past-game-link';
import { Card, Empty, Loading, Screen, SectionTitle, T, TeamBadge } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useHistory, usePastReportId, usePastStandings, useTeamNames } from '@/hooks/use-data';
import { useTheme } from '@/hooks/use-theme';
import { divisionName, isMapSo, ordinal } from '@/lib/divisions';
import type { PastGame } from '@/lib/api';
import { byRound, isPlayoff, mapSoResult, mapSoSeasons, PastTeamSeason, playoffSummary, previousSeason } from '@/lib/history';
import { monthDay } from '@/lib/time';

const dateOf = (iso: string) => new Date(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10));

export default function HistoryScreen() {
  const q = useHistory();
  const seasons = mapSoSeasons(q.data ?? []);
  return (
    <Screen title={`${previousSeason()} Results`} updatedAt={null} offline={q.offline} refreshing={q.refreshing} onRefresh={q.refresh}>
      {q.loading && !q.data ? <Loading /> : null}
      {q.error && !q.data ? <Empty title="Couldn’t load last season" body="Pull down to try again." /> : null}
      {q.data && seasons.length === 0 ? <Empty title="No past results yet" /> : null}
      {seasons.map(s => <SeasonBlock key={`${s.season}|${s.league}`} s={s} showSeason={seasons.length > 1} />)}
    </Screen>
  );
}

function SeasonBlock({ s, showSeason }: { s: PastTeamSeason; showSeason: boolean }) {
  const t = useTheme();
  const m = useTableMetrics();
  /** A right-aligned number column: scaled width, and the shared gap before it. */
  const numCol = (base: number) => [styles.num, { width: m.w(base), marginLeft: COLUMN_GAP - GAP }];
  const reportId = usePastReportId();
  const table = usePastStandings(s.league, s.season).data ?? [];
  const playoffs = byRound(s.games.filter(isPlayoff));
  const regular = s.games.filter(g => !isPlayoff(g));
  const run = playoffSummary(s.games);
  const results = regular.map(mapSoResult);
  const w = results.filter(r => r.result === 'W').length;
  const l = results.filter(r => r.result === 'L').length;
  const tie = results.filter(r => r.result === 'T').length;
  const pf = results.reduce((n, r) => n + r.us, 0);
  const pa = results.reduce((n, r) => n + r.them, 0);
  const ours = table.find(x => isMapSo(x.team));
  const place = ours ? table.filter(x => x.points > ours.points).length + 1 : 0;
  const tied = ours ? table.filter(x => x.points === ours.points).length > 1 : false;

  return (
    <>
      <Card>
        {showSeason ? <T variant="caption">{s.season}</T> : null}
        <T variant="heading">Map-SO {divisionName(s.league)}</T>
        {run ? (
          <T variant="label" {...CELL_TEXT} style={{ marginTop: Spacing.sm }}>
            Playoffs {run.w}-{run.l}{run.finish ? ` · ${run.finish}` : ''}
          </T>
        ) : null}
        {run ? <T variant="caption" {...CELL_TEXT} style={{ marginTop: Spacing.md }}>Regular season</T> : null}
        <View style={[styles.stats, run && { marginTop: Spacing.xs }]}>
          <Stat label="Record" value={`${w}-${l}${tie ? `-${tie}` : ''}`} />
          <Stat label="Finish" value={place ? `${tied ? 'T-' : ''}${ordinal(place)}` : '--'} sub={table.length ? `of ${table.length}` : undefined} />
          <Stat label="Pts / game" value={(pf / Math.max(results.length, 1)).toFixed(1)} sub={`allowed ${(pa / Math.max(results.length, 1)).toFixed(1)}`} />
        </View>
      </Card>

      {playoffs.length ? (
        <>
          <SectionTitle>Playoffs</SectionTitle>
          <GameList games={playoffs} league={s.league} />
        </>
      ) : null}
      <SectionTitle>{playoffs.length ? 'Regular season' : 'Games'}</SectionTitle>
      <GameList games={regular} league={s.league} />
      {s.games.some(reportId) ? <T variant="caption">Games with an arrow have a game report.</T> : null}
      {s.games.some(g => g.isForfeit) ? <T variant="caption">Includes forfeits.</T> : null}

      {table.length ? (
        <>
          <SectionTitle>Final standings</SectionTitle>
          <Card style={{ paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm }}>
            <View style={styles.row}>
              <T variant="caption" {...CELL_TEXT} style={{ width: m.w(22) }}>#</T>
              <T variant="caption" {...CELL_TEXT} style={{ flex: 1, fontWeight: '700' }}>Team</T>
              <T variant="caption" {...CELL_TEXT} style={[numCol(52), { fontWeight: '700' }]}>W-L</T>
              <T variant="caption" {...CELL_TEXT} style={[numCol(28), { fontWeight: '700' }]}>PTS</T>
              <T variant="caption" {...CELL_TEXT} style={[numCol(40), { fontWeight: '700' }]}>DIFF</T>
            </View>
            {table.map(x => {
              const mine = isMapSo(x.team);
              const rank = table.filter(y => y.points > x.points).length + 1;
              return (
                <View key={x.team} style={[styles.row, { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: t.border }, mine && { backgroundColor: t.highlight, marginHorizontal: -Spacing.md, paddingHorizontal: Spacing.md }]}>
                  <T variant="caption" {...CELL_TEXT} style={{ width: m.w(22) }}>{rank}</T>
                  <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <TeamBadge name={x.team} size={22} />
                    <T variant="body" {...CELL_TEXT} style={[{ flex: 1, fontSize: 15 }, mine && { fontWeight: '700' }]}>{x.team}</T>
                  </View>
                  <T variant="body" {...CELL_TEXT} style={[numCol(52), { fontSize: 15 }]}>{x.wins}-{x.loss}{x.tie ? `-${x.tie}` : ''}</T>
                  <T variant="body" {...CELL_TEXT} style={[numCol(28), { fontSize: 15, fontWeight: '700' }]}>{x.points}</T>
                  <T variant="body" {...CELL_TEXT} style={[numCol(40), { fontSize: 15 }]}>{x.diff > 0 ? `+${x.diff}` : x.diff}</T>
                </View>
              );
            })}
          </Card>
          <T variant="caption">Ranked by standings points; teams with equal points share a place.</T>
        </>
      ) : null}
    </>
  );
}

/** Map-SO's games, one row each. Playoff rows show the round where others show the date. */
function GameList({ games, league }: { games: PastGame[]; league: string }) {
  const t = useTheme();
  const m = useTableMetrics();
  const reportId = usePastReportId();
  const names = useTeamNames();
  const first = games.some(isPlayoff) ? m.w(58) : m.w(49);
  return (
    <Card style={{ paddingVertical: Spacing.xs }}>
      {games.map((g, i) => {
        const r = mapSoResult(g);
        return (
          <PastGameLink key={`${g.date}|${g.home}|${g.away}`} game={g} id={reportId(g)} arrow="aligned" style={[styles.row, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: t.border }]}>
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

function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <View style={{ flex: 1 }}>
      <T variant="caption" {...CELL_TEXT}>{label}</T>
      <T variant="heading" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} maxFontSizeMultiplier={MAX_TEXT_SCALE} style={{ fontVariant: ['tabular-nums'] }}>
        {value}
      </T>
      {sub ? <T variant="caption" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} maxFontSizeMultiplier={MAX_TEXT_SCALE}>{sub}</T> : null}
    </View>
  );
}

/** Gap between items in a row; number columns add margin up to COLUMN_GAP. */
const GAP = 6;

const styles = StyleSheet.create({
  stats: { flexDirection: 'row', marginTop: Spacing.md, gap: Spacing.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: GAP, paddingVertical: 10 },
  num: { textAlign: 'right', fontVariant: ['tabular-nums'] },
});
