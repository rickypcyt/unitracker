import posthog from 'posthog-js';

import { supabase } from '@/lib/supabaseClient';

export type ShareSource = 'session_image' | 'workspace_invite';

// Metrics must never get in the way: failures (offline, signed out) are ignored
const track = (event: 'active_day' | 'share', source?: string) =>
  supabase.rpc('track_usage', { p_event: event, p_source: source ?? null }).then(({ error }) => !error, () => false);

/** The user shared something. `method` is the button they used (copy, download, whatsapp…). */
export function trackShare(source: ShareSource, method: string): void {
  void track('share', source);
  if (posthog.__loaded) posthog.capture('shared', { source, method });
}

/** Records that the user opened the app today. Sent once per day and device; the database keeps one. */
export async function trackActiveDay(userId: string): Promise<void> {
  const key = 'activeDayTracked';
  const value = `${userId}:${new Date().toISOString().slice(0, 10)}`;
  try {
    if (localStorage.getItem(key) === value) return;
    if (await track('active_day')) localStorage.setItem(key, value);
  } catch {
    // storage unavailable
  }
}
