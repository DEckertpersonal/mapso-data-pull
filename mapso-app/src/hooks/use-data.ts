import { useCallback, useMemo } from 'react';
import { Linking } from 'react-native';

import { fetchClubGames, fetchClubTeams, fetchDivisionGames, fetchHistory, fetchNonJblGames, fetchPastReportIds, fetchRecords, fetchReports, fetchScoreFlow, fetchStandings, fetchTeamNames, fetchVenues, PastGame, pastGameKey, TeamNames, Venue } from '@/lib/api';
import { isMapSo } from '@/lib/divisions';
import { REPORT_LEAGUE } from '@/lib/report';
import { CURRENT_SEASON } from '@/lib/supabase';
import { useCachedQuery } from './use-cached-query';

export const useClubTeams = () => useCachedQuery('club-teams', fetchClubTeams);

export const useClubGames = () => useCachedQuery('club-games', fetchClubGames);

/** Saved data for an earlier season gets its own key. */
const inSeason = (season: string) => (season === CURRENT_SEASON ? '' : `${season}:`);

export const useDivisionGames = (league: string | null, season = CURRENT_SEASON) =>
  useCachedQuery(league ? `games:${inSeason(season)}${league}` : null, () => fetchDivisionGames(league!, season));

export const useStandings = (league: string | null) =>
  useCachedQuery(league ? `standings:${league}` : null, () => fetchStandings(league!));

/** Standings from an earlier season (they no longer change). */
export const usePastStandings = (league: string | null, season: string) =>
  useCachedQuery(league ? `standings:${season}:${league}` : null, () => fetchStandings(league!, season));

/** Post Game Reports for a division; null data where there are none. */
export const useReports = (league: string, season = CURRENT_SEASON) =>
  useCachedQuery(season !== CURRENT_SEASON || league === REPORT_LEAGUE ? `reports:${inSeason(season)}${league}` : null, () => fetchReports(league, season));

/** One game's running score, for the Game flow chart. */
export const useScoreFlow = (league: string, gameId: string, season = CURRENT_SEASON) =>
  useCachedQuery(`flow:${inSeason(season)}${league}:${gameId}`, () => fetchScoreFlow(league, gameId, season));

/** Every completed game from earlier seasons. */
export const useHistory = () => useCachedQuery('history', fetchHistory);

/** Map-SO's non-JBL games (tournaments), every season. */
export const useNonJblGames = () => useCachedQuery('non-jbl', fetchNonJblGames);

/** Looks up the Game ID of an earlier season's game, if it has a report to open. */
export function usePastReportId() {
  const ids = useCachedQuery('past-reports', fetchPastReportIds).data;
  return useCallback(
    (g: PastGame): string | undefined => (g.kind === 'tournament' ? (g.hasReport ? g.id : undefined) : g.id ?? ids?.[pastGameKey(g)]),
    [ids],
  );
}

/**
 * Short names from the ref_teams table: `compact` for tight spots ("Newark Star", "Madison-M"),
 * `town` for badge initials. Falls back to the name itself.
 */
export function useTeamNames() {
  const q = useCachedQuery('team-names', () => fetchTeamNames());
  return useMemo(() => {
    const map = new Map<string, TeamNames>();
    q.data?.forEach(n => map.set(`${n.league}|${n.name.toLowerCase()}`, n));
    const get = (league: string, name: string) => map.get(`${league}|${name.toLowerCase()}`);
    // A color is dropped only when no other team in the division would end up with the same name
    // (e.g. B4-Gold keeps "Chatham Blue" and "Chatham White").
    const bases = new Map<string, number>();
    q.data?.forEach(n => {
      const k = `${n.league}|${withoutColor(n.name).toLowerCase()}`;
      bases.set(k, (bases.get(k) ?? 0) + 1);
    });
    /** The name without its team color ("Madison Maroon" -> "Madison"), unless that would be ambiguous. */
    const plain = (league: string, name: string) => {
      if (isMapSo(name)) return 'Map-SO';
      if (RENAMED[name]) return RENAMED[name];
      const base = withoutColor(name);
      return base !== name && (bases.get(`${league}|${base.toLowerCase()}`) ?? 0) <= 1 ? base : name;
    };
    return {
      compact: (league: string, name: string) => (isMapSo(name) ? 'Map-SO' : get(league, name)?.compact || name),
      town: (league: string, name: string) => get(league, name)?.town,
      plain,
      /** `plain`, held to 12 characters for the Standings table. */
      short: (league: string, name: string) => {
        const p = plain(league, name);
        // A color kept to tell two teams apart shrinks to its first letter ("Chatham Blue" -> "Chatham B").
        const color = p.match(COLOR)?.[1];
        const town = withoutColor(p);
        const shortTown = SHORT_TOWN[town] ?? town;
        return color ? `${shortTown} ${color[0].toUpperCase()}` : shortTown;
      },
    };
  }, [q.data]);
}

const COLOR = /\s+(Blue|White|Maroon|Green|Gray|Grey|Red|Gold|Yellow|Navy|Black|Silver|Purple)$/i;
/** Names shortened by hand (each is the only team from its town in its division). */
const RENAMED: Record<string, string> = {
  'Newark - N Star Acad': 'Newark',
  'Newark - N Star Academy': 'Newark',
};
const withoutColor = (name: string) => name.replace(COLOR, '');

/** Standings short forms for towns that would push a name past 12 characters. */
const SHORT_TOWN: Record<string, string> = {
  'Basking Ridge': 'B Ridge',
  'Berkeley Heights': 'Berkeley Hts',
  'South Plainfield': 'S Plainfield',
  'Chester/Mendham': 'Chester/Mend',
  'Mountain Lakes': 'Mtn Lakes',
  'New Providence': 'New Prov',
};

/** Each team's current W-L (W-L-T when it has a tie), from one query for every division. */
export function useRecords() {
  const q = useCachedQuery('records', () => fetchRecords());
  return useMemo(() => {
    const map = new Map<string, string>();
    q.data?.forEach(r => map.set(`${r.league}|${r.team.toLowerCase()}`, `${r.wins}-${r.loss}${r.tie ? `-${r.tie}` : ''}`));
    return (league: string, name: string) => map.get(`${league}|${name.toLowerCase()}`);
  }, [q.data]);
}

export function useVenues() {
  const q = useCachedQuery('venues', fetchVenues);
  return useMemo(() => {
    const map = new Map<string, Venue>();
    q.data?.forEach(v => map.set(v.location, v));
    return map;
  }, [q.data]);
}

/** Gym name to show, e.g. "Madison HS (Aux Gym)". */
export function venueLabel(location: string, venues: Map<string, Venue>): string {
  return venues.get(location)?.shortName || location;
}

/** Opens Google Maps on the gym's building (the app when installed, otherwise the website). */
export function openInMaps(location: string, venues: Map<string, Venue>) {
  const v = venues.get(location);
  const query = `${(v?.facility || location).replace(/\s+-\s+/, ' ')}, NJ`;
  Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`).catch(() => {});
}
