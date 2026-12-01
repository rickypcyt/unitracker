import { useCallback, useEffect, useRef, useState } from 'react';

import { supabase } from '@/utils/supabaseClient';

export type FriendProfile = {
  id: string;
  username?: string | null;
  email?: string | null;
  avatar_url?: string | null;
  friendship_id?: string;
  added_at?: string | null;
};

type RequestProfile = { username?: string | null; avatar_url?: string | null } | null;

export type FriendRequestRecord = {
  id: string;
  from_user_id: string;
  to_user_id: string;
  status: 'pending' | 'accepted' | 'rejected';
  created_at?: string | null;
  from_user?: RequestProfile;
  to_user?: RequestProfile;
};

/** Result of send_friend_request, plus 'error' for transport failures. */
export type SendFriendRequestStatus =
  | 'sent'
  | 'accepted'
  | 'already_sent'
  | 'already_friends'
  | 'user_not_found'
  | 'self'
  | 'error';

// Several components use this hook at once (app shell, profile modal...). When one
// of them changes friendships, the others refetch so the whole UI stays in sync.
const FRIENDS_CHANGED_EVENT = 'unitracker:friends-changed';

export const useFriendManagement = (userId?: string | null) => {
  const [receivedRequests, setReceivedRequests] = useState<FriendRequestRecord[]>([]);
  const [sentRequests, setSentRequests] = useState<FriendRequestRecord[]>([]);
  const [friends, setFriends] = useState<FriendProfile[]>([]);
  const [loading, setLoading] = useState(false);
  const instanceId = useRef(Math.random().toString(36).slice(2));

  const notifyOthers = useCallback(() => {
    window.dispatchEvent(new CustomEvent(FRIENDS_CHANGED_EVENT, { detail: instanceId.current }));
  }, []);

  const fetchRequests = useCallback(async () => {
    if (!userId) {
      setReceivedRequests([]);
      setSentRequests([]);
      return;
    }

    const [{ data: rec }, { data: sent }] = await Promise.all([
      supabase
        .from('friend_requests')
        .select('*, from_user:profiles!friend_requests_from_user_id_fkey(username, avatar_url)')
        .eq('to_user_id', userId)
        .eq('status', 'pending')
        .order('created_at', { ascending: false }),
      supabase
        .from('friend_requests')
        .select('*, to_user:profiles!friend_requests_to_user_id_fkey(username, avatar_url)')
        .eq('from_user_id', userId)
        .eq('status', 'pending')
        .order('created_at', { ascending: false }),
    ]);

    setReceivedRequests((rec ?? []) as FriendRequestRecord[]);
    setSentRequests((sent ?? []) as FriendRequestRecord[]);
  }, [userId]);

  const fetchFriends = useCallback(async () => {
    if (!userId) {
      setFriends([]);
      return;
    }

    const { data, error } = await supabase
      .from('friends')
      .select('id, created_at, user1, user2')
      .or(`user1.eq.${userId},user2.eq.${userId}`);

    if (error) {
      console.error('useFriendManagement: error fetching friends', error);
      setFriends([]);
      return;
    }

    const rows = Array.isArray(data) ? data : [];
    const partnerOf = (row: { user1: string | null; user2: string | null }) =>
      row.user1 === userId ? row.user2 : row.user1;
    const partnerIds = Array.from(new Set(rows.map(partnerOf).filter((id): id is string => Boolean(id))));

    if (partnerIds.length === 0) {
      setFriends([]);
      return;
    }

    const { data: profiles, error: profilesError } = await supabase
      .from('profiles')
      .select('id, username, avatar_url')
      .in('id', partnerIds);

    if (profilesError) {
      console.warn('useFriendManagement: error fetching friend profiles', profilesError);
    }

    const profileMap = new Map((profiles ?? []).map(p => [p.id as string, p]));
    const seen = new Set<string>();
    const list: FriendProfile[] = [];
    for (const row of rows) {
      const partnerId = partnerOf(row);
      if (!partnerId || seen.has(partnerId)) continue;
      seen.add(partnerId);
      const profile = profileMap.get(partnerId);
      list.push({
        id: partnerId,
        username: (profile?.username as string | null) ?? null,
        avatar_url: (profile?.avatar_url as string | null) ?? null,
        friendship_id: row.id,
        added_at: row.created_at,
      });
    }

    list.sort((a, b) => (a.username ?? '').localeCompare(b.username ?? ''));
    setFriends(list);
  }, [userId]);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      await Promise.all([fetchRequests(), fetchFriends()]);
    } finally {
      setLoading(false);
    }
  }, [fetchRequests, fetchFriends]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    const onChanged = (e: Event) => {
      if ((e as CustomEvent<string>).detail !== instanceId.current) void refresh();
    };
    window.addEventListener(FRIENDS_CHANGED_EVENT, onChanged);
    return () => window.removeEventListener(FRIENDS_CHANGED_EVENT, onChanged);
  }, [refresh]);

  const handleSendRequest = useCallback(
    async (username: string): Promise<SendFriendRequestStatus> => {
      if (!userId) return 'error';

      const { data: status, error } = await supabase.rpc('send_friend_request', {
        target_username: username.trim(),
      });

      if (error) {
        console.error('useFriendManagement: error sending friend request', error);
        return 'error';
      }

      const result = (typeof status === 'string' ? status : 'error') as SendFriendRequestStatus;
      if (result === 'sent' || result === 'accepted') {
        await refresh();
        notifyOthers();
      }
      return result;
    },
    [userId, refresh, notifyOthers]
  );

  const handleAccept = useCallback(
    async (request: FriendRequestRecord) => {
      const { error } = await supabase.rpc('accept_friend_request', { request_id: request.id });
      if (error) {
        console.error('useFriendManagement: error accepting request', error);
        throw new Error(error.message);
      }
      await refresh();
      notifyOthers();
    },
    [refresh, notifyOthers]
  );

  const handleReject = useCallback(
    async (request: FriendRequestRecord) => {
      const { error } = await supabase.rpc('reject_friend_request', { request_id: request.id });
      if (error) {
        console.error('useFriendManagement: error rejecting request', error);
        throw new Error(error.message);
      }
      await fetchRequests();
      notifyOthers();
    },
    [fetchRequests, notifyOthers]
  );

  /** Withdraw a request I sent that is still pending. */
  const handleCancelRequest = useCallback(
    async (request: FriendRequestRecord) => {
      setSentRequests(prev => prev.filter(r => r.id !== request.id));
      const { error } = await supabase.from('friend_requests').delete().eq('id', request.id);
      if (error) {
        console.error('useFriendManagement: error cancelling request', error);
        await fetchRequests();
        throw new Error(error.message);
      }
      notifyOthers();
    },
    [fetchRequests, notifyOthers]
  );

  const handleRemoveFriend = useCallback(
    async (friend: FriendProfile) => {
      if (!userId) throw new Error('You must be logged in to remove friends.');
      if (!friend?.id) throw new Error('Friend is missing an id.');

      // Either column order: rows created before the pair was normalized may be reversed.
      const { error } = await supabase
        .from('friends')
        .delete()
        .or(`and(user1.eq.${userId},user2.eq.${friend.id}),and(user1.eq.${friend.id},user2.eq.${userId})`);

      if (error) throw error;

      // Workspace memberships are intentionally kept: unfriending someone does
      // not kick them out of workspaces (that is done from the workspace itself).
      setFriends(prev => prev.filter(f => f.id !== friend.id));
      notifyOthers();
    },
    [userId, notifyOthers]
  );

  return {
    friends,
    receivedRequests,
    sentRequests,
    loading,
    refresh,
    fetchFriends,
    fetchRequests,
    handleSendRequest,
    handleAccept,
    handleReject,
    handleCancelRequest,
    handleRemoveFriend,
  };
};
