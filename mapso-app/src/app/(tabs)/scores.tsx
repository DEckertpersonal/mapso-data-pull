import { ComponentRef, useEffect, useMemo, useRef, useState } from 'react';
import { PanResponder, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { SlideInLeft, SlideInRight } from 'react-native-reanimated';

import { GameCard } from '@/components/game-card';
import { PickTeamPrompt, useTeamMenu } from '@/components/team-switcher';
import { Empty, Loading, Screen, T } from '@/components/ui';
import { READABLE_WIDTH, Spacing } from '@/constants/theme';
import { useDivisionGames } from '@/hooks/use-data';
import { useTheme } from '@/hooks/use-theme';
import { CELL_TEXT, useTableMetrics } from '@/components/table';
import { isMapSo, divisionName } from '@/lib/divisions';
import { dayKey, monthDay, weekday } from '@/lib/time';
import { useFollow } from '@/state/follow';


export default function ScoresScreen() {
  const t = useTheme();
  const DAY_W = useTableMetrics().w(64); // one day in the strip; grows with text size
  const { selected } = useFollow();
  const games = useDivisionGames(selected);
  const teamMenu = useTeamMenu();
  const stripRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const { width } = useWindowDimensions();

  const days = useMemo(() => {
    const map = new Map<string, Date>();
    (games.data ?? []).forEach(g => {
      const d = new Date(g.start);
      map.set(dayKey(d), d);
    });
    return [...map.entries()].map(([key, d]) => ({ key, d }));
  }, [games.data]);

  // Default to today, or the next day with games, or the last day of the season.
  const defaultDay = useMemo(() => {
    const today = dayKey(new Date());
    return (days.find(x => x.key >= today) ?? days.at(-1))?.key ?? null;
  }, [days]);

  // The picked day is remembered per team.
  const [picked, setPicked] = useState<Record<string, string>>({});
  const day = selected ? picked[selected] : undefined;
  const setDay = (key: string) => selected && setPicked(p => ({ ...p, [selected]: key }));
  const current = day && days.some(x => x.key === day) ? day : defaultDay;
  const idx = days.findIndex(x => x.key === current);

  // Keep the picked day in the middle of the strip, like ESPN.
  const firstScroll = useRef(true);
  useEffect(() => {
    if (idx < 0) return;
    const stripW = Math.min(width, READABLE_WIDTH); // the content column is capped on iPad
    const x = Math.max(0, Spacing.lg + idx * DAY_W + DAY_W / 2 - stripW / 2);
    stripRef.current?.scrollTo({ x, animated: !firstScroll.current });
    firstScroll.current = false;
  }, [idx, selected, days.length, width, DAY_W]);
  const todayKey = dayKey(new Date());

  // Swipe the games left/right to go to the next/previous game day, like ESPN.
  const [dir, setDir] = useState<1 | -1>(1);
  const step = (by: 1 | -1) => {
    const next = days[idx + by];
    if (!next) return;
    setDir(by);
    setDay(next.key);
  };
  // The gesture is created once; it always calls the latest `step` through a ref.
  const stepRef = useRef(step);
  useEffect(() => {
    stepRef.current = step;
  });
  // The ref is only read inside the gesture callbacks, never during render.
  // eslint-disable-next-line react-hooks/refs
  const [swipe] = useState(() =>
    PanResponder.create({
      onMoveShouldSetPanResponderCapture: (_, g) => Math.abs(g.dx) > 20 && Math.abs(g.dx) > Math.abs(g.dy) * 2,
      onPanResponderTerminationRequest: () => false,
      onPanResponderRelease: (_, g) => {
        if (g.dx < -50 || g.vx < -0.5) stepRef.current(1);
        else if (g.dx > 50 || g.vx > 0.5) stepRef.current(-1);
      },
    }),
  );

  const list = (games.data ?? [])
    .filter(g => dayKey(new Date(g.start)) === current)
    // Map-SO's game first, then by time.
    .sort((a, b) => Number(isMapSo(b.home) || isMapSo(b.away)) - Number(isMapSo(a.home) || isMapSo(a.away)) || a.start - b.start);

  return (
    <Screen
      title="Scores"
      subtitle={selected ? divisionName(selected) : undefined}
      onSubtitlePress={teamMenu}
      updatedAt={games.updatedAt}
      offline={games.offline}
      refreshing={games.refreshing}
      onRefresh={games.refresh}>
      {!selected ? <PickTeamPrompt /> : null}
      {selected && games.loading && !games.data ? <Loading /> : null}
      {selected && games.error ? <Empty title="Couldn’t load scores" body="Pull down to try again." /> : null}

      {days.length > 0 ? (
        <View style={[styles.strip, { borderColor: t.border }]}>
          <ScrollView ref={stripRef} horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: Spacing.lg }}>
            {days.map(x => {
              const on = x.key === current;
              const color = on ? t.text : t.textSecondary;
              return (
                <Pressable
                  key={x.key}
                  accessibilityRole="button"
                  accessibilityState={{ selected: on }}
                  accessibilityLabel={`${weekday(x.d)} ${monthDay(x.d)}`}
                  onPress={() => {
                    setDir(days.indexOf(x) >= idx ? 1 : -1);
                    setDay(x.key);
                  }}
                  style={[styles.day, { width: DAY_W }, on && { backgroundColor: t.border }]}>
                  <T {...CELL_TEXT} style={[styles.dayTop, { color }, on && styles.bold]}>{x.key === todayKey ? 'TODAY' : weekday(x.d).toUpperCase()}</T>
                  <T {...CELL_TEXT} style={[styles.dayBottom, { color }, on && styles.bold]}>{monthDay(x.d).toUpperCase()}</T>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      ) : null}

      <View {...swipe.panHandlers} style={styles.games}>
        <Animated.View key={current ?? 'none'} entering={(dir === 1 ? SlideInRight : SlideInLeft).duration(220)} style={{ gap: Spacing.md }}>
          {list.map(g => (
            <GameCard key={g.id} game={g} />
          ))}
        </Animated.View>
      </View>
      {selected && games.data && days.length === 0 ? <Empty title="No games scheduled yet" /> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  games: { minHeight: 320 },
  strip: { marginHorizontal: -Spacing.lg, paddingVertical: 6, borderBottomWidth: StyleSheet.hairlineWidth },
  day: { paddingVertical: 6, borderRadius: 8, alignItems: 'center', borderCurve: 'continuous' },
  dayTop: { fontSize: 11, letterSpacing: 0.3 },
  dayBottom: { fontSize: 12, letterSpacing: 0.3, marginTop: 1 },
  bold: { fontWeight: '700' },
});
