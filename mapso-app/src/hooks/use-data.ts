import { useMemo } from 'react';
import { Linking } from 'react-native';

import { fetchClubGames, fetchClubTeams, fetchDivisionGames, fetchHistory, fetchStandings, fetchTeamNames, fetchVenues, TeamNames, Venue } from '@/lib/api';
import { isMapSo } from '@/lib/divisions';
import { useCachedQuery } from './use-cached-query';

export const useClubTeams = () => useCachedQuery('club-teams', fetchClubTeams);

export const useClubGames = () => useCachedQuery('club-games', fetchClubGames);

export const useDivisionGames = (league: string | null) =>
  useCachedQuery(league ? `games:${league}` : null, () => fetchDivisionGames(league!));

export const useStandings = (league: string | null) =>
  useCachedQuery(league ? `standings:${league}` : null, () => fetchStandings(league!));

/** Standings from an earlier season (they no longer change). */
export const usePastStandings = (league: string | null, season: string) =>
  useCachedQuery(league ? `standings:${season}:${league}` : null, () => fetchStandings(league!, season));

/** Every completed game from earlier seasons. */
export const useHistory = () => useCachedQuery('history', fetchHistory);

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
    return {
      compact: (league: string, name: string) => (isMapSo(name) ? 'Map-SO' : get(league, name)?.compact || name),
      town: (league: string, name: string) => get(league, name)?.town,
    };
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

/** Opens Apple Maps on the gym's building. */
export function openInMaps(location: string, venues: Map<string, Venue>) {
  const v = venues.get(location);
  const query = `${(v?.facility || location).replace(/\s+-\s+/, ' ')}, NJ`;
  Linking.openURL(`https://maps.apple.com/?q=${encodeURIComponent(query)}`).catch(() => {});
}
