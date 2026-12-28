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

// Each tile is plain black (the page background, no tint) with the usual thin gray border
// (the same while playing); the sound's own colour, a strong one rather than a pastel,
// goes only on the icon, the volume bar and the percentage.
const SOUND_THEMES = {
  brown: {
    tile: "bg-(--bg-primary) hover:bg-(--text-primary)/4",
    border: "border-(--text-primary)/15",
    tileActive: "bg-(--bg-primary)",
    iconText: "text-[#b5651d]",
    badgeText: "text-[#b5651d]",
    thumb: "bg-[#b5651d]",
    track: "bg-[#b5651d]/20",
  },
  rain: {
    tile: "bg-(--bg-primary) hover:bg-(--text-primary)/4",
    border: "border-(--text-primary)/15",
    tileActive: "bg-(--bg-primary)",
    iconText: "text-blue-500",
    badgeText: "text-blue-500",
    thumb: "bg-blue-500",
    track: "bg-blue-500/20",
  },
  ocean: {
    tile: "bg-(--bg-primary) hover:bg-(--text-primary)/4",
    border: "border-(--text-primary)/15",
    tileActive: "bg-(--bg-primary)",
    iconText: "text-cyan-500",
    badgeText: "text-cyan-500",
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
    // The three sound tiles on their own, no outer card
    <div className="w-full flex flex-col">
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
