import { type ComponentRef, createContext, type ReactNode, useContext, useEffect, useId, useRef, useState } from 'react';
import { useSegments } from 'expo-router';
import { Platform, StyleSheet, View, type ScrollViewProps } from 'react-native';

import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Readable, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

/**
 * Sticky section headers for a ScrollView. A section (a card) registers a header bar; while the card
 * passes under the top of the screen, the bar is pinned there, and it slides away as the card's end
 * arrives, so the next section's header takes over. Only one bar shows at a time.
 */
type Entry = { start: number; end: number; bar: ReactNode };
type ViewRef = ComponentRef<typeof View>;

class StickyStore {
  offset = 0; // the ScrollView's content offset
  contentInset = 0; // its own top inset
  safeTop = 0; // the status bar and notch
  rootY = 0; // where the screen's root view starts on screen
  restTop = 0; // how far the content sits down when scrolled to the top
  tabBar = 0; // the iPad's floating tab bar: an estimate, until the first drag measures restTop
  /** Space above the visible area within the screen: status bar, header, iPad tab bar. */
  get inset() {
    return Math.max(this.contentInset, this.safeTop - this.rootY + this.tabBar, this.restTop, 0);
  }
  /** Content y at the top of the visible area. */
  get y() {
    return this.offset + this.inset;
  }
  inner: ViewRef | null = null;
  entries = new Map<string, Entry>();
  version = 0; // bumped when a header's content changes, so the pinned copy redraws
  private listeners = new Set<() => void>();
  private measurers = new Set<() => void>();
  subscribe(f: () => void) {
    this.listeners.add(f);
    return () => void this.listeners.delete(f);
  }
  onMeasure(f: () => void) {
    this.measurers.add(f);
    return () => void this.measurers.delete(f);
  }
  setInner(v: ViewRef | null) {
    this.inner = v;
  }
  scrolled(offset: number, contentInset: number) {
    this.offset = offset;
    this.contentInset = contentInset;
    this.emit();
  }
  /** A drag starts from rest, so the offset there gives the space iOS keeps clear at the top. */
  dragStarted(offset: number) {
    if (offset <= 0) this.restTop = -offset;
  }
  placed(safeTop: number, rootY: number, tabBar: number) {
    this.safeTop = safeTop;
    this.rootY = rootY;
    this.tabBar = tabBar;
    this.emit();
  }
  bump() {
    this.version += 1;
    this.emit();
  }
  emit() {
    this.listeners.forEach(f => f());
  }
  remeasure() {
    this.measurers.forEach(f => f());
  }
}

/** Room the iPad's floating tab bar takes below the status bar (iOS keeps 64pt clear for it). */
const IPAD_TAB_BAR = 64;

const StickyContext = createContext<StickyStore | null>(null);

/** For a screen's ScrollView: the store, the props it needs, and the overlay to draw above it. */
export function useStickyHost() {
  const [store] = useState(() => new StickyStore());
  const safeTop = useSafeAreaInsets().top;
  // On iPad, the tab screens show the tab bar floating at the top, over the content.
  const onTab = useSegments()[0] === '(tabs)';
  const tabBar = Platform.OS === 'ios' && Platform.isPad && onTab ? IPAD_TAB_BAR : 0;
  const root = useRef<ViewRef>(null);
  /** For the screen's root view: finds where it sits under the status bar or header. */
  const rootProps = {
    ref: root,
    collapsable: false,
    onLayout: () => root.current?.measureInWindow((_x: number, y: number) => store.placed(safeTop, y, tabBar)),
  };
  const scrollProps: Partial<ScrollViewProps> & { innerViewRef: (v: ViewRef | null) => void } = {
    innerViewRef: (v: ViewRef | null) => {
      store.setInner(v);
    },
    scrollEventThrottle: 16,
    onScroll: e => {
      const { contentOffset, contentInset } = e.nativeEvent;
      store.scrolled(contentOffset.y, contentInset.top);
    },
    onScrollBeginDrag: e => store.dragStarted(e.nativeEvent.contentOffset.y),
    onContentSizeChange: () => store.remeasure(),
  };
  return { store, scrollProps, rootProps };
}

export const StickyProvider = StickyContext.Provider;

/** Wraps one card. `bar` is the header row to pin while the card scrolls past the top. */
export function StickySection({ bar, children }: { bar: ReactNode; children: ReactNode }) {
  const store = useContext(StickyContext);
  const id = useId();
  const ref = useRef<ViewRef>(null);
  const barRef = useRef(bar);

  useEffect(() => {
    if (!store) return;
    const measure = () => {
      if (!ref.current || !store.inner) return;
      ref.current.measureLayout(store.inner, (_x: number, y: number, _w: number, h: number) => {
        store.entries.set(id, { start: y, end: y + h, bar: barRef.current });
        store.emit();
      });
    };
    measure();
    const off = store.onMeasure(measure);
    return () => {
      off();
      store.entries.delete(id);
      store.emit();
    };
  }, [store, id]);

  // Keep the pinned copy current when the header changes (names, counts).
  useEffect(() => {
    barRef.current = bar;
    const e = store?.entries.get(id);
    if (store && e && e.bar !== bar) {
      e.bar = bar;
      store.bump();
    }
  });

  if (!store) return <>{children}</>;
  return (
    <View ref={ref} collapsable={false} onLayout={() => store.remeasure()}>
      {children}
    </View>
  );
}

/** The pinned bar, drawn over the ScrollView. Same width and inner padding as a card, so columns line up. */
export function StickyOverlay({ store }: { store: StickyStore }) {
  const t = useTheme();
  const [height, setHeight] = useState(0);
  const [state, setState] = useState<{ id: string; shift: number; top: number; version: number } | null>(null);

  useEffect(() => {
    const update = () => {
      let next: typeof state = null;
      for (const [id, e] of store.entries) {
        if (store.y >= e.start && store.y < e.end) {
          next = { id, top: store.inset, shift: Math.round(Math.min(0, e.end - store.y - height)), version: store.version };
          break;
        }
      }
      setState(prev =>
        prev?.id === next?.id && prev?.shift === next?.shift && prev?.top === next?.top && prev?.version === next?.version ? prev : next,
      );
    };
    update();
    return store.subscribe(update);
  }, [store, height]);

  const entry = state ? store.entries.get(state.id) : undefined;
  if (!state || !entry) return null;
  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.wrap, { top: state.top }]}>
      <View style={[Readable, styles.lane]}>
        <View
          onLayout={e => setHeight(e.nativeEvent.layout.height)}
          style={[styles.bar, { backgroundColor: t.card, borderBottomColor: t.border, transform: [{ translateY: state.shift }] }]}>
          {entry.bar}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 0, right: 0, alignItems: 'center', overflow: 'hidden' },
  lane: { paddingHorizontal: Spacing.lg },
  bar: {
    paddingHorizontal: Spacing.lg,
    paddingBottom: 6,
    borderBottomWidth: StyleSheet.hairlineWidth,
    shadowColor: '#000',
    shadowOpacity: 0.08,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
  },
});
