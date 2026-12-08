import AsyncStorage from '@react-native-async-storage/async-storage';
import { FunctionsHttpError } from '@supabase/supabase-js';

import { supabase } from './supabase';

// Rules Q&A: the app sends the conversation to the Edge Function rules-ask, which adds the JBL rules and asks Claude.
// The phone is identified only by a random id (for the daily question limit); nothing else is sent.

export type RulesTurn = { role: 'user' | 'assistant'; content: string };

const ID_KEY = 'rules-install-id';
let cachedId: string | null = null;

async function installId(): Promise<string> {
  if (cachedId) return cachedId;
  let id = await AsyncStorage.getItem(ID_KEY).catch(() => null);
  if (!id) {
    const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
    id = Array.from({ length: 24 }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
    await AsyncStorage.setItem(ID_KEY, id).catch(() => {});
  }
  cachedId = id;
  return id;
}

/** Ask a question; returns the answer, or throws an Error whose message can be shown to the person. */
export async function askRules(turns: RulesTurn[]): Promise<string> {
  const { data, error } = await supabase.functions.invoke('rules-ask', {
    body: { device: await installId(), messages: turns.slice(-6) },
  });
  if (error) {
    let message = 'Couldn’t reach the rules helper. Check your connection and try again.';
    if (error instanceof FunctionsHttpError) {
      const body = await error.context.json().catch(() => null);
      if (body?.message) message = body.message;
    }
    throw new Error(message);
  }
  if (!data?.answer) throw new Error('Something went wrong. Try again.');
  return String(data.answer);
}
