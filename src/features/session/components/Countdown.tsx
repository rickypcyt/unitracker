import { Bell, BellOff, Check, Pause, Play, RefreshCw, RefreshCwOff, RotateCcw, Watch } from 'lucide-react';
import TimerPanelHeader, { timerHeaderBtn } from "@/features/session/components/TimerPanelHeader";
import React, { useCallback, useEffect, useRef, useState } from 'react';

import { requestDesktopPermission, showDesktopNotification } from '@/shared/utils/desktopNotifications';
import { useAppStore } from '@/store/appStore';
import useEventListener from '@/shared/hooks/useEventListener';

type Field = 'hours' | 'minutes' | 'seconds';
const fields: Field[] = ['hours', 'minutes', 'seconds'];
const fieldMax: Record<Field, number> = {
  hours: 23,
  minutes: 59,
  seconds: 59
};
const pad = (n: number, field: Field) => {
  const max = fieldMax[field];
  const val = Math.min(Math.max(n, 0), max);
  return val.toString().padStart(2, '0');
};

// Eliminado getInitialTime: ya no se usa. El baseline persiste vía writeBaseline/readBaseline.
interface CountdownProps {
  isSynced?: boolean | undefined;
  isRunning?: boolean | undefined;
  hideHeader?: boolean;
  hideControls?: boolean;
}
const Countdown: React.FC<CountdownProps> = ({
  isSynced = false,
  isRunning = false,
  hideHeader = false,
  hideControls = false
}) => {
  const {
    setCountdownState,
    setSyncCountdownWithTimer,
    syncSettings,
    ui
  } = useAppStore();
  const syncCountdownWithTimer = syncSettings.syncCountdownWithTimer;
  const isStudyRunningRedux = ui.isStudyRunning;
  const isRunningGlobal = syncCountdownWithTimer ? isStudyRunningRedux : isRunning;
  const readBaseline = () => {
    try {
      const saved = localStorage.getItem('countdownBaseline');
      if (saved) {
        const parsed = JSON.parse(saved);
        const safe = (v: unknown) => typeof v === 'number' && Number.isFinite(v) ? v : 0;
        const base = {
          hours: safe(parsed.hours),
          minutes: safe(parsed.minutes),
          seconds: safe(parsed.seconds)
        };
        return base;
      }
    } catch {}
    return {
      hours: 2,
      minutes: 0,
      seconds: 0
    };
  };
  const writeBaseline = (t: {
    hours: number;
    minutes: number;
    seconds: number;
  }) => {
    try {
      localStorage.setItem('countdownBaseline', JSON.stringify(t));
    } catch {}
  };
  const initialBaseline = readBaseline();
  const [initialTime, setInitialTime] = useState(initialBaseline);
  const [focusedField, setFocusedField] = useState<Field | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [isCountdownRunning, setIsCountdownRunning] = useState(false);
  const [isEditingTime, setIsEditingTime] = useState(false);
  const [endTimestamp, setEndTimestamp] = useState<number | null>(null); // Igual que Pomodoro: fin esperado
  // Eliminamos fieldPrevValue y fieldOverwrite
  const [alarmEnabled, setAlarmEnabled] = useState(() => {
    const saved = localStorage.getItem('countdownAlarmEnabled');
    return saved === null ? true : saved === 'true';
  });
  const [isSyncedWithStudyTimer] = useState(() => {
    const savedState = localStorage.getItem('isSyncedWithStudyTimer');
    return savedState ? JSON.parse(savedState) : false;
  });

  // Track previous secondsLeft without creating a dependency on it in effects
  const prevSecondsLeftRef = useRef<number | null>(null);
  // Mantiene la cifra original configurada de la sesión (inmutable durante sync/running)
  const baselineTimeRef = useRef(initialTime);
  const toggleAlarm = () => {
    setAlarmEnabled(prev => {
      localStorage.setItem('countdownAlarmEnabled', String(!prev));
      return !prev;
    });
  };
  const inputRefs = useRef<Record<Field, React.RefObject<HTMLInputElement | null>>>({
    hours: React.createRef<HTMLInputElement>(),
    minutes: React.createRef<HTMLInputElement>(),
    seconds: React.createRef<HTMLInputElement>()
  });
  const calculateSeconds = ({
    hours,
    minutes,
    seconds
  }: {
    hours: number;
    minutes: number;
    seconds: number;
  }) => hours * 3600 + minutes * 60 + seconds;
  const [lastSyncTimestamp, setLastSyncTimestamp] = useState<number | null>(null);
  const [pausedSecondsLeft, setPausedSecondsLeft] = useState<number | null>(null);
  // Refs para inferir pausa/reanudación desde studyTimerTimeUpdate
  const lastStudyElapsedRef = useRef<number | null>(null);
  // Ref para detectar cambios en isStudyRunningRedux
  const prevStudyRunningRef = useRef<boolean | null>(null);
  // Flag: ignorar updates externos hasta el próximo Play
  const ignoreExternalUntilPlayRef = useRef<boolean>(false);
  const startCountdown = useCallback((baseTimestamp?: number, fromSync?: boolean) => {
    // Usamos siempre el baseline como fuente de verdad para arrancar
    const sourceTime = baselineTimeRef.current;
    // Si hay un tiempo pausado pendiente, al iniciar debemos continuar desde ahí
    const total = pausedSecondsLeft !== null ? pausedSecondsLeft : calculateSeconds(sourceTime);
    if (total > 0) {
      // baseline ya es la fuente, aseguramos persistencia
      if (!fromSync) writeBaseline(sourceTime);
      const base = baseTimestamp || Date.now();
      // End exacto: base + total segundos
      const endTs = base + total * 1000;
      setEndTimestamp(endTs);
      const initialLeft = Math.max(0, total);
      setSecondsLeft(initialLeft);
      setIsCountdownRunning(true);
      setIsEditingTime(false);
      // Persistencia como en Pomodoro/StudyTimer
      try {
        localStorage.setItem('countdownState', 'running');
        localStorage.setItem('countdownEndTs', String(endTs));
        localStorage.removeItem('countdownPausedLeft');
      } catch {}
      // A partir del Play, ya podemos aceptar externos si fuese necesario
      ignoreExternalUntilPlayRef.current = false;
      setCountdownState({
        status: 'running',
        endTimestamp: endTs,
        pausedSecondsLeft: null,
        lastTime: baselineTimeRef.current
      });
      if (!fromSync && syncCountdownWithTimer) {
        const now = baseTimestamp || Date.now();
        window.dispatchEvent(new CustomEvent("playPomodoroSync", {
          detail: {
            baseTimestamp: now
          }
        }));
        window.dispatchEvent(new CustomEvent("playCountdownSync", {
          detail: {
            baseTimestamp: now
          }
        }));
      }
    }
  }, [initialTime, syncCountdownWithTimer, pausedSecondsLeft]);
  const handlePause = useCallback((fromSync: boolean) => {
    // Calcular con precisión el tiempo restante basado en endTimestamp para evitar delay
    let remaining = secondsLeft;
    if (endTimestamp) {
      const diffMs = endTimestamp - Date.now();
      remaining = Math.max(0, Math.round(diffMs / 1000));
    }
    setIsCountdownRunning(false);
    setPausedSecondsLeft(remaining);
    setSecondsLeft(remaining);
    // Persistencia de pausa
    try {
      localStorage.setItem('countdownState', 'paused');
      localStorage.setItem('countdownPausedLeft', String(remaining));
      localStorage.removeItem('countdownEndTs');
    } catch {}
    setCountdownState({
      status: 'paused',
      endTimestamp: null,
      pausedSecondsLeft: remaining,
      lastTime: baselineTimeRef.current
    });
    if (!fromSync && syncCountdownWithTimer) {
      window.dispatchEvent(new CustomEvent("pausePomodoroSync", {
        detail: {
          baseTimestamp: Date.now()
        }
      }));
      window.dispatchEvent(new CustomEvent("pauseCountdownSync", {
        detail: {
          baseTimestamp: Date.now()
        }
      }));
    }
  }, [secondsLeft, endTimestamp, syncCountdownWithTimer]);
  const handleResume = useCallback(() => {
    if (pausedSecondsLeft !== null) {
      const now = Date.now();
      const endTs = now + pausedSecondsLeft * 1000;
      setEndTimestamp(endTs);
      setIsCountdownRunning(true);
      setIsEditingTime(false);
      // Asegurar que el UI muestre inmediatamente el tiempo restante correcto
      setSecondsLeft(pausedSecondsLeft);
      setPausedSecondsLeft(null);
      // Reanudado manualmente: permitimos externos nuevamente
      ignoreExternalUntilPlayRef.current = false;
      // Persistencia de reanudación
      try {
        localStorage.setItem('countdownState', 'running');
        localStorage.setItem('countdownEndTs', String(endTs));
        localStorage.removeItem('countdownPausedLeft');
      } catch {}
    }
  }, [pausedSecondsLeft]);

  const handleEditTime = useCallback(() => {
    if (isCountdownRunning) handlePause(false);
    setIsEditingTime(true);
    setTimeout(() => inputRefs.current.hours?.current?.focus(), 0);
  }, [isCountdownRunning, handlePause]);



  // Lógica común cuando el countdown llega a cero (desde interval o visibilitychange)
  const handleFinish = useCallback(() => {
    if (!isCountdownRunning) return; // evitar dobles ejecuciones
    setIsCountdownRunning(false);
    try {
      localStorage.setItem('countdownState', 'stopped');
      localStorage.removeItem('countdownEndTs');
      localStorage.removeItem('countdownPausedLeft');
    } catch {}
    if (alarmEnabled) {
      try {
        new Audio('/sounds/countdownend.mp3').play();
      } catch {}
    }

    showDesktopNotification('Countdown finished!', {
      body: 'Your session is complete.',
      tag: 'countdown-notification',
    });
  }, [isCountdownRunning, alarmEnabled]);
  const handleReset = useCallback((fromSync = false) => {
    setIsCountdownRunning(false);
    setIsEditingTime(false);
    setSecondsLeft(0);
    setEndTimestamp(null);
    setPausedSecondsLeft(null);
    lastStudyElapsedRef.current = null;
    // Tras reset: solo ignorar updates externos si el reset es LOCAL.
    // Si viene sincronizado (fromSync === true), permitimos actualizaciones externas inmediatamente
    ignoreExternalUntilPlayRef.current = !fromSync;

    // 👉 Si el reset viene de StudyTimer y el countdown está en sync,
    // reiniciamos al baseline pero SIN arrancarlo automáticamente.
    if (fromSync && syncCountdownWithTimer) {
      const full = calculateSeconds(baselineTimeRef.current);
      setSecondsLeft(full); // Reset to full baseline duration
      setIsCountdownRunning(false); // Keep it stopped, don't auto-start
      setEndTimestamp(null); // Clear end timestamp since we're not running
      setInitialTime(baselineTimeRef.current); // Update display to show baseline
      setCountdownState({
        status: 'stopped',
        endTimestamp: null,
        pausedSecondsLeft: null,
        lastTime: baselineTimeRef.current
      }); // Set to stopped state
      localStorage.setItem('countdownState', 'stopped');
      localStorage.removeItem('countdownEndTs');
      localStorage.removeItem('countdownPausedLeft');
      return; // 👈 evitamos seguir a la lógica de reset local
    }

    // 👉 Reset manual (no sync): dejamos countdown detenido en 0
    setCountdownState({
      status: 'stopped',
      endTimestamp: null,
      pausedSecondsLeft: null,
      lastTime: baselineTimeRef.current
    });
    localStorage.setItem('countdownState', 'stopped');
    localStorage.removeItem('countdownEndTs');
    localStorage.removeItem('countdownPausedLeft');

    // Volver al tiempo ORIGINAL configurado de la sesión (baseline)
    // Alinear también el initialTime con el baseline para que la cifra base sea idéntica
    setInitialTime(baselineTimeRef.current);

    // Emitir eventos SOLO si estamos sincronizados; si no, el reset es puramente local
    if (!fromSync && syncCountdownWithTimer) {
      const now = Date.now();
      window.dispatchEvent(new CustomEvent('resetTimerSync', {
        detail: {
          baseTimestamp: now
        }
      }));
      window.dispatchEvent(new CustomEvent('resetPomodoroSync', {
        detail: {
          baseTimestamp: now
        }
      }));
    }
  }, [syncCountdownWithTimer, calculateSeconds]);
  useEffect(() => {
    // Don't run internal timer when synced with StudyTimer - let studyTimerTimeUpdate handle it
    if (syncCountdownWithTimer) return;
    if (!isCountdownRunning || !endTimestamp) return;
    const interval = setInterval(() => {
      const now = Date.now();
      const diffMs = endTimestamp - now;
      const newSecondsLeft = Math.max(0, Math.round(diffMs / 1000));
      if (newSecondsLeft !== prevSecondsLeftRef.current) {
        setSecondsLeft(newSecondsLeft);
        prevSecondsLeftRef.current = newSecondsLeft;
      }
      if (newSecondsLeft <= 0) {
        clearInterval(interval);
        handleFinish();
      }
    }, 1000);
    return () => clearInterval(interval);
  }, [isCountdownRunning, endTimestamp, handleFinish, syncCountdownWithTimer]);

  // Si la sincronización está activa, reflejar directamente el estado Redux del StudyTimer
  useEffect(() => {
    if (!syncCountdownWithTimer) return;
    const prev = prevStudyRunningRef.current;
    if (prev === null) {
      prevStudyRunningRef.current = isStudyRunningRedux as boolean;
      return;
    }
    if (isStudyRunningRedux !== prev) {
      if (!isStudyRunningRedux && isCountdownRunning) {
        // Se pausó el StudyTimer -> pausar countdown
        handlePause(true);
      } else if (isStudyRunningRedux && !isCountdownRunning) {
        // Se reanudó el StudyTimer -> reanudar countdown
        if (pausedSecondsLeft !== null) {
          handleResume();
        } else {
          startCountdown(Date.now(), true);
        }
        // Hemos recibido Play del StudyTimer, ya no ignoramos externos
        ignoreExternalUntilPlayRef.current = false;
      }
      prevStudyRunningRef.current = isStudyRunningRedux as boolean;
    }
  }, [syncCountdownWithTimer, isStudyRunningRedux, isCountdownRunning, pausedSecondsLeft, handlePause, handleResume, startCountdown]);

  // Eliminado: sincronización manual del estado 'time'. Ahora se deriva en render.

  // Sincroniza al volver a enfocar la ventana
  useEffect(() => {
    if (!isCountdownRunning || !endTimestamp) return;
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        const diffMs = endTimestamp - Date.now();
        const newSecondsLeft = Math.max(0, Math.ceil(diffMs / 1000));
        setSecondsLeft(newSecondsLeft);
        // Si el tiempo se acabó mientras estaba fuera, ejecutar finalización (alarma/toast)
        if (newSecondsLeft === 0) {
          handleFinish();
        }
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, [isCountdownRunning, endTimestamp, handleFinish]);

  // Ajusta el tiempo total del countdown (en segundos)
  const handleTimeAdjustment = (adjustment: number) => {
    // Calcula el nuevo total para initialTime (siempre actualizamos para persistencia y cálculos futuros)
    const currentInitialTotal = calculateSeconds(initialTime);
    const newInitialTotal = Math.max(0, currentInitialTotal + adjustment);
    const newH = Math.floor(newInitialTotal / 3600);
    const newM = Math.floor(newInitialTotal % 3600 / 60);
    const newS = newInitialTotal % 60;
    const updatedInitial = {
      hours: newH,
      minutes: newM,
      seconds: newS
    };
    if (isCountdownRunning) {
      // Si está en ejecución: SOLO ajustar el tiempo restante y el endTimestamp.
      // No tocar initialTime ni el estado editable para que Reset vuelva al valor original de la sesión.
      const newSeconds = Math.max(0, secondsLeft + adjustment);
      setSecondsLeft(newSeconds);
      setEndTimestamp(newSeconds > 0 ? Date.now() + newSeconds * 1000 : null);
      if (newSeconds === 0) {
        setIsCountdownRunning(false);
        setCountdownState({
          status: 'stopped',
          endTimestamp: null,
          pausedSecondsLeft: null,
          lastTime: baselineTimeRef.current
        });
      }
    } else {
      // Si NO está corriendo, actualiza baseline
      setInitialTime(updatedInitial);
      baselineTimeRef.current = updatedInitial;
      // Persistir baseline para que los resets (incluido desde StudyTimer) vuelvan a este valor
      writeBaseline(updatedInitial);
    }
  };

  // Sincronización con StudyTimer
  useEventListener('playCountdownSync', (event: CustomEvent<{
    baseTimestamp?: number;
  }>) => {
    if (!(isSynced || syncCountdownWithTimer)) return;
    const baseTimestamp = event?.detail?.baseTimestamp || Date.now();
    if (lastSyncTimestamp === baseTimestamp) return;
    setLastSyncTimestamp(baseTimestamp);
    if (!isCountdownRunning) {
      // Si había un tiempo pausado, reanudar desde ahí en lugar de resetear al baseline
      if (pausedSecondsLeft !== null) {
        handleResume();
      } else {
        startCountdown(baseTimestamp, true);
      }
    }
  }, [isSynced, syncCountdownWithTimer, lastSyncTimestamp, isCountdownRunning, startCountdown, pausedSecondsLeft, handleResume]);
  useEventListener('playPomodoroSync', (event: CustomEvent<{
    baseTimestamp?: number;
  }>) => {
    if (!(isSynced || syncCountdownWithTimer)) return;
    const baseTimestamp = event?.detail?.baseTimestamp || Date.now();
    if (lastSyncTimestamp === baseTimestamp) return;
    setLastSyncTimestamp(baseTimestamp);
    if (!isCountdownRunning) {
      // Si había un tiempo pausado, reanudar desde ahí en lugar de resetear al baseline
      if (pausedSecondsLeft !== null) {
        handleResume();
      } else {
        startCountdown(baseTimestamp, true);
      }
    }
  }, [isSynced, syncCountdownWithTimer, lastSyncTimestamp, isCountdownRunning, startCountdown, pausedSecondsLeft, handleResume]);
  useEventListener('pauseCountdownSync', (event: CustomEvent<{
    baseTimestamp?: number;
  }>) => {
    if (!(isSynced || syncCountdownWithTimer)) return;
    const baseTimestamp = event?.detail?.baseTimestamp || Date.now();
    if (lastSyncTimestamp === baseTimestamp) return;
    setLastSyncTimestamp(baseTimestamp);
    if (isCountdownRunning) {
      handlePause(true);
    } else {}
  }, [isSynced, syncCountdownWithTimer, isCountdownRunning, lastSyncTimestamp, handlePause]);

  // También responder a eventos de Pomodoro (originados por StudyTimer)
  useEventListener('pausePomodoroSync', (event: CustomEvent<{
    baseTimestamp?: number;
  }>) => {
    if (!(isSynced || syncCountdownWithTimer)) return;
    const baseTimestamp = event?.detail?.baseTimestamp || Date.now();
    if (lastSyncTimestamp === baseTimestamp) return;
    setLastSyncTimestamp(baseTimestamp);
    if (isCountdownRunning) {
      handlePause(true);
    } else {}
  }, [isSynced, syncCountdownWithTimer, isCountdownRunning, lastSyncTimestamp, handlePause]);
  useEventListener('resetTimerSync', (event: CustomEvent<{
    baseTimestamp?: number;
  }>) => {
    if (!syncCountdownWithTimer) return;
    const baseTimestamp = event?.detail?.baseTimestamp || Date.now();
    if (lastSyncTimestamp === baseTimestamp) return;
    setLastSyncTimestamp(baseTimestamp);
    handleReset(true);
  }, [syncCountdownWithTimer, lastSyncTimestamp, handleReset]);

  // Escuchar eventos de reset de StudyTimer y Pomodoro cuando están sincronizados
  useEventListener('resetPomodoroSync', (event: CustomEvent<{
    baseTimestamp?: number;
  }>) => {
    if (!syncCountdownWithTimer) return;
    const baseTimestamp = event?.detail?.baseTimestamp || Date.now();
    if (lastSyncTimestamp === baseTimestamp) return;
    setLastSyncTimestamp(baseTimestamp);
    handleReset(true);
  }, [syncCountdownWithTimer, lastSyncTimestamp, handleReset]);

  // Listen to studyTimerTimeUpdate for continuous sync (like Pomodoro does)
  useEventListener('studyTimerTimeUpdate', (event: CustomEvent<{
    time: number;
    isRunning: boolean;
  }>) => {
    if (!syncCountdownWithTimer) return;

    // If countdown is paused, don't do anything - just stay paused at the current value
    if (pausedSecondsLeft !== null) {
      return;
    }
    const studyTime = Math.floor(event.detail.time); // Time elapsed in StudyTimer (seconds)
    const baselineSeconds = calculateSeconds(baselineTimeRef.current); // Total countdown duration

    // If StudyTimer resets to 0, reset countdown to baseline
    if (studyTime === 0 && baselineSeconds > 0) {
      setSecondsLeft(baselineSeconds);
      setIsCountdownRunning(false);
      setEndTimestamp(null);
      setPausedSecondsLeft(null);
      setCountdownState({
        status: 'stopped',
        endTimestamp: null,
        pausedSecondsLeft: null,
        lastTime: baselineTimeRef.current
      });
      try {
        localStorage.setItem('countdownState', 'stopped');
        localStorage.removeItem('countdownEndTs');
        localStorage.removeItem('countdownPausedLeft');
      } catch {}
      return;
    }

    // Calculate remaining countdown time based on StudyTimer elapsed time
    const remainingTime = Math.max(0, baselineSeconds - studyTime);

    // Update countdown display
    setSecondsLeft(remainingTime);

    // Sync running state with StudyTimer
    const studyIsRunning = event.detail.isRunning;
    if (studyIsRunning !== isCountdownRunning) {
      setIsCountdownRunning(studyIsRunning);
      setCountdownState({
        status: studyIsRunning ? 'running' : 'stopped',
        endTimestamp: studyIsRunning ? Date.now() + remainingTime * 1000 : null,
        pausedSecondsLeft: null,
        lastTime: baselineTimeRef.current
      });
      if (studyIsRunning) {
        // Calculate end timestamp when starting
        const endTs = Date.now() + remainingTime * 1000;
        setEndTimestamp(endTs);
        try {
          localStorage.setItem('countdownState', 'running');
          localStorage.setItem('countdownEndTs', String(endTs));
        } catch {}
      } else {
        // Clear end timestamp when stopping
        setEndTimestamp(null);
        try {
          localStorage.setItem('countdownState', 'stopped');
          localStorage.removeItem('countdownEndTs');
        } catch {}
      }
    }
  }, [syncCountdownWithTimer, calculateSeconds, isCountdownRunning, pausedSecondsLeft]);

  // resetCountdownSync: reiniciar cuando hay sync con StudyTimer O cuando viene de Pomodoro sincronizado
  useEventListener('resetCountdownSync', (event: CustomEvent<{
    baseTimestamp?: number;
  }>) => {
    // Always process if syncCountdownWithTimer is true
    // OR if this is a global reset (check if study timer is also synced)
    const isGlobalSync = useAppStore.getState().syncSettings.syncPomodoroWithTimer;
    if (!syncCountdownWithTimer && !isGlobalSync) {
      return; // modo independiente: ignorar
    }
    const baseTimestamp = event?.detail?.baseTimestamp || Date.now();
    if (lastSyncTimestamp === baseTimestamp) {
      return; // deduplicación
    }
    setLastSyncTimestamp(baseTimestamp);

    // Reiniciar desde la duración completa (baseline) pero SIN arrancar automáticamente
    const full = calculateSeconds(baselineTimeRef.current);
    setPausedSecondsLeft(null);
    setIsCountdownRunning(false); // Reset to stopped state, don't auto-start
    setEndTimestamp(null); // Clear end timestamp since we're not running
    setSecondsLeft(full); // Reset to full duration
    setInitialTime(baselineTimeRef.current);
    setCountdownState({
      status: 'stopped',
      endTimestamp: null,
      pausedSecondsLeft: null,
      lastTime: baselineTimeRef.current
    }); // Set to stopped state
    try {
      localStorage.setItem('countdownState', 'stopped');
      localStorage.removeItem('countdownEndTs');
      localStorage.removeItem('countdownPausedLeft');
    } catch {}
  }, [syncCountdownWithTimer, lastSyncTimestamp, calculateSeconds]);

  // Escuchar reset global emitido por SessionPage cuando se pulsa el botón "Reset All"
  useEventListener('globalResetSync', (event: CustomEvent<{
    timestamp?: number;
  }>) => {
    if (!isSynced) return; // Solo aplicar cuando la sincronización global está activa
    const ts = event?.detail?.timestamp || Date.now();
    if (lastSyncTimestamp === ts) return; // evitar duplicados
    setLastSyncTimestamp(ts);
    handleReset(true);
  }, [isSynced, lastSyncTimestamp, handleReset]);

  // Montaje: verificar que el componente está activo y los logs aparecen
  useEffect(() => {
    // Component mounted/unmounted logging removed
  }, []);

  // DEBUG: listeners nativos para verificar llegada de eventos (independiente del hook)
  useEffect(() => {
    const handler = (e: Event) => {
      const ce = e as CustomEvent<{
        baseTimestamp?: number;
      }>; // puede no tener detail
      void ce?.detail?.baseTimestamp;
    };
    const events = ['resetTimerSync', 'resetPomodoroSync', 'resetCountdownSync', 'pauseCountdownSync', 'pausePomodoroSync', 'playCountdownSync', 'playPomodoroSync'];
    events.forEach(ev => window.addEventListener(ev as any, handler as any));
    return () => {
      events.forEach(ev => window.removeEventListener(ev as any, handler as any));
    };
  }, []);

  // Restaurar estado tras recarga, similar a Pomodoro/StudyTimer
  useEffect(() => {
    try {
      const state = localStorage.getItem('countdownState');
      const endTsStr = localStorage.getItem('countdownEndTs');
      const pausedStr = localStorage.getItem('countdownPausedLeft');
      if (state === 'running' && endTsStr) {
        const endTs = parseInt(endTsStr, 10);
        const diffMs = endTs - Date.now();
        const remaining = Math.max(0, Math.ceil(diffMs / 1000));
        if (remaining > 0) {
          setIsCountdownRunning(true);
          setEndTimestamp(endTs);
          setSecondsLeft(remaining);
        } else {
          // Si ya terminó, detener y limpiar
          localStorage.setItem('countdownState', 'stopped');
          localStorage.removeItem('countdownEndTs');
          setIsCountdownRunning(false);
          setEndTimestamp(null);
          setSecondsLeft(0);
          // Mostrar derivado desde baseline
        }
      } else if (state === 'paused' && pausedStr) {
        const remaining = Math.max(0, parseInt(pausedStr, 10) || 0);
        setIsCountdownRunning(false);
        setEndTimestamp(null);
        setSecondsLeft(remaining);
        setPausedSecondsLeft(remaining);
      }
    } catch {}
  }, []);
  // Duration picked in "Start session" (rotary dial): becomes the new baseline when not running
  useEventListener('setCountdownDuration', (event: CustomEvent<{ seconds: number }>) => {
    const total = event.detail?.seconds;
    if (!total || total <= 0 || isCountdownRunning) return;
    const updated = { hours: Math.floor(total / 3600), minutes: Math.floor(total % 3600 / 60), seconds: total % 60 };
    baselineTimeRef.current = updated;
    setInitialTime(updated);
    writeBaseline(updated);
    setPausedSecondsLeft(null);
    setSecondsLeft(total);
    try {
      localStorage.setItem('countdownLastTime', JSON.stringify(updated));
      localStorage.removeItem('countdownPausedLeft');
    } catch {}
  }, [isCountdownRunning]);
  useEventListener('adjustCountdownTime', (event: CustomEvent<{
    adjustment: number;
  }>) => {
    if (isSyncedWithStudyTimer && !isCountdownRunning) {
      const {
        adjustment
      } = event.detail;
      handleTimeAdjustment(adjustment);
    }
  }, [isSyncedWithStudyTimer, isCountdownRunning, handleTimeAdjustment]);
  useEventListener('studyTimerSyncStateChanged', (event: CustomEvent<{
    isSyncedWithStudyTimer: boolean;
  }>) => {
    void event.detail;
  }, [isSyncedWithStudyTimer]);

  // También escuchar cambios de estado del StudyTimer (running/paused) para trazar
  useEventListener('studyTimerStateChanged', (event: CustomEvent<{
    isRunning: boolean;
  }>) => {
    void event.detail;
  }, [isSyncedWithStudyTimer]);

  // (Eliminado) Manejo duplicado de sincronización global con handlers indefinidos.

  const handleInputChange = useCallback((field: Field, value: string) => {
    // Evitar trabajo si está corriendo: los inputs ya están disabled, pero protegemos el handler
    if (isCountdownRunning) return;
    const clean = value.replace(/\D/g, ''); // Solo números
    let val = parseInt(clean, 10);
    if (isNaN(val)) val = 0;
    // Editando en pausa: los campos muestran el restante, no el baseline
    const current = pausedSecondsLeft !== null
      ? {
          hours: Math.floor(pausedSecondsLeft / 3600),
          minutes: Math.floor(pausedSecondsLeft % 3600 / 60),
          seconds: pausedSecondsLeft % 60
        }
      : baselineTimeRef.current;
    const updated = {
      ...current,
      [field]: Math.min(Math.max(val, 0), fieldMax[field])
    };
    baselineTimeRef.current = updated;
    setInitialTime(updated);
    localStorage.setItem('countdownLastTime', JSON.stringify(updated));
    writeBaseline(updated);
    if (pausedSecondsLeft !== null) {
      const newRemaining = calculateSeconds(updated);
      setPausedSecondsLeft(newRemaining);
      setSecondsLeft(newRemaining);
      try { localStorage.setItem('countdownPausedLeft', String(newRemaining)); } catch {}
    }
  }, [isCountdownRunning, pausedSecondsLeft]);
  const navigateField = useCallback((direction: number, currentIdx: number) => {
    const nextIdx = (currentIdx + direction + fields.length) % fields.length;
    const nextField = fields[nextIdx];
    if (nextField && inputRefs.current[nextField]?.current) {
      inputRefs.current[nextField].current.focus();
    }
  }, []);
  const isInsideModal = useCallback(() => {
    return !!document.querySelector('[role="dialog"]');
  }, []);
  const handleInputKeyDown = useCallback((e: React.KeyboardEvent<HTMLInputElement>, field: Field) => {
    const idx = fields.indexOf(field);
    switch (e.key) {
      case 'Tab':
        e.preventDefault();
        navigateField(e.shiftKey ? -1 : 1, idx);
        break;
      case 'Enter':
        if (!isCountdownRunning) startCountdown(undefined, false);
        break;
      case 'ArrowRight':
        if (isInsideModal()) break;
        e.preventDefault();
        navigateField(1, idx);
        break;
      case 'ArrowLeft':
        if (isInsideModal()) break;
        e.preventDefault();
        navigateField(-1, idx);
        break;
      case 'ArrowUp':
        if (isInsideModal()) break;
        e.preventDefault();
        navigateField(-1, idx);
        break;
      case 'ArrowDown':
        if (isInsideModal()) break;
        e.preventDefault();
        navigateField(1, idx);
        break;
      default:
        break;
    }
  }, [navigateField, startCountdown, isRunningGlobal, isInsideModal]);
  const handleFocus = (field: Field, e: React.FocusEvent<HTMLInputElement>) => {
    setFocusedField(field);
    setTimeout(() => {
      e.target.setSelectionRange(e.target.value.length, e.target.value.length);
    }, 0);
  };
  const handleBlur = (field: Field, e: React.FocusEvent<HTMLInputElement>) => {
    let val = parseInt(e.target.value.replace(/\D/g, ''), 10);
    if (isNaN(val)) val = 0;
    if (val > fieldMax[field]) val = fieldMax[field];
    const base = pausedSecondsLeft !== null
      ? {
          hours: Math.floor(pausedSecondsLeft / 3600),
          minutes: Math.floor(pausedSecondsLeft % 3600 / 60),
          seconds: pausedSecondsLeft % 60
        }
      : baselineTimeRef.current;
    const safe = {
      ...base,
      [field]: val
    };
    setInitialTime(safe);
    if (!isCountdownRunning) {
      baselineTimeRef.current = safe;
      writeBaseline(safe);
      if (pausedSecondsLeft !== null) {
        const newRemaining = calculateSeconds(safe);
        setPausedSecondsLeft(newRemaining);
        setSecondsLeft(newRemaining);
        try { localStorage.setItem('countdownPausedLeft', String(newRemaining)); } catch {}
      }
    }
    setFocusedField(null);
  };

  // Eliminado setSafeTime: los inputs actualizan baseline directamente.

  // Aplica una actualización de tiempo y alinea initial/baseline cuando no está corriendo
  // Eliminado applyTimeUpdate: no se usa sin estado 'time'.

  const handlePlayPause = () => {
    void requestDesktopPermission();
    if (syncCountdownWithTimer) {
      if (isStudyRunningRedux) {
        window.dispatchEvent(new CustomEvent("pausePomodoroSync", {
          detail: {
            baseTimestamp: Date.now()
          }
        }));
        window.dispatchEvent(new CustomEvent("pauseCountdownSync", {
          detail: {
            baseTimestamp: Date.now()
          }
        }));
      } else {
        window.dispatchEvent(new CustomEvent("playPomodoroSync", {
          detail: {
            baseTimestamp: Date.now()
          }
        }));
        window.dispatchEvent(new CustomEvent("playCountdownSync", {
          detail: {
            baseTimestamp: Date.now()
          }
        }));
      }
    } else {
      if (isCountdownRunning) {
        handlePause(false);
      } else if (pausedSecondsLeft !== null) {
        handleResume();
      } else {
        startCountdown();
      }
    }
  };
  // Reset sits to the left of the ring (same spot as the study timer's side buttons).
  // When synced it also resets the study timer and pomodoro.
  const resetButton = hideControls ? null : (
    <button
      onClick={() => {
        handleReset();
        if (isSynced || syncCountdownWithTimer) {
          window.dispatchEvent(new CustomEvent('resetTimerSync', { detail: { baseTimestamp: Date.now() } }));
        }
      }}
      className="timer-ctrl-btn absolute right-full top-0 bottom-0 my-auto mr-3"
      aria-label="Reset countdown"
      title="Reset"
    >
      <RotateCcw size={18} />
    </button>
  );

  return <div className="flex flex-col h-full w-full">
      {hideHeader ? null : (
        <TimerPanelHeader
          kind="countdown"
          icon={Watch}
          title="Countdown"
          tooltip="A countdown timer that counts down from a set time. Perfect for timed exams, presentations, or any activity with a specific duration limit."
        >
          <button onClick={toggleAlarm} className={timerHeaderBtn} title={alarmEnabled ? 'Disable alarm sound' : 'Enable alarm sound'} aria-label="Toggle alarm sound">
            {alarmEnabled ? <Bell size={18} /> : <BellOff size={18} />}
          </button>
          <button type="button" onClick={() => setSyncCountdownWithTimer(!syncCountdownWithTimer)} className="p-1.5 rounded-full hover:bg-green-500/10 transition-colors" aria-label={syncCountdownWithTimer ? 'Disable Countdown sync' : 'Enable Countdown sync'} title={syncCountdownWithTimer ? 'Sync ON (click to turn OFF)' : 'Sync OFF (click to turn ON)'}>
            {syncCountdownWithTimer ? <RefreshCw size={18} className="text-green-500" /> : <RefreshCwOff size={18} className="text-(--text-secondary)" />}
          </button>
        </TimerPanelHeader>
      )}

      {/* Timer display - circular ring when running or paused, editable inputs when stopped or editing */}
      <div className="flex-1 flex items-center justify-center py-2">
        {isCountdownRunning || (pausedSecondsLeft !== null && !isEditingTime) ? (
          (() => {
            const isPaused = !isCountdownRunning && pausedSecondsLeft !== null;
            const total = calculateSeconds(baselineTimeRef.current);
            const progress = total > 0 ? Math.max(0, Math.min(1, 1 - secondsLeft / total)) : 0;
            const h = Math.floor(secondsLeft / 3600);
            const m = Math.floor(secondsLeft % 3600 / 60);
            const s = secondsLeft % 60;
            const radius = 52;
            const circumference = 2 * Math.PI * radius;
            // Paused and not synced to the study timer: show it greyed out, like disabled
            const ringColor = isPaused && !(isSynced || syncCountdownWithTimer) ? 'var(--text-secondary)' : '#22c55e';
            return (
              <div className="timer-ring relative w-32 h-32">
                {resetButton}
                <svg className="w-full h-full -rotate-90" viewBox="0 0 120 120">
                  <circle cx="60" cy="60" r={radius} fill="none" stroke="var(--text-primary)" strokeOpacity="0.1" strokeWidth="5" />
                  <circle
                    cx="60" cy="60" r={radius} fill="none"
                    stroke={ringColor} strokeWidth="5" strokeLinecap="round"
                    strokeDasharray={circumference}
                    strokeDashoffset={circumference * (1 - progress)}
                  />
                </svg>
                <div
                  className={`absolute inset-0 flex flex-col items-center justify-center ${!(isSynced || syncCountdownWithTimer) ? 'cursor-pointer' : ''}`}
                  onClick={!(isSynced || syncCountdownWithTimer) ? handleEditTime : undefined}
                  title={!(isSynced || syncCountdownWithTimer) ? 'Click to edit time' : undefined}
                >
                  <div className="flex items-center gap-0.5">
                    <span className="text-sm font-mono font-semibold tabular-nums leading-none text-(--text-primary)">
                      {h.toString().padStart(2, '0')}
                    </span>
                    <span className="text-xs font-mono font-semibold leading-none text-(--text-secondary)/60">:</span>
                    <span className="text-sm font-mono font-semibold tabular-nums leading-none text-(--text-primary)">
                      {m.toString().padStart(2, '0')}
                    </span>
                    <span className="text-xs font-mono font-semibold leading-none text-(--text-secondary)/60">:</span>
                    <span className="text-sm font-mono font-semibold tabular-nums leading-none text-(--text-primary)">
                      {s.toString().padStart(2, '0')}
                    </span>
                  </div>
                </div>
              </div>
            );
          })()
        ) : (
          <div className="timer-ring relative w-32 h-32">
            {resetButton}
            {isEditingTime && (
              <button onClick={() => setIsEditingTime(false)} className="timer-ctrl-btn absolute left-full top-0 bottom-0 my-auto ml-3" aria-label="Done editing time" title="Done">
                <Check size={18} />
              </button>
            )}
            <svg className="w-full h-full -rotate-90" viewBox="0 0 120 120">
              <circle cx="60" cy="60" r={52} fill="none" stroke="var(--text-primary)" strokeOpacity="0.1" strokeWidth="5" />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <div className="flex items-center gap-0.5">
                {fields.map((field, idx) => {
                let value;
                if (isCountdownRunning) {
                  const h = Math.floor(secondsLeft / 3600);
                  const m = Math.floor(secondsLeft % 3600 / 60);
                  const s = secondsLeft % 60;
                  if (field === 'hours') value = pad(h, 'hours');
                  if (field === 'minutes') value = pad(m, 'minutes');
                  if (field === 'seconds') value = pad(s, 'seconds');
                } else {
                  let h = 0, m = 0, s = 0;
                  if (pausedSecondsLeft !== null) {
                    h = Math.floor(pausedSecondsLeft / 3600);
                    m = Math.floor(pausedSecondsLeft % 3600 / 60);
                    s = pausedSecondsLeft % 60;
                  } else {
                    const base = baselineTimeRef.current;
                    h = base.hours;
                    m = base.minutes;
                    s = base.seconds;
                  }
                  if (field === 'hours') value = pad(h, 'hours');
                  if (field === 'minutes') value = pad(m, 'minutes');
                  if (field === 'seconds') value = pad(s, 'seconds');
                }
                const isFocused = focusedField === field && !isRunningGlobal;
                return <React.Fragment key={field}>
                    <input
                      ref={inputRefs.current[field]}
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      value={value}
                      placeholder={undefined}
                      onFocus={e => handleFocus(field, e)}
                      onBlur={e => handleBlur(field, e)}
                      onChange={e => handleInputChange(field, e.target.value)}
                      onKeyDown={e => handleInputKeyDown(e, field)}
                      className={`countdown-time-input w-6 text-center text-base font-mono font-bold tabular-nums bg-transparent border-none outline-none ring-0 focus:ring-0 focus:outline-none focus:border-transparent transition-all duration-150 leading-none ${
                        isFocused || isCountdownRunning ? 'text-green-500' : 'text-(--text-primary)'
                      }`}
                      tabIndex={idx + 1}
                      disabled={isCountdownRunning}
                    />
                    {idx < fields.length - 1 && <span className="text-sm font-mono font-bold leading-none text-(--text-secondary)">:</span>}
                  </React.Fragment>;
              })}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Controls row always rendered — stays an invisible spacer when synced so the clock keeps the same height as the other panels */}
      {!hideControls && <div className="flex flex-nowrap justify-center items-center gap-x-2 mt-auto shrink-0 h-16 pt-2 pb-2 mb-3">
        {!(isSynced || syncCountdownWithTimer) && <>
          <div className="flex gap-1 shrink-0">
            <button onClick={() => handleTimeAdjustment(-1800)} className="timer-adjust-btn" aria-label="Subtract 30 minutes">-30</button>
            <button onClick={() => handleTimeAdjustment(-900)} className="timer-adjust-btn" aria-label="Subtract 15 minutes">-15</button>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            {isCountdownRunning ? <button onClick={() => handlePlayPause()} className="timer-ctrl-btn timer-ctrl-btn-countdown" aria-label="Pause countdown">
                <Pause size={24} fill="currentColor" />
              </button> : <button onClick={() => handlePlayPause()} disabled={calculateSeconds(baselineTimeRef.current) === 0} className="timer-ctrl-btn timer-ctrl-btn-countdown" aria-label="Start countdown">
                <Play size={24} fill="currentColor" className="ml-0.5" />
              </button>}
          </div>
          <div className="flex gap-1 shrink-0">
            <button onClick={() => handleTimeAdjustment(900)} className="timer-adjust-btn" aria-label="Add 15 minutes">+15</button>
            <button onClick={() => handleTimeAdjustment(1800)} className="timer-adjust-btn" aria-label="Add 30 minutes">+30</button>
          </div>
        </>}
      </div>}
    </div>;
};
export default Countdown;