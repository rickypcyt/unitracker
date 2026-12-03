/**
 * Timezone utilities for UniTracker calendar
 * Provides timezone detection, conversion, and management functionality
 */

// Common timezone list for the timezone selector
export const COMMON_TIMEZONES = [
  { value: 'UTC', label: 'UTC (Coordinated Universal Time)', offset: 0 },
  { value: 'America/New_York', label: 'Eastern Time (ET)', offset: -5 },
  { value: 'America/Chicago', label: 'Central Time (CT)', offset: -6 },
  { value: 'America/Denver', label: 'Mountain Time (MT)', offset: -7 },
  { value: 'America/Los_Angeles', label: 'Pacific Time (PT)', offset: -8 },
  { value: 'America/Anchorage', label: 'Alaska Time (AKT)', offset: -9 },
  { value: 'Pacific/Honolulu', label: 'Hawaii Time (HT)', offset: -10 },
  { value: 'America/Sao_Paulo', label: 'Brasília Time (BRT)', offset: -3 },
  { value: 'Europe/London', label: 'Greenwich Mean Time (GMT)', offset: 0 },
  { value: 'Europe/Paris', label: 'Central European Time (CET)', offset: 1 },
  { value: 'Europe/Berlin', label: 'Central European Time (CET)', offset: 1 },
  { value: 'Europe/Moscow', label: 'Moscow Time (MSK)', offset: 3 },
  { value: 'Asia/Dubai', label: 'Gulf Standard Time (GST)', offset: 4 },
  { value: 'Asia/Kolkata', label: 'India Standard Time (IST)', offset: 5.5 },
  { value: 'Asia/Shanghai', label: 'China Standard Time (CST)', offset: 8 },
  { value: 'Asia/Tokyo', label: 'Japan Standard Time (JST)', offset: 9 },
  { value: 'Asia/Seoul', label: 'Korea Standard Time (KST)', offset: 9 },
  { value: 'Australia/Sydney', label: 'Australian Eastern Time (AET)', offset: 10 },
  { value: 'Pacific/Auckland', label: 'New Zealand Time (NZT)', offset: 12 },
];

/**
 * Get the user's current timezone
 */
export function getUserTimezone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone;
}

/**
 * Get the user's preferred timezone from localStorage or return system timezone
 */
export function getPreferredTimezone(): string {
  const saved = localStorage.getItem('preferred-timezone');
  if (saved && isValidTimezone(saved)) {
    return saved;
  }
  return getUserTimezone();
}

/**
 * Save the preferred timezone to localStorage
 */
export function setPreferredTimezone(timezone: string): void {
  if (isValidTimezone(timezone)) {
    localStorage.setItem('preferred-timezone', timezone);
  }
}

/**
 * Check if a timezone identifier is valid
 */
function isValidTimezone(timezone: string): boolean {
  try {
    Intl.DateTimeFormat(undefined, { timeZone: timezone });
    return true;
  } catch {
    return false;
  }
}

/**
 * Get timezone offset for a given timezone
 */
function getTimezoneOffset(timezone: string): number {
  try {
    const now = new Date();
    const utcDate = new Date(now.toLocaleString('en-US', { timeZone: 'UTC' }));
    const tzDate = new Date(now.toLocaleString('en-US', { timeZone: timezone }));
    return (tzDate.getTime() - utcDate.getTime()) / (1000 * 60 * 60);
  } catch {
    return 0;
  }
}

/**
 * Get timezone label for display
 */
export function getTimezoneLabel(timezone: string): string {
  const common = COMMON_TIMEZONES.find(tz => tz.value === timezone);
  if (common) return common.label;
  
  try {
    const offset = getTimezoneOffset(timezone);
    const offsetStr = offset >= 0 ? `+${offset}` : `${offset}`;
    return `${timezone} (UTC${offsetStr})`;
  } catch {
    return timezone;
  }
}

/**
 * Filter timezones by search term
 */
export function filterTimezones(searchTerm: string): typeof COMMON_TIMEZONES {
  const term = searchTerm.toLowerCase();
  return COMMON_TIMEZONES.filter(tz => 
    tz.label.toLowerCase().includes(term) || 
    tz.value.toLowerCase().includes(term)
  );
}
