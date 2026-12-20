import { Camera, Check, Loader2, Pencil, X } from 'lucide-react';
import { ChangeEvent, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import UsernameInput from '@/features/profile/components/UsernameInput';
import { isSupportedType, processAvatarFile } from '@/features/profile/avatarImage';
import { supabase } from '@/lib/supabaseClient';

/** Fired after the avatar or username is saved, so e.g. the navbar avatar updates. */
export const PROFILE_UPDATED_EVENT = 'unitracker:profile-updated';
export type ProfileUpdatedDetail = { avatarUrl?: string | null; username?: string };

const announceProfileUpdate = (detail: ProfileUpdatedDetail) =>
  window.dispatchEvent(new CustomEvent<ProfileUpdatedDetail>(PROFILE_UPDATED_EVENT, { detail }));

interface ProfileHeaderProps {
  userId: string;
  email?: string | null;
  /** Reports the saved username ('' while the user has none yet). */
  onUsernameChange?: (username: string) => void;
}

/**
 * Avatar + username + email of the signed-in user, editable in place.
 * Picking an image uploads it right away; the username edits inline.
 */
const ProfileHeader = ({ userId, email, onUsernameChange }: ProfileHeaderProps) => {
  const { t } = useTranslation();
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [brokenUrl, setBrokenUrl] = useState<string | null>(null);
  const [savedUsername, setSavedUsername] = useState('');
  const [loaded, setLoaded] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [avatarMessage, setAvatarMessage] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const [draftValid, setDraftValid] = useState(false);
  const [savingUsername, setSavingUsername] = useState(false);
  const [usernameError, setUsernameError] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);
  const onUsernameChangeRef = useRef(onUsernameChange);
  onUsernameChangeRef.current = onUsernameChange;

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const { data } = await supabase
        .from('profiles')
        .select('avatar_url, username')
        .eq('id', userId)
        .maybeSingle();
      if (cancelled) return;
      const username = (data?.username as string | null) ?? '';
      setAvatarUrl((data?.avatar_url as string | null) ?? null);
      setSavedUsername(username);
      setDraft(username);
      setEditing(!username);
      setLoaded(true);
      onUsernameChangeRef.current?.(username);
    })();
    return () => { cancelled = true; };
  }, [userId]);

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    setAvatarMessage(null);
    if (!file) return;

    if (!isSupportedType(file.type)) {
      setAvatarMessage({ kind: 'error', text: t('profile.avatarUnsupported') });
      return;
    }
    if (file.size > 10_000_000) {
      setAvatarMessage({ kind: 'error', text: t('profile.avatarTooLarge') });
      return;
    }

    setUploading(true);
    try {
      const { blob } = await processAvatarFile(file, {
        minSize: 256,
        maxSize: 512,
        maxBytes: 1_000_000,
        preferFormat: 'auto',
        quality: 0.82,
      });
      const ext = blob.type === 'image/png' ? 'png' : blob.type === 'image/jpeg' ? 'jpg' : 'webp';
      // Versioned immutable filename, so long cache lifetimes are safe.
      const filePath = `${userId}/avatar_v${Date.now()}.${ext}`;
      const { error: uploadError } = await supabase.storage
        .from('avatars')
        .upload(filePath, blob, { upsert: false, contentType: blob.type, cacheControl: '31536000' });
      if (uploadError) throw uploadError;

      const { data: publicUrlData } = supabase.storage.from('avatars').getPublicUrl(filePath);
      const publicUrl = publicUrlData.publicUrl;
      if (!publicUrl) throw new Error('No public URL returned');

      const { error: updateError } = await supabase.from('profiles').update({ avatar_url: publicUrl }).eq('id', userId);
      if (updateError) throw updateError;

      setAvatarUrl(publicUrl);
      announceProfileUpdate({ avatarUrl: publicUrl });
      setAvatarMessage({ kind: 'ok', text: t('profile.avatarUpdated') });
    } catch (err) {
      console.error('ProfileHeader: avatar upload failed', err);
      // Show Supabase's reason too (e.g. mime type not allowed, policy violation):
      // a generic message alone makes these impossible to diagnose.
      const reason = err instanceof Error ? err.message : (err as { message?: string })?.message;
      setAvatarMessage({ kind: 'error', text: reason ? `${t('profile.avatarError')} (${reason})` : t('profile.avatarError') });
    } finally {
      setUploading(false);
    }
  };

  const handleSaveUsername = async () => {
    if (!draftValid || !draft || savingUsername) return;
    setSavingUsername(true);
    setUsernameError('');
    try {
      const { error } = await supabase.from('profiles').update({ username: draft }).eq('id', userId);
      if (error) {
        setUsernameError(error.message);
        return;
      }
      setSavedUsername(draft);
      announceProfileUpdate({ username: draft });
      setEditing(false);
      onUsernameChangeRef.current?.(draft);
    } finally {
      setSavingUsername(false);
    }
  };

  const initial = (savedUsername || email || '?').slice(0, 1).toUpperCase();

  return (
    <div className="flex items-center gap-4">
      {/* Avatar: click to change, uploads immediately */}
      <button
        type="button"
        onClick={() => fileInputRef.current?.click()}
        disabled={uploading}
        className="relative group shrink-0 w-16 h-16 rounded-full"
        aria-label={t('profile.changeAvatar')}
        title={t('profile.changeAvatar')}
      >
        {avatarUrl && brokenUrl !== avatarUrl ? (
          <img
            src={avatarUrl}
            alt=""
            className="w-16 h-16 rounded-full object-cover border-ui border-(--border-primary)"
            onError={() => setBrokenUrl(avatarUrl)}
          />
        ) : (
          <span className="w-16 h-16 rounded-full border-ui border-(--border-primary) bg-(--bg-secondary) flex items-center justify-center text-2xl font-semibold text-(--accent-primary)">
            {initial}
          </span>
        )}
        <span className={`absolute inset-0 rounded-full bg-black/55 flex items-center justify-center transition-opacity ${uploading ? 'opacity-100' : 'opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100'}`}>
          {uploading ? <Loader2 className="w-5 h-5 text-white animate-spin" /> : <Camera className="w-5 h-5 text-white" />}
        </span>
      </button>
      <input
        ref={fileInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        onChange={handleFileChange}
      />

      <div className="flex-1 min-w-0">
        {!loaded ? (
          <div className="h-6 w-32 rounded bg-(--bg-secondary) animate-pulse" />
        ) : editing ? (
          <div className="space-y-2">
            <UsernameInput
              initialValue={draft}
              userId={userId}
              onUsernameChange={(value, valid) => {
                setDraft(value);
                setDraftValid(valid);
              }}
              disabled={savingUsername}
            />
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => void handleSaveUsername()}
                disabled={!draftValid || !draft || savingUsername}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border-ui border-(--accent-primary) bg-transparent text-(--accent-primary) text-sm font-semibold hover:bg-(--accent-primary)/10 transition-colors disabled:opacity-50"
              >
                {savingUsername ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                {t('profile.saveUsername')}
              </button>
              {savedUsername && (
                <button
                  type="button"
                  onClick={() => { setEditing(false); setDraft(savedUsername); setUsernameError(''); }}
                  className="flex items-center gap-1 px-3 py-1.5 rounded-lg text-sm text-(--text-secondary) hover:text-(--text-primary) hover:bg-(--bg-secondary) transition-colors"
                >
                  <X className="w-3.5 h-3.5" />
                  {t('common.cancel', 'Cancel')}
                </button>
              )}
            </div>
            {usernameError && <p className="text-sm text-red-500">{usernameError}</p>}
            {!savedUsername && <p className="text-xs text-(--text-secondary)">{t('profile.usernameRequired')}</p>}
          </div>
        ) : (
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="text-xl font-bold text-(--text-primary) truncate">@{savedUsername}</span>
            <button
              type="button"
              onClick={() => setEditing(true)}
              className="p-1 rounded-md text-(--text-secondary) hover:text-(--accent-primary) hover:bg-(--bg-secondary) transition-colors"
              aria-label={t('profile.editUsername')}
              title={t('profile.editUsername')}
            >
              <Pencil className="w-4 h-4" />
            </button>
          </div>
        )}
        {email && !editing && <p className="text-sm text-(--text-secondary) truncate">{email}</p>}
        {avatarMessage && (
          <p className={`text-xs mt-1 ${avatarMessage.kind === 'ok' ? 'text-(--text-secondary)' : 'text-red-500'}`}>
            {avatarMessage.text}
          </p>
        )}
      </div>
    </div>
  );
};

export default ProfileHeader;
