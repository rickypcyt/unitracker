import {
  Cloud,
  CloudRain,
  Pause,
  Play,
  Waves,
} from "lucide-react";
import React, { useCallback } from "react";

import ReactSlider from "react-slider";
import { useNoise } from "@/features/session/NoiseContext";

// -------------------------
// SoundControl component
// -------------------------

interface IconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

type IconComponent = React.ComponentType<IconProps>;

interface SoundControlProps {
  soundKey: string;
  label: string;
  icon: IconComponent;
  volume: number;
  setVolume: (vol: number) => void;
  isPlaying: boolean;
  start: () => void;
  stop: () => void;
  max: number;
  index: number;
}

// Each sound always wears its own color: a soft tint when idle, a stronger one while playing.
const SOUND_THEMES = {
  brown: {
    tile: "bg-[#9a6b47]/12 hover:bg-[#9a6b47]/18",
    border: "border-[#9a6b47]/40",
    tileActive: "bg-[#9a6b47]/28",
    iconText: "text-[#8a5a36] dark:text-[#c9a07a]",
    badgeText: "text-[#8a5a36] dark:text-[#c9a07a]",
    thumb: "bg-[#9a6b47] dark:bg-[#b88760]",
    track: "bg-[#9a6b47]/20",
  },
  rain: {
    tile: "bg-blue-500/12 hover:bg-blue-500/18",
    border: "border-blue-500/40",
    tileActive: "bg-blue-500/28",
    iconText: "text-blue-600 dark:text-blue-400",
    badgeText: "text-blue-600 dark:text-blue-400",
    thumb: "bg-blue-500",
    track: "bg-blue-500/20",
  },
  ocean: {
    tile: "bg-cyan-500/12 hover:bg-cyan-500/18",
    border: "border-cyan-500/40",
    tileActive: "bg-cyan-500/28",
    iconText: "text-cyan-600 dark:text-cyan-400",
    badgeText: "text-cyan-600 dark:text-cyan-400",
    thumb: "bg-cyan-500",
    track: "bg-cyan-500/20",
  },
};

type SoundTheme = (typeof SOUND_THEMES)[keyof typeof SOUND_THEMES];

function getSoundTheme(key: string): SoundTheme {
  return SOUND_THEMES[key as keyof typeof SOUND_THEMES] ?? SOUND_THEMES.brown;
}

function SoundControl({
  soundKey,
  label,
  icon: Icon,
  volume,
  setVolume,
  isPlaying,
  start,
  stop,
  max,
}: SoundControlProps) {
  const theme = getSoundTheme(soundKey);
  const percentage = Math.round((volume / max) * 100);

  // Tile: name on top; below, one row with the icon, the volume bar, the percentage and the play
  // button, all centered on the same line.
  return (
    <div
      className={`noise-item flex flex-col gap-0.5 rounded-2xl border py-2 pl-3.5 pr-1.5 ${theme.border} ${
        isPlaying ? theme.tileActive : theme.tile
      }`}
    >
      <div className="flex min-w-0 items-center gap-2.5 pr-2">
        <span className="min-w-0 truncate text-[17px] font-semibold tracking-tight text-(--text-primary)">
          {label}
        </span>
      </div>

      <div className="flex items-center gap-3">
        <Icon className={`shrink-0 size-[26px] ${theme.iconText}`} />
        <ReactSlider
          className={`h-2 min-w-0 flex-1 rounded-full ${theme.track}`}
          thumbClassName={`top-1/2 size-5 -translate-y-1/2 rounded-full shadow-sm ${theme.thumb} ring-2 ring-(--bg-primary) cursor-pointer focus:outline-none`}
          trackClassName="h-full rounded-full"
          renderTrack={(
            props: { key?: React.Key } & React.HTMLProps<HTMLDivElement>,
            state: { index: number }
          ) => {
            const { key, ...rest } = props;
            return (
              <div
                key={key}
                {...rest}
                className={`h-full rounded-full ${state.index === 0 ? theme.thumb : "bg-transparent"}`}
              />
            );
          }}
          min={0}
          max={max}
          step={0.01}
          value={volume}
          onChange={(v) => setVolume(Array.isArray(v) ? v[0] ?? 0 : v)}
          renderThumb={(props) => {
            const { key, ...rest } = props;
            return <div key={key} {...rest} />;
          }}
        />
        <span className={`w-[4.5ch] shrink-0 text-right text-[17px] font-semibold tracking-tight tabular-nums ${theme.badgeText}`}>
          {percentage}%
        </span>
      <button
        type="button"
        onClick={isPlaying ? stop : start}
        aria-pressed={isPlaying}
        aria-label={isPlaying ? `Stop ${label}` : `Play ${label}`}
        className={`flex size-10 shrink-0 items-center justify-center rounded-full focus:outline-none ${
          `${theme.iconText} hover:bg-(--text-primary)/10`
        }`}
      >
        {isPlaying ? <Pause fill="currentColor" className="size-[55%]" /> : <Play fill="currentColor" className="ml-[6%] size-[55%]" />}
      </button>
      </div>
    </div>
  );
}

// -------------------------
// NoiseGenerator main
// -------------------------
export default function NoiseGenerator() {
  const {
    sounds,
    startSound,
    stopSound,
    setVolume,
    isInitialized,
    initializeAudio,
  } = useNoise();

  const handleStart = useCallback(
    async (index: number) => {
      if (!isInitialized) await initializeAudio();
      startSound(index);
    },
    [isInitialized, initializeAudio, startSound]
  );


  return (
    // One card holding the three sound tiles (same card as the rest of the session page)
    <div className="w-full flex flex-col rounded-3xl border border-(--text-primary)/15 p-2.5 dark:bg-black">
      {/* Sound controls */}
      <div
        className="noise-list flex flex-col gap-2"
      >
        {sounds.map((sound, idx) => (
          <div key={sound.key}>
            <SoundControl
              index={idx}
              soundKey={sound.key}
              label={sound.label}
              icon={
                sound.icon === "Cloud"
                  ? Cloud
                  : sound.icon === "CloudRain"
                  ? CloudRain
                  : Waves
              }
              volume={sound.volume}
              setVolume={(vol) => setVolume(idx, vol)}
              isPlaying={sound.isPlaying}
              start={() => handleStart(idx)}
              stop={() => stopSound(idx)}
              max={sound.max}
            />
          </div>
        ))}
      </div>
    </div>
  );
}
