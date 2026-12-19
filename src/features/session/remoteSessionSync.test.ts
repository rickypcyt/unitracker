import { beforeEach, describe, expect, it, vi } from 'vitest';

const updates: { id: string; live: any }[] = [];
vi.mock('@/lib/supabaseClient', () => ({
  supabase: {
    from: () => ({
      update: (values: { live_state: any }) => ({
        eq: (_col: string, id: string) => {
          updates.push({ id, live: values.live_state });
          return Promise.resolve({ error: null });
        },
      }),
    }),
  },
}));

const store = { ui: { isStudyRunning: false }, studyTimerState: 'stopped' as string };
vi.mock('@/store/appStore', () => ({
  useAppStore: {
    getState: () => ({
      ...store,
      setStudyRunning: (v: boolean) => (store.ui.isStudyRunning = v),
      setStudyTimerState: (v: string) => (store.studyTimerState = v),
    }),
  },
}));

const { checkLocalChange, handleRemoteLap } = await import('@/features/session/remoteSessionSync');

const running = (lastStart: number) => ({
  time: 0, isRunning: true, lastStart, timeAtStart: 0, sessionStatus: 'active',
  sessionTitle: 'Math', sessionDescription: '', lastPausedAt: null, pauseHistory: [],
});
const startLocal = (id: string, state: object) => {
  localStorage.setItem('activeSessionId', id);
  localStorage.setItem('studyTimerState', JSON.stringify(state));
};

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem('liveSync:deviceId', 'this-device');
  updates.length = 0;
  store.ui.isStudyRunning = false;
  store.studyTimerState = 'stopped';
});

describe('push', () => {
  it('pushes a started session once, not on every tick', () => {
    startLocal('s1', running(1000));
    checkLocalChange();
    // A tick only changes `time`
    localStorage.setItem('studyTimerState', JSON.stringify({ ...running(1000), time: 5 }));
    checkLocalChange();
    expect(updates).toHaveLength(1);
    expect(updates[0]).toMatchObject({ id: 's1', live: { state: { isRunning: true }, device: 'this-device' } });
  });

  it('marks the session as no longer live when it is left', () => {
    startLocal('s1', running(1000));
    checkLocalChange();
    localStorage.removeItem('activeSessionId');
    localStorage.removeItem('studyTimerState');
    checkLocalChange();
    expect(updates.at(-1)).toMatchObject({ id: 's1', live: { state: null } });
  });
});

describe('pull', () => {
  const remote = (state: object | null, updatedAt = Date.now() + 1000) => ({
    v: 1 as const, state: state as any, updatedAt, device: 'other-device',
  });

  it('adopts a session started on another device and does not echo it back', () => {
    const events: string[] = [];
    window.addEventListener('storage', e => events.push(e.key ?? ''));
    handleRemoteLap({ id: 's2', ended_at: null, live_state: remote(running(2000)) });

    expect(localStorage.getItem('activeSessionId')).toBe('s2');
    expect(JSON.parse(localStorage.getItem('studyTimerState')!).lastStart).toBe(2000);
    expect(store.ui.isStudyRunning).toBe(true);
    expect(events).toEqual(['activeSessionId', 'studyTimerState']);

    checkLocalChange();
    expect(updates).toHaveLength(0);
  });

  it('ignores changes older than the last local one', () => {
    startLocal('s1', running(1000));
    checkLocalChange();
    handleRemoteLap({ id: 's2', ended_at: null, live_state: remote(running(2000), 1) });
    expect(localStorage.getItem('activeSessionId')).toBe('s1');
  });

  it('drops the session when it is finished elsewhere', () => {
    startLocal('s1', running(1000));
    checkLocalChange();
    handleRemoteLap({ id: 's1', ended_at: new Date().toISOString(), live_state: null });
    expect(localStorage.getItem('activeSessionId')).toBeNull();
    expect(localStorage.getItem('studyTimerState')).toBeNull();
    expect(store.ui.isStudyRunning).toBe(false);
  });

  it('drops the session when it is left elsewhere', () => {
    startLocal('s1', running(1000));
    checkLocalChange();
    handleRemoteLap({ id: 's1', ended_at: null, live_state: remote(null) });
    expect(localStorage.getItem('activeSessionId')).toBeNull();
  });

  it('ignores its own echoes', () => {
    startLocal('s1', running(1000));
    checkLocalChange();
    handleRemoteLap({ id: 's1', ended_at: null, live_state: { ...remote(null), device: 'this-device' } });
    expect(localStorage.getItem('activeSessionId')).toBe('s1');
  });
});
