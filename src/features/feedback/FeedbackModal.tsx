import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';

import { supabase } from '@/lib/supabaseClient';
import BaseModal from '@/shared/components/modals/BaseModal';

const MAX_CHARS = 2000;

interface FeedbackModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** 'message': opened by the user. 'question': the single question after the third session. */
  kind?: 'message' | 'question';
}

/** Saves a message together with the page it was sent from. */
const FeedbackModal = ({ isOpen, onClose, kind = 'message' }: FeedbackModalProps) => {
  const { t } = useTranslation();
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const title = t(`feedback.${kind}.title`);

  const submit = async (text: string | null) => {
    const { error } = await supabase.rpc('submit_feedback', {
      p_kind: kind,
      p_message: text,
      p_page: window.location.pathname,
    });
    if (error) throw error;
  };

  const handleClose = () => {
    // Closing the question counts as an answer, so it's never asked again on any device
    if (kind === 'question') submit(null).catch(err => console.error('Could not save the dismissed question:', err));
    onClose();
  };

  const handleSend = async () => {
    const text = message.trim();
    if (!text || sending) return;
    setSending(true);
    try {
      await submit(text);
      toast.success(t('feedback.sent'));
      setMessage('');
      onClose();
    } catch (err) {
      console.error('Could not send feedback:', err);
      toast.error(t('feedback.error'));
    } finally {
      setSending(false);
    }
  };

  return (
    <BaseModal
      isOpen={isOpen}
      onClose={handleClose}
      title={title}
      maxWidth="max-w-lg"
      footer={
        <>
          <button type="button" onClick={handleClose} className="rounded-full px-4 py-2 text-[17px] font-semibold tracking-tight text-(--text-secondary) hover:text-(--text-primary)">
            {t(kind === 'question' ? 'feedback.question.skip' : 'common.cancel')}
          </button>
          <button
            type="button"
            onClick={() => void handleSend()}
            disabled={sending || !message.trim()}
            className="rounded-full px-4 py-2 text-[17px] font-semibold tracking-tight text-(--accent-primary) disabled:opacity-40"
          >
            {t('feedback.send')}
          </button>
        </>
      }
    >
      <label htmlFor="feedback-message" className="block text-[17px] font-semibold tracking-tight text-(--text-primary)">{title}</label>
      <p className="mt-1 mb-3 text-[15px] tracking-tight text-(--text-secondary)">{t(`feedback.${kind}.help`)}</p>
      <textarea
        id="feedback-message"
        data-autofocus="true"
        value={message}
        onChange={e => setMessage(e.target.value)}
        maxLength={MAX_CHARS}
        rows={5}
        className="w-full resize-none rounded-2xl border-0 bg-(--text-primary)/6 px-4 py-3 text-[17px] tracking-tight text-(--text-primary) outline-none placeholder:text-(--text-secondary)/60"
        placeholder={t('feedback.placeholder')}
      />
    </BaseModal>
  );
};

export default FeedbackModal;
