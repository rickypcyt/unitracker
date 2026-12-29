import { Loader2, Mail, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';

import { useAuth } from '@/features/auth/hooks/useAuth';
import { supabase } from '@/lib/supabaseClient';
import BaseModal from '@/shared/components/modals/BaseModal';

const GROUP = 'overflow-hidden rounded-3xl border border-(--text-primary)/15 divide-y divide-(--text-primary)/10';
const ROW = 'flex flex-wrap items-center justify-between gap-3 px-5 py-4';
const ROW_TITLE = 'flex items-center gap-2.5 text-[17px] font-semibold tracking-tight text-(--text-primary)';
const HELP = 'mt-1 text-[15px] tracking-tight text-(--text-secondary)';

/** Settings → Account: weekly summary email and account deletion. */
const AccountPanel = () => {
  const { t } = useTranslation();
  const { user, logout } = useAuth();
  const userId = user?.id;
  // null while loading (or if it couldn't be loaded): neither option is shown as selected
  const [weekly, setWeekly] = useState<boolean | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [confirmText, setConfirmText] = useState('');
  const [deleting, setDeleting] = useState(false);
  const confirmWord = t('settings.accountPanel.deleteWord');

  useEffect(() => {
    if (!userId) return;
    let active = true;
    void supabase
      .from('email_preferences')
      .select('weekly_summary')
      .eq('user_id', userId)
      .maybeSingle()
      .then(({ data, error }) => {
        // No row yet = never changed it = on
        if (active && !error) setWeekly(data?.weekly_summary ?? true);
      });
    return () => { active = false; };
  }, [userId]);

  if (!userId) {
    return <p className="text-[15px] tracking-tight text-(--text-secondary)">{t('settings.account.notSignedIn')}</p>;
  }

  const changeWeekly = async (enabled: boolean) => {
    const previous = weekly;
    setWeekly(enabled);
    const { error } = await supabase.rpc('set_weekly_summary', { p_enabled: enabled });
    if (error) {
      setWeekly(previous);
      toast.error(t('settings.accountPanel.saveError'));
    }
  };

  const closeConfirm = () => {
    if (deleting) return;
    setConfirmOpen(false);
    setConfirmText('');
  };

  const deleteAccount = async () => {
    setDeleting(true);
    try {
      const { data } = await supabase.auth.getSession();
      const response = await fetch('/api/delete-account', {
        method: 'POST',
        headers: { Authorization: `Bearer ${data.session?.access_token ?? ''}` },
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      // Wipes this device and goes back to the landing page
      await logout();
    } catch (err) {
      console.error('Could not delete the account:', err);
      toast.error(t('settings.accountPanel.deleteError'));
      setDeleting(false);
    }
  };

  return (
    <>
      <div className={GROUP}>
        <div className={ROW}>
          <div className="min-w-0 flex-1">
            <span className={ROW_TITLE}><Mail size={18} className="text-(--text-secondary)" />{t('settings.accountPanel.weekly')}</span>
            <p className={HELP}>{t('settings.accountPanel.weeklyHelp')}</p>
          </div>
          <div role="group" aria-label={t('settings.accountPanel.weekly')} className="seg flex!">
            <button type="button" onClick={() => void changeWeekly(true)} aria-pressed={weekly === true} className="seg-item">{t('settings.accountPanel.on')}</button>
            <button type="button" onClick={() => void changeWeekly(false)} aria-pressed={weekly === false} className="seg-item">{t('settings.accountPanel.off')}</button>
          </div>
        </div>
        <div className={ROW}>
          <div className="min-w-0 flex-1">
            <span className={ROW_TITLE}><Trash2 size={18} className="text-(--text-secondary)" />{t('settings.accountPanel.delete')}</span>
            <p className={HELP}>{t('settings.accountPanel.deleteHelp')}</p>
          </div>
          <button type="button" onClick={() => setConfirmOpen(true)} className="shrink-0 rounded-full px-3 py-1.5 text-[17px] font-semibold tracking-tight text-red-500">
            {t('common.delete')}
          </button>
        </div>
      </div>

      <BaseModal
        isOpen={confirmOpen}
        onClose={closeConfirm}
        title={t('settings.accountPanel.confirmTitle')}
        zIndex="z-10002"
        footer={
          <>
            <button type="button" onClick={closeConfirm} disabled={deleting} className="rounded-full px-4 py-2 text-[17px] font-semibold tracking-tight text-(--text-secondary) hover:text-(--text-primary) disabled:opacity-40">
              {t('common.cancel')}
            </button>
            <button
              type="button"
              onClick={() => void deleteAccount()}
              disabled={deleting || confirmText.trim().toUpperCase() !== confirmWord}
              className="flex items-center gap-2 rounded-full px-4 py-2 text-[17px] font-semibold tracking-tight text-red-500 disabled:opacity-40"
            >
              {deleting && <Loader2 size={16} className="animate-spin" />}
              {t('settings.accountPanel.delete')}
            </button>
          </>
        }
      >
        <h3 className="text-[17px] font-semibold tracking-tight text-(--text-primary)">{t('settings.accountPanel.confirmTitle')}</h3>
        <p className={HELP}>{t('settings.accountPanel.confirmBody')}</p>
        <label htmlFor="delete-account-confirm" className="mt-4 mb-2 block text-[15px] font-semibold tracking-tight text-(--text-secondary)">
          {t('settings.accountPanel.confirmLabel', { word: confirmWord })}
        </label>
        <input
          id="delete-account-confirm"
          value={confirmText}
          onChange={e => setConfirmText(e.target.value)}
          autoComplete="off"
          className="w-full rounded-2xl border-0 bg-(--text-primary)/6 px-4 py-3 text-[17px] tracking-tight text-(--text-primary) outline-none"
        />
      </BaseModal>
    </>
  );
};

export default AccountPanel;
