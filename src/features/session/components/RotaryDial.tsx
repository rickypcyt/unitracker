import { useEffect, useRef, useState } from 'react';
import type { KeyboardEvent, PointerEvent } from 'react';

interface RotaryDialProps {
  /** Minutes */
  value: number;
  onChange: (minutes: number) => void;
  color: string;
  min?: number;
  max?: number;
  /** Snap step in minutes */
  step?: number;
  /** Minutes within the turn that get a labelled tick, e.g. [25, 30, 45, 50] */
  marks?: number[];
  label: string;
  disabled?: boolean;
}

const SIZE = 200;
const C = SIZE / 2;
const R = 72; // track radius
const TRACK = 12;
const CIRC = 2 * Math.PI * R;

/** 75 → "1h 15m", 60 → "1h", 25 → "25m" */
const fmt = (m: number) => {
  const h = Math.floor(m / 60);
  const r = m % 60;
  return h ? `${h}h${r ? ` ${r}m` : ''}` : `${r}m`;
};

/** Typed value → minutes: "50" = 50 min, "1:20" / "1h20" / "1h 20m" = 80 min, "2h" = 120 min */
const parseTyped = (text: string): number | null => {
  const t = text.trim().toLowerCase().replace(/\s+/g, '');
  if (!t) return null;
  let m = t.match(/^(\d+)[:h.](\d{0,2})m?$/);
  if (m) return Number(m[1]) * 60 + Number(m[2] || 0);
  m = t.match(/^(\d+)m?(in)?$/);
  if (m) return Number(m[1]);
  return null;
};

const polar = (minute: number, radius: number) => {
  const a = (minute / 60) * 2 * Math.PI - Math.PI / 2;
  return { x: C + radius * Math.cos(a), y: C + radius * Math.sin(a) };
};

/**
 * Circular duration picker: drag the knob around like a clock. One full turn = one hour, so
 * turning past the top keeps adding hours (the finished turns stay drawn as a fainter ring).
 * Snaps to `step` minutes; arrow keys and the mouse wheel move one step. No animation.
 */
const RotaryDial = ({ value, onChange, color, min = 5, max = 240, step = 5, marks = [], label, disabled = false }: RotaryDialProps) => {
  const svgRef = useRef<SVGSVGElement>(null);
  const drag = useRef<{ lastAngle: number; raw: number } | null>(null);
  // Click the number in the middle to type it: "50" = 50 min, "1:20" = 1 h 20 min
  const [typing, setTyping] = useState<string | null>(null);
  const commitTyped = () => {
    if (typing === null) return;
    const parsed = parseTyped(typing);
    setTyping(null);
    if (parsed === null) return;
    const next = Math.min(max, Math.max(min, parsed));
    if (next !== value) onChange(next);
  };

  const angleAt = (e: PointerEvent) => {
    const rect = svgRef.current!.getBoundingClientRect();
    const x = e.clientX - (rect.left + rect.width / 2);
    const y = e.clientY - (rect.top + rect.height / 2);
    // 0° at 12 o'clock, clockwise
    return ((Math.atan2(y, x) * 180) / Math.PI + 90 + 360) % 360;
  };

  const emit = (raw: number) => {
    const snapped = Math.min(max, Math.max(min, Math.round(raw / step) * step));
    if (snapped !== value) onChange(snapped);
  };

  const onPointerDown = (e: PointerEvent<SVGSVGElement>) => {
    if (disabled) return;
    e.preventDefault();
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    const angle = angleAt(e);
    // Grabbing anywhere on the ring jumps the knob there, staying within the current hour
    const hours = Math.floor(value / 60);
    let raw = hours * 60 + angle / 6;
    if (raw < min) raw += 60;
    drag.current = { lastAngle: angle, raw };
    emit(raw);
  };

  const onPointerMove = (e: PointerEvent<SVGSVGElement>) => {
    if (!drag.current) return;
    const angle = angleAt(e);
    let delta = angle - drag.current.lastAngle;
    if (delta > 180) delta -= 360;
    if (delta < -180) delta += 360;
    drag.current.lastAngle = angle;
    drag.current.raw = Math.min(max, Math.max(min, drag.current.raw + delta / 6)); // 6° per minute
    emit(drag.current.raw);
  };

  const onPointerUp = () => { drag.current = null; };

  const onKeyDown = (e: KeyboardEvent) => {
    if (disabled) return;
    if (e.key === 'ArrowUp' || e.key === 'ArrowRight') { e.preventDefault(); emit(value + step); }
    if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') { e.preventDefault(); emit(value - step); }
  };

  // Mouse wheel and trackpad: a native non-passive listener so the modal doesn't scroll while
  // turning. A wheel notch (big delta) is one step; trackpad deltas add up until ~24px per step.
  const rootRef = useRef<HTMLDivElement>(null);
  const live = useRef({ value, emit, disabled });
  live.current = { value, emit, disabled };
  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    let acc = 0;
    let lastTs = 0;
    const onWheel = (e: globalThis.WheelEvent) => {
      const { value: v, emit: send, disabled: off } = live.current;
      if (off) return;
      e.preventDefault();
      // Vertical scroll, or horizontal swipe on a trackpad; up / right turns clockwise
      const raw = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? -e.deltaY : e.deltaX;
      const px = e.deltaMode === 1 ? raw * 40 : e.deltaMode === 2 ? raw * 400 : raw;
      if (e.timeStamp - lastTs > 250) acc = 0; // new gesture
      lastTs = e.timeStamp;
      if (Math.abs(px) >= 50) {
        acc = 0;
        send(v + Math.sign(px) * step);
        return;
      }
      acc += px;
      const steps = Math.trunc(acc / 24);
      if (steps !== 0) {
        acc -= steps * 24;
        send(v + steps * step);
      }
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [step]);

  const turns = Math.floor(value / 60);
  const inTurn = value % 60;
  const knob = polar(inTurn, R);

  // Main number + unit in the middle: "25" min, or "1:15" h
  const main = value < 60 ? String(value) : `${turns}:${String(inTurn).padStart(2, '0')}`;
  const unit = value < 60 ? 'min' : 'h';

  return (
    <div
      role="slider"
      tabIndex={disabled ? -1 : 0}
      aria-label={label}
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={value}
      aria-valuetext={fmt(value)}
      ref={rootRef}
      onKeyDown={onKeyDown}
      className={`@container relative mx-auto w-full max-w-76 rounded-full outline-none focus-visible:ring-2 focus-visible:ring-(--accent-primary)/50 ${disabled ? 'opacity-40' : ''}`}
    >
      <svg
        ref={svgRef}
        viewBox={`0 0 ${SIZE} ${SIZE}`}
        className={`block w-full touch-none select-none ${disabled ? '' : 'cursor-grab active:cursor-grabbing'}`}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
      >
        {/* Minute scale outside the ring, like a watch bezel: every minute faint, every 5 a bit
            longer, the key marks longest */}
        {Array.from({ length: 60 }, (_, m) => {
          const isMark = marks.includes(m) || (m === 0 && marks.includes(60));
          const len = isMark ? 9 : m % 5 === 0 ? 6 : 3;
          const passed = m < inTurn || (turns > 0 && inTurn === 0);
          const a = polar(m, R + TRACK / 2 + 4);
          const b = polar(m, R + TRACK / 2 + 4 + len);
          return (
            <line
              key={m}
              x1={a.x} y1={a.y} x2={b.x} y2={b.y}
              stroke={passed && m % 5 === 0 ? color : 'var(--text-primary)'}
              strokeOpacity={isMark ? 0.75 : m % 5 === 0 ? 0.35 : 0.14}
              strokeWidth={isMark ? 2.2 : m % 5 === 0 ? 1.6 : 1}
              strokeLinecap="round"
            />
          );
        })}
        {/* Track; once a full hour is dialled the ring stays tinted (that hour is "full") */}
        <circle cx={C} cy={C} r={R} fill="none" stroke={turns > 0 ? color : 'var(--text-primary)'} strokeOpacity={turns > 0 ? 0.28 : 0.08} strokeWidth={TRACK} />
        {/* Current turn, rounded ends */}
        {inTurn > 0 && (
          <circle
            cx={C}
            cy={C}
            r={R}
            fill="none"
            stroke={color}
            strokeWidth={TRACK}
            strokeLinecap="round"
            strokeDasharray={`${(inTurn / 60) * CIRC} ${CIRC}`}
            transform={`rotate(-90 ${C} ${C})`}
          />
        )}
        {/* Key marks labelled just inside the ring */}
        {marks.map((m) => {
          const p = polar(m % 60, R - TRACK / 2 - 10);
          const hit = m % 60 === inTurn;
          return (
            <text key={m} x={p.x} y={p.y} textAnchor="middle" dominantBaseline="central" fontSize="9" fontWeight={700} fill={hit ? color : 'var(--text-secondary)'} fillOpacity={hit ? 1 : 0.8}>
              {m}
            </text>
          );
        })}
        {/* Knob: colored dot with a page-colored ring, sits on the track */}
        <circle cx={knob.x} cy={knob.y} r={TRACK / 2 + 5} fill="var(--bg-primary)" />
        <circle cx={knob.x} cy={knob.y} r={TRACK / 2 + 2} fill={color} />
      </svg>
      {/* Value + one dot per full hour */}
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
        {typing !== null ? (
          <input
            autoFocus
            value={typing}
            onChange={(e) => setTyping(e.target.value)}
            onFocus={(e) => e.currentTarget.select()}
            onBlur={commitTyped}
            onKeyDown={(e) => {
              e.stopPropagation();
              if (e.key === 'Enter') { e.preventDefault(); commitTyped(); }
              if (e.key === 'Escape') { e.preventDefault(); setTyping(null); }
            }}
            inputMode="numeric"
            placeholder="1:20"
            aria-label={label}
            className="pointer-events-auto w-[46cqw] rounded-xl bg-(--text-primary)/6 py-1 text-center text-[clamp(1.25rem,13cqw,2.5rem)] font-semibold tracking-tight tabular-nums text-(--text-primary) outline-none placeholder:text-(--text-secondary)/50"
          />
        ) : (
          <button
            type="button"
            disabled={disabled}
            onClick={() => setTyping(main)}
            title="Click to type (50 = 50 min, 1:20 = 1 h 20 min)"
            className="pointer-events-auto flex items-baseline gap-1 rounded-xl px-2 py-1 leading-none hover:bg-(--text-primary)/6"
          >
            <span className="text-[clamp(1.25rem,13cqw,2.5rem)] font-semibold tracking-tight tabular-nums text-(--text-primary)">{main}</span>
            <span className="text-[clamp(0.75rem,5.5cqw,1rem)] font-semibold tracking-tight text-(--text-secondary)">{unit}</span>
          </button>
        )}
        {turns > 0 && (
          <span className="mt-1.5 flex items-center gap-1" aria-hidden>
            {Array.from({ length: Math.min(turns, 6) }, (_, i) => (
              <span key={i} className="size-1.5 rounded-full" style={{ backgroundColor: color }} />
            ))}
            {turns > 6 && <span className="text-[11px] font-semibold text-(--text-secondary)">+{turns - 6}</span>}
          </span>
        )}
      </div>
    </div>
  );
};

export default RotaryDial;
