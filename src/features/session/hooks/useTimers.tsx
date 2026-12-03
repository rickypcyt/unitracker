import { useEffect, useRef } from "react";

import { durationToSeconds, formatHMS } from "@/shared/utils/timeUtils";
import { useAppStore } from "@/store/appStore";

// Hook corregido para StudyTimer
export function useStudyTimer(callback: (elapsed: number) => void, timeAtStart: number = 0, lastStart: number | null = null) {
  const intervalRef = useRef<NodeJS.Timeout | null>(null);
  const savedCallback = useRef<((elapsed: number) => void) | null>(null);
  const startTimeRef = useRef<number | null>(null);
  const { setPomoRunning } = useAppStore();
  
  // Get the correct properties from Zustand state
  const isRunning = useAppStore((state) => state.ui.isStudyRunning);
  const syncTimers = useAppStore((state) => state.ui.syncTimers);

  // Guardar el callback actual
  useEffect(() => {
    savedCallback.current = callback;
  }, [callback]);

  // Efecto principal del timer
  useEffect(() => {
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
    }

    if (!isRunning) {
      if (syncTimers) {
        setPomoRunning(false); // Pause Pomo Timer if sync is on and Study Timer is paused
      }
      return;
    }

    if (!lastStart) {
      return;
    }

    // Inicializar el tiempo de inicio usando lastStart
    startTimeRef.current = lastStart;

    // Actualizar cada 100ms para mantener la precisión
    intervalRef.current = setInterval(() => {
      const now = Date.now();
      const elapsed = timeAtStart + ((now - startTimeRef.current!) / 1000);
      savedCallback.current!(elapsed);
    }, 100);

    // Cleanup
    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
      }
    };
  }, [isRunning, timeAtStart, lastStart, syncTimers, setPomoRunning]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
      }
    };
  }, []);
}

// Format time in seconds to "HH:MM:SS" format
export const formatStudyTime = (totalSeconds: number | string, roundUp: boolean = false): string => {
  try {
    const seconds = typeof totalSeconds === 'string'
      ? durationToSeconds(totalSeconds)
      : Math.max(0, roundUp ? Math.ceil(totalSeconds) : Math.floor(totalSeconds));
    return formatHMS(seconds);
  } catch (error) {
    console.error('Error formatting study time:', error);
    return '00:00:00';
  }
};
