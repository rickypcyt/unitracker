import { ClipboardCopy, Download, Link2, Loader2, Share2 } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { toPng } from 'html-to-image';
import { toast } from 'sonner';

import SessionShareCard, {
  DEFAULT_SHARE_ACCENT,
  SESSION_CARD_HEIGHT,
  SESSION_CARD_WIDTH,
  formatShareDuration,
} from '@/features/session/components/SessionShareCard';
import WhatsAppIcon from '@/shared/components/ui/WhatsAppIcon';
import BaseModal from '@/shared/components/modals/BaseModal';
import { useAuth } from '@/features/auth/hooks/useAuth';
import { withReferral } from '@/features/auth/referral';
import { trackShare } from '@/lib/usage';
import { useLaps, useTasksOnly } from '@/store/appStore';
import { getStreakStats } from '@/shared/utils/streak';
import { lapActivityDates } from '@/shared/utils/lapDays';

interface ShareSessionModalProps {
  isOpen: boolean;
  onClose: () => void;
  sessionTitle: string;
  /** Session length in seconds */
  durationSeconds: number;
  pomodoros: number;
  tasksDone: number;
}

/** Share a finished session as an image (session stats + current study streak). */
const ShareSessionModal = ({ isOpen, onClose, sessionTitle, durationSeconds, pomodoros, tasksDone }: ShareSessionModalProps) => {
  const { user } = useAuth();
  const { laps } = useLaps();
  const tasks = useTasksOnly();
  const cardRef = useRef<HTMLDivElement>(null);
  const [png, setPng] = useState<{ url: string; file: File } | null>(null);
  const [generating, setGenerating] = useState(false);
  // The card is rasterized off-screen, so pass the theme's accent colour in explicitly
  const accent = useMemo(
    () => getComputedStyle(document.documentElement).getPropertyValue('--accent-primary').trim() || DEFAULT_SHARE_ACCENT,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [isOpen]
  );

  const stats = useMemo(() => {
    const activity = [
      ...lapActivityDates(laps),
      ...tasks.filter(t => t.completed).map(t => t.completed_at),
    ];
    // The session being finished counts as activity today even if the store hasn't caught up yet
    activity.push(new Date().toISOString());
    const { current, best } = getStreakStats(activity);
    return { streak: current, best: Math.max(best, current) };
  }, [laps, tasks]);

  const canShareFiles = useMemo(() => {
    try {
      return (
        typeof navigator.canShare === 'function' &&
        navigator.canShare({ files: [new File([''], 'a.png', { type: 'image/png' })] })
      );
    } catch {
      return false;
    }
  }, []);

  useEffect(() => {
    if (!isOpen) {
      setPng(null);
      return;
    }
    let cancelled = false;
    const generate = async () => {
      setGenerating(true);
      try {
        await document.fonts.ready;
        // give the logo <img> a tick to be available for rasterization
        await new Promise(r => setTimeout(r, 100));
        const node = cardRef.current;
        if (!node || cancelled) return;
        const url = await toPng(node, {
          pixelRatio: 2,
          width: SESSION_CARD_WIDTH,
          height: SESSION_CARD_HEIGHT,
          cacheBust: false,
        });
        if (cancelled) return;
        const blob = await (await fetch(url)).blob();
        setPng({ url, file: new File([blob], 'unitracker-session.png', { type: 'image/png' }) });
      } catch (err) {
        console.error('Failed to generate session image', err);
        toast.error('Could not generate the image. Try again.');
      } finally {
        if (!cancelled) setGenerating(false);
      }
    };
    void generate();
    return () => {
      cancelled = true;
    };
  }, [isOpen, stats.streak, stats.best, sessionTitle, durationSeconds, pomodoros, tasksDone, accent]);

  const copyImage = async () => {
    if (!png) return;
    try {
      await navigator.clipboard.write([
        new ClipboardItem({ 'image/png': png.file }),
      ]);
      trackShare('session_image', 'copy_image');
      toast.success('Image copied — paste it in Discord, WhatsApp, anywhere (Ctrl+V)');
    } catch {
      downloadImage();
      toast.info('Clipboard blocked — image downloaded instead. Drag it into your chat.');
    }
  };

  const shareImage = async () => {
    if (!png) return;
    try {
      await navigator.share({
        files: [png.file],
        title: 'My UniTracker study session',
        text: shareText,
      });
      trackShare('session_image', 'native');
    } catch {
      // user dismissed the share sheet
    }
  };

  const downloadImage = () => {
    if (!png) return;
    const a = document.createElement('a');
    a.href = png.url;
    a.download = 'unitracker-session.png';
    a.click();
    trackShare('session_image', 'download');
  };

  const shareUrl = withReferral('https://www.unitracker.me/', 'session_image', user?.id);

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      trackShare('session_image', 'copy_link');
      toast.success('Link copied');
    } catch {
      toast.error('Could not copy the link.');
    }
  };

  const shareText =
    `Just finished a ${formatShareDuration(durationSeconds)} study session on UniTracker` +
    (stats.streak > 1 ? ` (${stats.streak}-day streak 🔥)` : '') +
    ` — track yours at ${shareUrl}`;

  const buttonClass =
    'flex items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold transition-colors';

  return (
    <BaseModal isOpen={isOpen} onClose={onClose} title="Share your session" maxWidth="max-w-lg" closeFooter>
      {/* offscreen render target — rasterized at native size */}
      <div style={{ position: 'fixed', left: -20000, top: 0, pointerEvents: 'none' }}>
        <div ref={cardRef}>
          <SessionShareCard
            sessionTitle={sessionTitle}
            durationSeconds={durationSeconds}
            pomodoros={pomodoros}
            tasksDone={tasksDone}
            streakDays={stats.streak}
            bestStreak={stats.best}
            accent={accent}
          />
        </div>
      </div>

      <div className="rounded-lg border border-[var(--border-primary)] overflow-hidden bg-black flex items-center justify-center min-h-[140px]">
        {png ? (
          <img src={png.url} alt="Your study session card" className="w-full h-auto block" />
        ) : (
          <div className="flex items-center gap-2 text-[var(--text-secondary)] py-16">
            <Loader2 size={18} className="animate-spin" />
            <span className="text-sm">{generating ? 'Generating image…' : 'Preparing…'}</span>
          </div>
        )}
      </div>

      <div className={`grid grid-cols-1 gap-2 mt-4 ${canShareFiles ? 'sm:grid-cols-2' : 'sm:grid-cols-3'}`}>
        <button
          type="button"
          onClick={copyImage}
          disabled={!png}
          className={`${buttonClass} disabled:opacity-50 border-ui border-[var(--accent-primary)] text-[var(--accent-primary)] hover:bg-[var(--accent-primary)]/10`}
        >
          <ClipboardCopy size={16} />
          Copy image
        </button>
        {canShareFiles && (
          <button
            type="button"
            onClick={shareImage}
            disabled={!png}
            className={`${buttonClass} border border-[var(--border-primary)] text-[var(--text-primary)] hover:bg-[var(--bg-secondary)] disabled:opacity-50`}
          >
            <Share2 size={16} />
            Share…
          </button>
        )}
        <button
          type="button"
          onClick={downloadImage}
          disabled={!png}
          className={`${buttonClass} border border-[var(--border-primary)] text-[var(--text-primary)] hover:bg-[var(--bg-secondary)] disabled:opacity-50`}
        >
          <Download size={16} />
          Download
        </button>
        <button
          type="button"
          onClick={copyLink}
          className={`${buttonClass} border border-[var(--border-primary)] text-[var(--text-primary)] hover:bg-[var(--bg-secondary)]`}
        >
          <Link2 size={16} />
          Copy link
        </button>
      </div>

      <a
        href={`https://wa.me/?text=${encodeURIComponent(shareText)}`}
        target="_blank"
        rel="noopener"
        onClick={() => trackShare('session_image', 'whatsapp')}
        className={`${buttonClass} mt-2 w-full bg-[#25D366] text-white hover:opacity-90`}
      >
        <WhatsAppIcon size={16} />
        Share on WhatsApp
      </a>

      <p className="text-xs text-[var(--text-secondary)] mt-3 text-center">
        Tip: copy the image above too — paste it into the WhatsApp chat to show your session card.
      </p>
    </BaseModal>
  );
};

export default ShareSessionModal;
