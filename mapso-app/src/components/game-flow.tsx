import { Stack } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { CELL_TEXT, useTableMetrics } from '@/components/table';
import { Card, SectionTitle, T } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useScoreFlow } from '@/hooks/use-data';
import { useTheme } from '@/hooks/use-theme';
import { flowIndexAt, FlowPoint, GameReport, periodLabel } from '@/lib/report';

const HEIGHT = 180;
const LINE = 2.5;

/** Both teams' running score as step lines. Touch or drag across it to see the score at that point. */
export function GameFlow({ league, season, report, opponent, weAreHome }: { league: string; season?: string; report: GameReport; opponent: string; weAreHome: boolean }) {
  const t = useTheme();
  const m = useTableMetrics();
  const flow = useScoreFlow(league, report.gameId, season).data ?? [];
  const [width, setWidth] = useState(0);
  const [touched, setTouched] = useState<number | null>(null);
  if (flow.length < 2) return null;

  const periods = report.periods.length;
  const high = Math.max(report.us.pts, report.them.pts);
  const step = high <= 50 ? 10 : 20;
  const top = Math.max(step, Math.ceil(high / step) * step);
  const ticks = Array.from({ length: top / step + 1 }, (_, i) => i * step);
  const px = (x: number) => (x / periods) * width;
  const py = (score: number) => HEIGHT - (score / top) * HEIGHT;

  const at = touched == null ? flow.length - 1 : flowIndexAt(flow, touched);
  const now = flow[at];
  const period = Math.min(periods - 1, Math.floor(touched ?? 0));
  const when = touched == null ? 'Final' : periods === 1 ? 'During the game' : periodLabel(report.periodType, period);
  const touch = (pageX: number) => width > 0 && setTouched(Math.min(periods, Math.max(0, (pageX / width) * periods)));
  const move = (by: number) => setTouched(flow[Math.min(flow.length - 1, Math.max(0, at + by))].x);

  const color = { us: t.accent, them: t.textSecondary };
  const name = { us: 'Map-SO', them: opponent };
  const order = weAreHome ? (['them', 'us'] as const) : (['us', 'them'] as const);
  const lead = report.ourLargestLead >= report.theirLargestLead ? (['Map-SO', report.ourLargestLead] as const) : ([opponent, report.theirLargestLead] as const);

  return (
    <>
      {/* iOS 26 goes back on a swipe anywhere, which would hijack dragging on the chart. The edge swipe still works. */}
      <Stack.Screen options={{ fullScreenGestureEnabled: false }} />
      <SectionTitle>Game flow</SectionTitle>
      <Card>
        <View style={styles.legend}>
          {order.map(s => (
            <View key={s} style={[styles.key, s === order[1] && styles.keyRight]}>
              <View style={[styles.swatch, { backgroundColor: color[s] }]} />
              <T variant="label" {...CELL_TEXT} adjustsFontSizeToFit minimumFontScale={0.75} style={styles.name}>{name[s]}</T>
              <T variant="label" {...CELL_TEXT} style={styles.num}>{now[s]}</T>
            </View>
          ))}
        </View>
        <T variant="caption" {...CELL_TEXT} style={styles.when}>{when}</T>

        <View style={styles.chart}>
          <View style={{ width: m.w(24), height: HEIGHT }}>
            {ticks.map(v => (
              <T key={v} variant="caption" {...CELL_TEXT} style={[styles.tick, { top: py(v) - m.w(8) }]}>{v}</T>
            ))}
          </View>
          <View
            accessible
            accessibilityRole="adjustable"
            accessibilityLabel={`Game flow chart. Final score Map-SO ${report.us.pts}, ${opponent} ${report.them.pts}.`}
            accessibilityValue={{ text: `${when}: Map-SO ${now.us}, ${opponent} ${now.them}` }}
            accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
            onAccessibilityAction={e => move(e.nativeEvent.actionName === 'increment' ? 1 : -1)}
            style={styles.plot}
            onLayout={e => setWidth(e.nativeEvent.layout.width)}
            onStartShouldSetResponder={() => true}
            onMoveShouldSetResponder={() => true}
            onResponderGrant={e => touch(e.nativeEvent.locationX)}
            onResponderMove={e => touch(e.nativeEvent.locationX)}
            onResponderRelease={() => setTouched(null)}
            onResponderTerminate={() => setTouched(null)}>
            {/* Nothing inside takes touches, so locationX is always measured from the plot. */}
            <View pointerEvents="none" style={StyleSheet.absoluteFill}>
              {ticks.map(v => (
                <View key={v} style={[styles.grid, { top: py(v), backgroundColor: t.border }]} />
              ))}
              {report.periods.slice(1).map((_, i) => (
                <View key={i} style={[styles.periodLine, { left: px(i + 1), backgroundColor: t.border }]} />
              ))}
              {width > 0 ? (
                <>
                  <StepLine flow={flow} side="them" color={color.them} px={px} py={py} />
                  <StepLine flow={flow} side="us" color={color.us} px={px} py={py} />
                </>
              ) : null}
              {touched != null ? (
                <>
                  <View style={[styles.cursor, { left: px(touched), backgroundColor: t.text }]} />
                  {(['them', 'us'] as const).map(s => (
                    <View key={s} style={[styles.dot, { left: px(touched) - 5, top: py(now[s]) - 5, backgroundColor: color[s], borderColor: t.card }]} />
                  ))}
                </>
              ) : null}
            </View>
          </View>
        </View>
        <View style={[styles.periods, { marginLeft: m.w(24) }]}>
          {report.periods.map((_, i) => (
            <T key={i} variant="caption" {...CELL_TEXT} style={styles.period}>{periods === 1 ? 'Full game' : periodLabel(report.periodType, i)}</T>
          ))}
        </View>
        <T variant="caption" {...CELL_TEXT} style={styles.axis}>Game progression</T>

        {[
          ['Largest lead', lead[1] > 0 ? `${lead[0]} by ${lead[1]}` : 'None'],
          ['Lead changes', String(report.leadChanges)],
          ['Ties', String(report.ties)],
        ].map(([label, value]) => (
          <View key={label} style={[styles.fact, { borderTopColor: t.border }]}>
            <T variant="body" {...CELL_TEXT}>{label}</T>
            <T variant="label" {...CELL_TEXT} style={[styles.num, styles.factValue]}>{value}</T>
          </View>
        ))}
      </Card>
    </>
  );
}

/** A score over time: flat until the next basket, then straight up (or down, when the scorekeeper corrects it). */
function StepLine({ flow, side, color, px, py }: { flow: FlowPoint[]; side: 'us' | 'them'; color: string; px: (x: number) => number; py: (score: number) => number }) {
  const changes = flow.filter((p, i) => i === 0 || p[side] !== flow[i - 1][side]);
  const end = flow[flow.length - 1].x;
  return (
    <>
      {changes.map((p, i) => {
        const x = px(p.x);
        const y = py(p[side]);
        const next = px(changes[i + 1]?.x ?? end);
        const from = i > 0 ? py(changes[i - 1][side]) : y;
        return (
          <View key={p.x}>
            <View style={{ position: 'absolute', left: x - LINE / 2, top: y - LINE / 2, width: next - x + LINE, height: LINE, backgroundColor: color }} />
            {from !== y ? <View style={{ position: 'absolute', left: x - LINE / 2, top: Math.min(from, y) - LINE / 2, width: LINE, height: Math.abs(from - y) + LINE, backgroundColor: color }} /> : null}
          </View>
        );
      })}
    </>
  );
}

const styles = StyleSheet.create({
  legend: { flexDirection: 'row', gap: Spacing.lg },
  key: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6 },
  keyRight: { justifyContent: 'flex-end' },
  swatch: { width: 12, height: 4, borderRadius: 2 },
  name: { flexShrink: 1 },
  num: { fontVariant: ['tabular-nums'] },
  when: { textAlign: 'center', marginTop: 2, marginBottom: Spacing.md },
  chart: { flexDirection: 'row' },
  tick: { position: 'absolute', left: 0, fontVariant: ['tabular-nums'] },
  plot: { flex: 1, height: HEIGHT },
  grid: { position: 'absolute', left: 0, right: 0, height: StyleSheet.hairlineWidth },
  periodLine: { position: 'absolute', top: 0, bottom: 0, width: StyleSheet.hairlineWidth },
  cursor: { position: 'absolute', top: 0, bottom: 0, width: 1, opacity: 0.5 },
  dot: { position: 'absolute', width: 10, height: 10, borderRadius: 5, borderWidth: 1.5 },
  periods: { flexDirection: 'row', marginTop: 6 },
  period: { flex: 1, textAlign: 'center' },
  axis: { textAlign: 'center', marginTop: 2, marginBottom: Spacing.sm },
  fact: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: Spacing.md, paddingVertical: 10, borderTopWidth: StyleSheet.hairlineWidth },
  factValue: { flexShrink: 1 },
});
