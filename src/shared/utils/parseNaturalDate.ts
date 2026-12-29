import { addDays, addMonths, addWeeks, nextMonday, startOfDay } from 'date-fns';

export type NaturalDateResult = {
  date: Date;
  /** HH:MM (24h) when the text included a time */
  time: string | null;
};

const WEEKDAYS: Record<string, number> = {
  sunday: 0, sun: 0, domingo: 0, dom: 0,
  monday: 1, mon: 1, lunes: 1, lun: 1,
  tuesday: 2, tue: 2, tues: 2, martes: 2, mar: 2,
  wednesday: 3, wed: 3, miercoles: 3, mie: 3,
  thursday: 4, thu: 4, thur: 4, thurs: 4, jueves: 4, jue: 4,
  friday: 5, fri: 5, viernes: 5, vie: 5,
  saturday: 6, sat: 6, sabado: 6, sab: 6,
};

const MONTHS: Record<string, number> = {
  january: 0, jan: 0, enero: 0, ene: 0,
  february: 1, feb: 1, febrero: 1,
  march: 2, marzo: 2,
  april: 3, apr: 3, abril: 3, abr: 3,
  may: 4, mayo: 4,
  june: 5, jun: 5, junio: 5,
  july: 6, jul: 6, julio: 6,
  august: 7, aug: 7, agosto: 7, ago: 7,
  september: 8, sep: 8, sept: 8, septiembre: 8, setiembre: 8,
  october: 9, oct: 9, octubre: 9,
  november: 10, nov: 10, noviembre: 10,
  december: 11, dec: 11, diciembre: 11, dic: 11,
};

const UNITS: Record<string, 'd' | 'w' | 'm'> = {
  day: 'd', days: 'd', dia: 'd', dias: 'd', d: 'd',
  week: 'w', weeks: 'w', semana: 'w', semanas: 'w', w: 'w',
  month: 'm', months: 'm', mes: 'm', meses: 'm',
};

const normalize = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim();

/** Extracts a time ("5pm", "5:30 pm", "17:00", "17h", "at 5", "a las 5") and returns it plus the remaining text */
const extractTime = (text: string): { time: string | null; rest: string } => {
  const patterns: RegExp[] = [
    /\b(?:at |a las |a la )?(\d{1,2})(?::(\d{2}))? ?(am|pm|a\.m\.|p\.m\.|p(?=$|\s))/,
    /\b(?:at |a las |a la )?(\d{1,2}):(\d{2})\b()/,
    /\b(?:at |a las |a la )?(\d{1,2}) ?h\b()()/,
    /\b(?:at |a las |a la )(\d{1,2})\b()()/,
  ];
  for (const re of patterns) {
    const m = text.match(re);
    if (!m) continue;
    let h = Number(m[1]);
    const min = m[2] ? Number(m[2]) : 0;
    let mer = (m[3] || '').replace(/\./g, '');
    if (mer === 'p') mer = 'pm'; // "5p" while typing "5pm"
    if (mer === 'pm' && h < 12) h += 12;
    if (mer === 'am' && h === 12) h = 0;
    // "a las 5" / "at 5" without am/pm: assume afternoon for 1–7
    if (!mer && !m[2] && h >= 1 && h <= 7 && /(at|a las|a la) /.test(m[0])) h += 12;
    if (h > 23 || min > 59) continue;
    return {
      time: `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`,
      rest: text.replace(m[0], ' ').replace(/\s+/g, ' ').trim(),
    };
  }
  return { time: null, rest: text };
};

/** Next occurrence of a weekday (today counts unless `strictlyAfter`) */
const nextWeekday = (from: Date, weekday: number, strictlyAfter: boolean) => {
  let diff = (weekday - from.getDay() + 7) % 7;
  if (diff === 0 && strictlyAfter) diff = 7;
  return addDays(from, diff);
};

/** Builds a date from day/month(/year); without a year, rolls to next year if already past */
const fromDayMonth = (today: Date, day: number, month: number, year?: number) => {
  if (month < 0 || month > 11 || day < 1 || day > 31) return null;
  let y = year ?? today.getFullYear();
  if (y < 100) y += 2000;
  const date = new Date(y, month, day);
  if (date.getMonth() !== month) return null; // e.g. 31/02
  if (year === undefined && date < today) return new Date(y + 1, month, day);
  return date;
};

const parseDatePart = (text: string, today: Date): Date | null => {
  if (!text) return null;

  if (/^(today|hoy|tonight|esta noche)$/.test(text)) return today;
  if (/^(tomorrow|tmr|tmrw|manana)$/.test(text)) return addDays(today, 1);
  if (/^(day after tomorrow|pasado manana|pasado)$/.test(text)) return addDays(today, 2);
  if (/^(next week|proxima semana|la proxima semana|semana que viene|la semana que viene)$/.test(text)) return nextMonday(today);
  if (/^(next month|proximo mes|el proximo mes|mes que viene|el mes que viene)$/.test(text)) return addMonths(today, 1);
  if (/^(weekend|this weekend|fin de semana|este fin de semana|el finde|finde)$/.test(text)) return nextWeekday(today, 6, false);

  // "in 3 days", "en 2 semanas", "3 days", "+3"
  let m = text.match(/^(?:in |en |dentro de )?(\d{1,3}|a|an|un|una) ?([a-z]+)$/);
  if (m && m[2] && UNITS[m[2]]) {
    const n = /^\d+$/.test(m[1] ?? '') ? Number(m[1]) : 1;
    const unit = UNITS[m[2]];
    return unit === 'd' ? addDays(today, n) : unit === 'w' ? addWeeks(today, n) : addMonths(today, n);
  }
  m = text.match(/^\+(\d{1,3})$/);
  if (m) return addDays(today, Number(m[1]));

  // weekdays: "friday", "next friday", "el viernes", "el proximo viernes", "this fri"
  m = text.match(/^(?:(next|this|el proximo|proximo|el|este|el siguiente)\s)?([a-z]+)(?:\s(que viene|siguiente))?$/);
  if (m && m[2] && WEEKDAYS[m[2]] !== undefined) {
    const strict = /next|proximo|siguiente/.test(`${m[1] ?? ''} ${m[3] ?? ''}`);
    return nextWeekday(today, WEEKDAYS[m[2]]!, strict);
  }

  // 15/12, 15-12-2026, 15.12.26
  m = text.match(/^(\d{1,2})[/.-](\d{1,2})(?:[/.-](\d{2,4}))?$/);
  if (m) return fromDayMonth(today, Number(m[1]), Number(m[2]) - 1, m[3] ? Number(m[3]) : undefined);

  // 2026-12-15
  m = text.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (m) return fromDayMonth(today, Number(m[3]), Number(m[2]) - 1, Number(m[1]));

  // "15 dec", "15 de diciembre", "15 dec 2026"
  m = text.match(/^(?:el )?(\d{1,2})(?:st|nd|rd|th)? (?:de |of )?([a-z]+)\.?(?: (?:de )?(\d{2,4}))?$/);
  if (m && m[2] && MONTHS[m[2]] !== undefined) return fromDayMonth(today, Number(m[1]), MONTHS[m[2]]!, m[3] ? Number(m[3]) : undefined);

  // "dec 15", "december 15th 2026"
  m = text.match(/^([a-z]+)\.? (\d{1,2})(?:st|nd|rd|th)?,?(?: (\d{2,4}))?$/);
  if (m && m[1] && MONTHS[m[1]] !== undefined) return fromDayMonth(today, Number(m[2]), MONTHS[m[1]]!, m[3] ? Number(m[3]) : undefined);

  // bare day number: "15" → the next 15th
  m = text.match(/^(?:el )?(\d{1,2})$/);
  if (m) {
    const day = Number(m[1]);
    const thisMonth = fromDayMonth(today, day, today.getMonth(), today.getFullYear());
    if (thisMonth && thisMonth >= today) return thisMonth;
    const next = addMonths(today, 1);
    return fromDayMonth(today, day, next.getMonth(), next.getFullYear());
  }

  return null;
};

/** Exact parse: every word has to be spelled out */
const parseExact = (text: string, now: Date): NaturalDateResult | null => {
  const today = startOfDay(now);
  const { time, rest } = extractTime(text);
  // Strip filler words like "by", "on", "due", "para el"
  const cleaned = rest.replace(/^(by|on|due|before|para el|para|antes del|antes de|el dia)\s+/, '').replace(/[,]/g, '').trim();
  // Only a time given ("5pm") → today, or tomorrow if that time already passed
  if (!cleaned && time) {
    const [h = 0, m = 0] = time.split(':').map(Number);
    const passed = now.getHours() * 60 + now.getMinutes() >= h * 60 + m;
    return { date: passed ? addDays(today, 1) : today, time };
  }
  const date = parseDatePart(cleaned, today);
  return date ? { date, time } : null;
};

// ── Guessing ────────────────────────────────────────────────────────────────
// Words the parser understands, most likely first: a half-typed or misspelled word is completed
// to the first one that fits ("tom" → tomorrow, "fr" → friday, "tomorow" → tomorrow).
const VOCAB: string[] = [
  'today', 'tomorrow', 'tonight', 'next', 'this', 'in', 'at', 'by', 'on', 'due', 'before',
  'friday', 'monday', 'tuesday', 'wednesday', 'thursday', 'saturday', 'sunday',
  'week', 'weeks', 'weekend', 'month', 'months', 'day', 'days', 'after', 'of',
  'january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december',
  'hoy', 'manana', 'pasado', 'proximo', 'proxima', 'el', 'la', 'las', 'a', 'en', 'dentro', 'de', 'del', 'para', 'antes',
  'lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado', 'domingo',
  'semana', 'semanas', 'mes', 'meses', 'dia', 'dias', 'que', 'viene', 'siguiente', 'este', 'fin', 'finde', 'esta', 'noche',
  'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre',
  ...Object.keys(WEEKDAYS), ...Object.keys(MONTHS), ...Object.keys(UNITS), 'am', 'pm',
];
const KNOWN = new Set(VOCAB);

const editDistance = (a: string, b: string) => {
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = row[0]!;
    row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const cur = row[j]!;
      row[j] = Math.min(row[j]! + 1, row[j - 1]! + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = cur;
    }
  }
  return row[b.length]!;
};

/** Possible meanings of one word, best first (at most 4) */
const wordOptions = (word: string): string[] => {
  if (KNOWN.has(word) || /\d|[^a-z]/.test(word)) return [word];
  const out: string[] = [];
  const add = (w: string) => { if (!out.includes(w)) out.push(w); };
  // Being typed: complete it (needs 2 letters, "t" alone could be anything)
  if (word.length >= 2) VOCAB.forEach(w => { if (w.startsWith(word)) add(w); });
  // Typos: 1 wrong letter in short words, 2 in long ones. The first letter has to match, so
  // unrelated words aren't read as dates ("banana" is not "manana")
  if (word.length >= 4) {
    const max = word.length >= 7 ? 2 : 1;
    VOCAB
      .filter(w => w[0] === word[0])
      .map(w => ({ w, d: editDistance(word, w) }))
      .filter(x => x.d <= max)
      .sort((x, y) => x.d - y.d)
      .forEach(x => add(x.w));
  }
  return out.length ? out.slice(0, 4) : [word];
};

/**
 * Parses free text like "tomorrow 5pm", "next friday", "in 3 days",
 * "15 dec", "mañana a las 6", "el viernes" into a date (+ optional time).
 * Also guesses while typing or with typos: "tom", "next fr", "in 3 da", "wensday 5p".
 */
export const parseNaturalDate = (input: string, now: Date = new Date()): NaturalDateResult | null => {
  const text = normalize(input);
  if (!text) return null;
  const exact = parseExact(text, now);
  if (exact) return exact;

  // Try the likeliest reading of every word, in order, and keep the first one that parses
  const options = text.split(' ').map(wordOptions);
  let readings: string[][] = [[]];
  for (const opts of options) {
    readings = readings.flatMap(r => opts.map(o => [...r, o])).slice(0, 128);
  }
  for (const words of readings) {
    const guess = parseExact(words.join(' '), now);
    if (guess) return guess;
  }
  // Still typing a trailing word that doesn't fit yet: read what comes before it
  if (options.length > 1) {
    return parseNaturalDate(text.split(' ').slice(0, -1).join(' '), now);
  }
  return null;
};
