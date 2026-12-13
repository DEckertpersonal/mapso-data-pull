import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useState } from 'react';

// Followed teams live on the phone only: no account, no name.
const KEY = 'follow:v1';

export const ALERT_KINDS = ['final', 'standings', 'gameday', 'change', 'recap'] as const;
export type AlertKind = (typeof ALERT_KINDS)[number];
export type AlertPrefs = Record<AlertKind, boolean>;
const ALL_ON: AlertPrefs = { final: true, standings: true, gameday: true, change: true, recap: true };

interface FollowState {
  ready: boolean;
  onboarded: boolean;
  followed: string[]; // division codes, primary first
  selected: string | null; // team shown on Home / Scores / Standings right now
  alerts: Record<string, Partial<AlertPrefs>>; // per division; missing = on
}

interface FollowApi extends FollowState {
  setFollowed: (leagues: string[], primary?: string) => void;
  toggle: (league: string) => void;
  makePrimary: (league: string) => void;
  select: (league: string) => void;
  finishOnboarding: () => void;
  alertsFor: (league: string) => AlertPrefs;
  setAlert: (league: string, kind: AlertKind, on: boolean) => void;
}

const Ctx = createContext<FollowApi | null>(null);

export function FollowProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<FollowState>({ ready: false, onboarded: false, followed: [], selected: null, alerts: {} });

  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then(raw => {
        const saved = raw ? JSON.parse(raw) : {};
        const followed: string[] = Array.isArray(saved.followed) ? saved.followed : [];
        const alerts = saved.alerts && typeof saved.alerts === 'object' ? saved.alerts : {};
        setState({ ready: true, onboarded: !!saved.onboarded, followed, selected: followed[0] ?? null, alerts });
      })
      .catch(() => setState(s => ({ ...s, ready: true })));
  }, []);

  const update = useCallback((fn: (s: FollowState) => FollowState) => {
    setState(prev => {
      const next = fn(prev);
      if (next.selected && !next.followed.includes(next.selected)) next.selected = next.followed[0] ?? null;
      if (!next.selected) next.selected = next.followed[0] ?? null;
      AsyncStorage.setItem(KEY, JSON.stringify({ onboarded: next.onboarded, followed: next.followed, alerts: next.alerts })).catch(() => {});
      return next;
    });
  }, []);

  const api = useMemo<FollowApi>(
    () => ({
      ...state,
      setFollowed: (leagues, primary) =>
        update(s => {
          const list = primary ? [primary, ...leagues.filter(l => l !== primary)] : leagues;
          return { ...s, followed: list, selected: list[0] ?? null };
        }),
      toggle: league =>
        update(s => ({
          ...s,
          followed: s.followed.includes(league) ? s.followed.filter(l => l !== league) : [...s.followed, league],
        })),
      makePrimary: league =>
        update(s => ({ ...s, followed: [league, ...s.followed.filter(l => l !== league)] })),
      select: league => update(s => ({ ...s, selected: league })),
      finishOnboarding: () => update(s => ({ ...s, onboarded: true })),
      // Standings (new in 1.1) starts out matching the team's final-score switch.
      alertsFor: league => ({ ...ALL_ON, standings: state.alerts[league]?.final ?? true, ...state.alerts[league] }),
      setAlert: (league, kind, on) =>
        update(s => ({ ...s, alerts: { ...s.alerts, [league]: { ...s.alerts[league], [kind]: on } } })),
    }),
    [state, update],
  );

  return <Ctx.Provider value={api}>{children}</Ctx.Provider>;
}

export function useFollow(): FollowApi {
  const v = useContext(Ctx);
  if (!v) throw new Error('useFollow must be used inside FollowProvider');
  return v;
}
