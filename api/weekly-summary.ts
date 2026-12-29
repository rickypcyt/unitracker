import { render } from '@react-email/render';
import React from 'react';

import WeeklyStatsEmail from '../src/emails/WeeklyStatsEmail.js';
import { defaultEmailConfig } from '../src/emails/EmailLayout.js';
import { header, supabaseAsService } from './_supabase.js';

// Never called: gets the .tsx templates bundled (see the same trick in send-email.ts)
const includeTemplatesInBundle = () => [
  import('../src/emails/EmailLayout'),
  import('../src/emails/WeeklyStatsEmail'),
];
void includeTemplatesInBundle;

interface VercelRequest {
  method?: string;
  headers?: Record<string, string | string[] | undefined>;
}

interface VercelResponse {
  status(code: number): VercelResponse;
  json(data: any): void;
}

export const config = { maxDuration: 60 };

const SITE = 'https://www.unitracker.me';
const BATCH_SIZE = 100; // the most Resend takes in one call
const MAX_BATCHES = 10;

interface WeeklyRow {
  user_id: string;
  email: string;
  username: string | null;
  unsubscribe_token: string;
  study_seconds: number;
  pomodoros: number;
  tasks: number;
  habits: number;
  streak: number;
}

function formatStudyTime(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

async function toEmail(row: WeeklyRow, from: string) {
  const unsubscribeUrl = `${SITE}/api/unsubscribe?token=${row.unsubscribe_token}`;
  const html = await render(React.createElement(WeeklyStatsEmail, {
    userName: row.username || 'there',
    stats: {
      studyTime: formatStudyTime(row.study_seconds),
      pomodorosCompleted: row.pomodoros,
      tasksCompleted: row.tasks,
      habitsCompleted: row.habits,
      longestStreak: row.streak,
    },
    config: { ...defaultEmailConfig, unsubscribeUrl },
    statsUrl: `${SITE}/analytics?utm_source=weekly_email`,
  }));
  return {
    from,
    to: [row.email],
    subject: row.username ? `Your weekly summary, ${row.username} 📊` : 'Your weekly summary 📊',
    html,
    headers: {
      'List-Unsubscribe': `<${unsubscribeUrl}>`,
      'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
    },
  };
}

async function sendBatch(rows: WeeklyRow[], apiKey: string, from: string) {
  const emails = await Promise.all(rows.map(row => toEmail(row, from)));
  const r = await fetch('https://api.resend.com/emails/batch', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
      // One bad address must not stop the other 99
      'x-batch-validation': 'permissive',
    },
    body: JSON.stringify(emails),
  });
  if (!r.ok) throw new Error(`Resend API error: ${r.status} ${await r.text()}`);
}

async function rpc(name: string, args: object) {
  const r = await supabaseAsService(`/rest/v1/rpc/${name}`, { method: 'POST', body: JSON.stringify(args) });
  if (!r.ok) throw new Error(`${name} failed: ${r.status} ${await r.text()}`);
  return r;
}

/**
 * Weekly summary, called by the cron in vercel.json on Sunday, Monday and Tuesday. Everyone gets it
 * once: the extra days only reach whoever was left out (e.g. by Resend's daily limit).
 */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  const secret = process.env.CRON_SECRET;
  if (!secret || header(req, 'authorization') !== `Bearer ${secret}`) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  const apiKey = process.env.RESEND_API_KEY;
  const fromEmail = process.env.RESEND_FROM_EMAIL;
  if (!apiKey || !fromEmail) {
    console.error('RESEND_API_KEY or RESEND_FROM_EMAIL not configured');
    return res.status(500).json({ error: 'Email service not configured' });
  }

  let sent = 0;
  try {
    for (let i = 0; i < MAX_BATCHES; i++) {
      const rows = (await (await rpc('claim_weekly_summaries', { p_limit: BATCH_SIZE })).json()) as WeeklyRow[];
      if (rows.length === 0) break;
      try {
        await sendBatch(rows, apiKey, `UniTracker <${fromEmail}>`);
      } catch (err) {
        // Not sent: put them back so the next run tries again
        await rpc('release_weekly_summaries', { p_user_ids: rows.map(r => r.user_id) });
        throw err;
      }
      sent += rows.length;
      if (rows.length < BATCH_SIZE) break;
      await new Promise(resolve => setTimeout(resolve, 600)); // Resend allows 2 calls per second
    }
    return res.status(200).json({ sent });
  } catch (err) {
    console.error(`Weekly summary stopped after ${sent} emails:`, err);
    return res.status(502).json({ error: 'Weekly summary failed', sent });
  }
}
