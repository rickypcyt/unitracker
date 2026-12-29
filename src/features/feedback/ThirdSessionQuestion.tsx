import { useEffect, useState } from 'react';

import FeedbackModal from '@/features/feedback/FeedbackModal';
import { supabase } from '@/lib/supabaseClient';

/** Asks one question, once per account, when a session is finished and there are three or more. */
const ThirdSessionQuestion = () => {
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const handleSessionCompleted = () => {
      clearTimeout(timer);
      // Let the "finish session" window close first
      timer = setTimeout(async () => {
        // The event also reaches the user's other tabs: only ask in the one they're looking at
        if (document.visibilityState !== 'visible') return;
        const { data } = await supabase.rpc('should_ask_feedback');
        if (data === true) setIsOpen(true);
      }, 1500);
    };
    window.addEventListener('sessionCompleted', handleSessionCompleted);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('sessionCompleted', handleSessionCompleted);
    };
  }, []);

  return <FeedbackModal kind="question" isOpen={isOpen} onClose={() => setIsOpen(false)} />;
};

export default ThirdSessionQuestion;
