import { useEffect, useState } from 'react';

import { supabase } from '@/lib/supabaseClient';

interface SourceCount { source: string; count: number }

interface Growth {
  ai_requests: number;
  ai_users: number;
  ai_limit_hits: number;
  ai_limit_users: number;
  signups: number;
  d7_cohort: number;
  d7_returned: number;
  shares: SourceCount[];
  referrals: SourceCount[];
}

interface FeedbackRow {
  id: string;
  kind: 'message' | 'question';
  message: string;
  page: string | null;
  created_at: string;
  username: string | null;
  email: string | null;
}

const CARD = 'rounded-3xl border border-(--text-primary)/15 px-5 py-4';
const LABEL = 'text-[15px] font-semibold tracking-tight text-(--text-secondary)';

const total = (rows: SourceCount[]) => rows.reduce((sum, r) => sum + r.count, 0);

const Metric = ({ label, value, detail }: { label: string; value: string | number; detail: string }) => (
  <div className={CARD}>
    <p className={LABEL}>{label}</p>
    <p className="text-3xl font-semibold tracking-tight text-(--text-primary)">{value}</p>
    <p className="text-[13px] tracking-tight text-(--text-secondary)">{detail}</p>
  </div>
);

const Sources = ({ title, rows }: { title: string; rows: SourceCount[] }) => (
  <div className={CARD}>
    <p className={LABEL}>{title}</p>
    {rows.length === 0 && <p className="mt-2 text-[15px] text-(--text-secondary)">None yet</p>}
    {rows.map(r => (
      <div key={r.source} className="mt-2 flex justify-between gap-3 text-[15px] tracking-tight text-(--text-primary)">
        <span className="truncate">{r.source}</span>
        <span className="font-semibold tabular-nums">{r.count}</span>
      </div>
    ))}
  </div>
);

/** Admin: what people use, whether they come back, and what they say. */
const GrowthPanel = () => {
  const [growth, setGrowth] = useState<Growth | null>(null);
  const [feedback, setFeedback] = useState<FeedbackRow[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void Promise.all([supabase.rpc('admin_growth'), supabase.rpc('admin_list_feedback')]).then(([g, f]) => {
      if (!active) return;
      const failed = g.error ?? f.error;
      if (failed) {
        setError(failed.message);
        return;
      }
      setGrowth(g.data as Growth);
      setFeedback((f.data ?? []) as FeedbackRow[]);
    });
    return () => { active = false; };
  }, []);

  if (error) return <p className="text-red-500">{error}</p>;
  if (!growth) return <p className={LABEL}>Loading…</p>;

  const referred = total(growth.referrals);
  return (
    <div className="space-y-6">
      <section>
        <h2 className={`mb-2 px-1 ${LABEL}`}>Last 30 days</h2>
        <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
          <Metric label="AI requests" value={growth.ai_requests} detail={`${growth.ai_users} users`} />
          <Metric label="AI limit reached" value={growth.ai_limit_hits} detail={`${growth.ai_limit_users} users, daily or monthly`} />
          <Metric label="Shares" value={total(growth.shares)} detail="Session images and invites" />
          <Metric
            label="Back after 7 days"
            value={growth.d7_cohort > 0 ? `${Math.round((growth.d7_returned / growth.d7_cohort) * 100)}%` : '—'}
            detail={growth.d7_cohort > 0
              ? `${growth.d7_returned} of ${growth.d7_cohort} new users, days 7–13 (all time)`
              : 'Needs 14 days of data'}
          />
        </div>
        <div className="mt-2.5 grid gap-2.5 sm:grid-cols-2">
          <Sources title="Shares by type" rows={growth.shares} />
          <Sources title={`Sign-ups from a link (${referred} of ${growth.signups})`} rows={growth.referrals} />
        </div>
      </section>

      <section>
        <h2 className={`mb-2 px-1 ${LABEL}`}>Feedback</h2>
        <div className="space-y-2.5">
          {feedback.length === 0 && <p className="px-1 text-[15px] text-(--text-secondary)">No messages yet</p>}
          {feedback.map(f => (
            <article key={f.id} className={CARD}>
              <p className="whitespace-pre-wrap break-words text-[17px] tracking-tight text-(--text-primary)">{f.message}</p>
              <p className="mt-2 text-[13px] tracking-tight text-(--text-secondary)">
                {[
                  f.username || f.email || 'Unknown',
                  f.page,
                  f.kind === 'question' ? 'third-session question' : null,
                  new Date(f.created_at).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' }),
                ].filter(Boolean).join(' · ')}
              </p>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
};

export default GrowthPanel;
