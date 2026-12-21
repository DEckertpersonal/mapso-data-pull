import { Image } from 'expo-image';
import { SymbolView } from 'expo-symbols';
import { ReactNode } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleProp,
  StyleSheet,
  Text,
  TextProps,
  View,
  ViewStyle,
} from 'react-native';

import { StickyOverlay, StickyProvider, useStickyHost } from '@/components/sticky';
import { BadgePalette, Radius, Readable, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { isMapSo } from '@/lib/divisions';
import { updatedAgo } from '@/lib/time';

export function T({
  style,
  variant = 'body',
  ...rest
}: TextProps & { variant?: 'title' | 'heading' | 'body' | 'label' | 'caption' | 'secondary' }) {
  const t = useTheme();
  const v = {
    title: { fontSize: 32, fontWeight: '800' as const, color: t.text },
    heading: { fontSize: 20, fontWeight: '700' as const, color: t.text },
    body: { fontSize: 16, color: t.text },
    label: { fontSize: 15, fontWeight: '600' as const, color: t.text },
    secondary: { fontSize: 15, color: t.textSecondary },
    caption: { fontSize: 13, color: t.textSecondary },
  }[variant];
  return <Text style={[v, style]} {...rest} />;
}

const LOGO = require('@/../assets/images/mapso-logo.png');

/** The MAPSO Basketball wordmark (approved for use by the club). */
export function Logo({ height = 40, style }: { height?: number; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={style} accessible accessibilityRole="image" accessibilityLabel="MAPSO Basketball">
      <Image source={LOGO} style={{ height, aspectRatio: 1136 / 696 }} contentFit="contain" />
    </View>
  );
}

/** Scrolling screen with a large title, pull-to-refresh and the "Updated" line. */
export function Screen({
  hero,
  title,
  subtitle,
  onTitlePress,
  onSubtitlePress,
  titleAccessory,
  right,
  children,
  updatedAt,
  offline,
  refreshing,
  onRefresh,
}: {
  hero?: ReactNode;
  title: string;
  subtitle?: string;
  /** Makes the title a menu button (shows a chevron). */
  onTitlePress?: () => void;
  /** Makes the subtitle a menu button (accent color and a chevron). */
  onSubtitlePress?: () => void;
  /** Shown right after the title, e.g. a help button. */
  titleAccessory?: ReactNode;
  right?: ReactNode;
  children: ReactNode;
  updatedAt?: Date | null;
  offline?: boolean;
  refreshing?: boolean;
  onRefresh?: () => void;
}) {
  const t = useTheme();
  const sticky = useStickyHost();
  return (
    <StickyProvider value={sticky.store}>
    <View {...sticky.rootProps} style={{ flex: 1, backgroundColor: t.background }}>
    <ScrollView
      {...sticky.scrollProps}
      style={{ flex: 1, backgroundColor: t.background }}
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={[styles.screen, Readable]}
      refreshControl={onRefresh ? <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} /> : undefined}>
      {hero}
      <View style={styles.header}>
        <View style={{ flex: 1 }}>
          {onTitlePress ? (
            <Pressable accessibilityRole="button" accessibilityHint="Switch team" onPress={onTitlePress} style={({ pressed }) => [styles.menuRow, pressed && { opacity: 0.6 }]}>
              <T variant="title" accessibilityRole="header" numberOfLines={1} style={{ flexShrink: 1 }}>
                {title}
              </T>
              <Chevron size={20} color={t.text} />
            </Pressable>
          ) : (
            <View style={styles.menuRow}>
              <T variant="title" accessibilityRole="header">
                {title}
              </T>
              {titleAccessory}
            </View>
          )}
          {subtitle && onSubtitlePress ? (
            <Pressable accessibilityRole="button" accessibilityHint="Switch team" onPress={onSubtitlePress} hitSlop={8} style={({ pressed }) => [styles.menuRow, pressed && { opacity: 0.6 }]}>
              <T variant="secondary" style={{ color: t.accent, fontWeight: '600' }}>{subtitle}</T>
              <Chevron size={12} color={t.accent} />
            </Pressable>
          ) : subtitle ? (
            <T variant="secondary">{subtitle}</T>
          ) : null}
        </View>
        {right}
      </View>
      {offline ? (
        <View style={[styles.banner, { backgroundColor: t.pendingSoft }]}>
          <T variant="caption" style={{ color: t.pending }}>
            No connection. Showing data from {updatedAgo(updatedAt ?? null).replace('Updated ', '')}.
          </T>
        </View>
      ) : null}
      {children}
      {updatedAt && !offline ? (
        <T variant="caption" style={{ textAlign: 'center', marginTop: Spacing.sm }}>
          {updatedAgo(updatedAt)}
        </T>
      ) : null}
    </ScrollView>
    {/* Pinned section headers (StickySection) */}
    <StickyOverlay store={sticky.store} />
    </View>
    </StickyProvider>
  );
}

function Chevron({ size, color }: { size: number; color: string }) {
  return <SymbolView name="chevron.down" size={size} tintColor={color} weight="semibold" fallback={<Text style={{ color, fontSize: size }}>⌄</Text>} />;
}

export function Card({ children, style, onPress }: { children: ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void }) {
  const t = useTheme();
  const base = [styles.card, { backgroundColor: t.card }, style];
  if (!onPress) return <View style={base}>{children}</View>;
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [base, pressed && { opacity: 0.7 }]}>
      {children}
    </Pressable>
  );
}

export function SectionTitle({ children, help, right }: { children: ReactNode; help?: ReactNode; right?: ReactNode }) {
  return (
    <View style={styles.sectionTitle}>
      <View style={styles.titleWithHelp}>
        <T variant="heading">{children}</T>
        {help}
      </View>
      {right}
    </View>
  );
}

function initials(name: string): string {
  if (isMapSo(name)) return 'MS';
  const words = name.replace(/[^A-Za-z0-9 /]/g, '').split(/[\s/]+/).filter(Boolean);
  return ((words[0]?.[0] ?? '') + (words[1]?.[0] ?? words[0]?.[1] ?? '')).toUpperCase();
}

function hash(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}

/** Initials in a colored circle; Map-SO is always brand red. */
export function TeamBadge({ name, town, size = 32 }: { name: string; town?: string; size?: number }) {
  const t = useTheme();
  const bg = isMapSo(name) ? t.accent : BadgePalette[hash(name) % BadgePalette.length];
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ color: '#fff', fontWeight: '700', fontSize: size * 0.38 }}>{isMapSo(name) ? 'MS' : initials(town || name)}</Text>
    </View>
  );
}

export function Pill({ label, tone = 'neutral' }: { label: string; tone?: 'neutral' | 'accent' | 'pending' | 'win' }) {
  const t = useTheme();
  const colors = {
    neutral: { bg: t.border, fg: t.textSecondary },
    accent: { bg: t.accentSoft, fg: t.accent },
    pending: { bg: t.pendingSoft, fg: t.pending },
    win: { bg: t.border, fg: t.win },
  }[tone];
  return (
    <View style={[styles.pill, { backgroundColor: colors.bg }]}>
      <Text style={{ color: colors.fg, fontSize: 11, fontWeight: '700', letterSpacing: 0.4 }}>{label}</Text>
    </View>
  );
}

export function Loading() {
  return <ActivityIndicator style={{ marginTop: 48 }} />;
}

export function Empty({ title, body, action }: { title: string; body?: string; action?: ReactNode }) {
  return (
    <Card style={{ alignItems: 'center', paddingVertical: Spacing.xl }}>
      <T variant="label" style={{ textAlign: 'center' }}>
        {title}
      </T>
      {body ? (
        <T variant="secondary" style={{ textAlign: 'center', marginTop: Spacing.xs }}>
          {body}
        </T>
      ) : null}
      {action ? <View style={{ marginTop: Spacing.md }}>{action}</View> : null}
    </Card>
  );
}

export function Button({ label, onPress, kind = 'primary' }: { label: string; onPress: () => void; kind?: 'primary' | 'plain' }) {
  const t = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        kind === 'primary' ? { backgroundColor: t.accent } : { backgroundColor: 'transparent' },
        pressed && { opacity: 0.7 },
      ]}>
      <Text style={{ color: kind === 'primary' ? t.onAccent : t.accent, fontSize: 16, fontWeight: '600' }}>{label}</Text>
    </Pressable>
  );
}

/** Two or more options side by side, like iOS segmented controls. */
export function Segmented<V extends string>({ value, options, onChange }: { value: V; options: { value: V; label: string }[]; onChange: (v: V) => void }) {
  const t = useTheme();
  return (
    <View style={[styles.segmented, { backgroundColor: t.border }]}>
      {options.map(o => {
        const on = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            onPress={() => onChange(o.value)}
            style={[styles.segment, on && { backgroundColor: t.card }]}>
            <Text style={{ color: t.text, fontWeight: on ? '700' : '500', fontSize: 14 }}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { padding: Spacing.lg, paddingBottom: 48, gap: Spacing.md },
  header: { flexDirection: 'row', alignItems: 'flex-end', marginBottom: Spacing.xs },
  menuRow: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start' },
  banner: { borderRadius: 10, padding: Spacing.sm },
  card: { borderRadius: Radius, padding: Spacing.lg, borderCurve: 'continuous' },
  titleWithHelp: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, flexShrink: 1 },
  sectionTitle: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: Spacing.md },
  pill: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6, alignSelf: 'flex-start' },
  button: { paddingVertical: 12, paddingHorizontal: 20, borderRadius: 12, alignItems: 'center' },
  segmented: { flexDirection: 'row', borderRadius: 10, padding: 2 },
  segment: { flex: 1, alignItems: 'center', paddingVertical: 7, borderRadius: 8 },
});
