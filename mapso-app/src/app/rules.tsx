import { ComponentRef, useRef, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Linking, Platform, Pressable, ScrollView, StyleSheet, TextInput, useWindowDimensions, View } from 'react-native';

import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Card, T } from '@/components/ui';
import { Radius, Readable, READABLE_WIDTH, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { askRules, RulesTurn } from '@/lib/rules';

const SUGGESTIONS = [
  'Can 5th grade teams full-court press?',
  'What is the referee fee?',
  'How are playoff ties broken?',
  'What happens if we cancel a game?',
];

const RULES_URL = 'https://www.jbl-hoops.com/rules';

export default function RulesScreen() {
  const t = useTheme();
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [turns, setTurns] = useState<RulesTurn[]>([]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);

  async function send(question: string) {
    const q = question.trim();
    if (!q || busy) return;
    const next: RulesTurn[] = [...turns, { role: 'user', content: q }];
    setTurns(next);
    setText('');
    setError(null);
    setBusy(true);
    try {
      const answer = await askRules(next);
      setTurns([...next, { role: 'assistant', content: answer }]);
    } catch (e) {
      setTurns(turns); // drop the unanswered question so the conversation stays in order
      setText(q);
      setError(e instanceof Error ? e.message : 'Something went wrong. Try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: t.background }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={100}>
      <ScrollView
        ref={scroll}
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[styles.list, Readable]}
        onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: true })}>
        <T variant="title" accessibilityRole="header">Rules</T>
        <T variant="secondary">Ask about JBL rules, policies and gyms.</T>

        {turns.length === 0 ? (
          <View style={{ gap: Spacing.sm, marginTop: Spacing.md }}>
            {SUGGESTIONS.map(s => (
              <Card key={s} onPress={() => send(s)} style={{ paddingVertical: Spacing.md }}>
                <T variant="body">{s}</T>
              </Card>
            ))}
          </View>
        ) : null}

        {turns.map((m, i) =>
          m.role === 'user' ? (
            <View key={i} style={[styles.question, { backgroundColor: t.accent }]}>
              <T variant="body" style={{ color: t.onAccent }}>{m.content}</T>
            </View>
          ) : (
            <Card key={i}>
              <T variant="body" selectable style={{ lineHeight: 22 }}>{m.content}</T>
            </Card>
          ),
        )}

        {busy ? (
          <View style={styles.thinking}>
            <ActivityIndicator />
            <T variant="secondary">Checking the rules…</T>
          </View>
        ) : null}
        {error ? <T variant="secondary" style={{ color: t.accent, marginTop: Spacing.sm }}>{error}</T> : null}

        <T variant="caption" style={{ marginTop: Spacing.lg }}>
          Your question is sent to Anthropic’s Claude AI, which answers from the JBL rules saved Dec 4, 2026. Answers can be wrong. The official rules on{' '}
          <T variant="caption" style={{ color: t.accent }} onPress={() => Linking.openURL(RULES_URL).catch(() => {})}>jbl-hoops.com</T>{' '}
          always win. Don’t include names or personal details in questions.
        </T>
      </ScrollView>

      <View style={[styles.inputRow, { backgroundColor: t.card, borderTopColor: t.border, paddingBottom: Math.max(insets.bottom, Spacing.sm), paddingHorizontal: width > READABLE_WIDTH ? (width - READABLE_WIDTH) / 2 + Spacing.lg : Spacing.sm }]}>
        <TextInput
          value={text}
          onChangeText={setText}
          placeholder="Ask a rules question"
          placeholderTextColor={t.textSecondary}
          style={[styles.input, { color: t.text, backgroundColor: t.background }]}
          maxLength={600}
          multiline
          returnKeyType="send"
          submitBehavior="blurAndSubmit"
          onSubmitEditing={() => send(text)}
          editable={!busy}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Send"
          disabled={busy || !text.trim()}
          onPress={() => send(text)}
          style={({ pressed }) => [styles.send, { backgroundColor: t.accent, opacity: busy || !text.trim() ? 0.4 : pressed ? 0.7 : 1 }]}>
          <T variant="label" style={{ color: t.onAccent }}>Ask</T>
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  list: { padding: Spacing.lg, gap: Spacing.md, paddingBottom: Spacing.xl },
  question: { alignSelf: 'flex-end', maxWidth: '85%', borderRadius: Radius, paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm },
  thinking: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  inputRow: { flexDirection: 'row', alignItems: 'flex-end', gap: Spacing.sm, padding: Spacing.sm, borderTopWidth: StyleSheet.hairlineWidth },
  input: { flex: 1, minHeight: 40, maxHeight: 120, borderRadius: 20, paddingHorizontal: Spacing.md, paddingTop: 10, paddingBottom: 10, fontSize: 16 },
  send: { height: 40, borderRadius: 20, paddingHorizontal: Spacing.lg, alignItems: 'center', justifyContent: 'center' },
});
