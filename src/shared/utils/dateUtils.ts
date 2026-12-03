import i18n from '@/i18n';

/**
 * Utility functions for date formatting and manipulation
 */

/**
 * Capitalizes the first letter of a string (e.g. localized weekday/month names).
 */
export function capitalizeFirst(str: string): string {
  return str.replace(/\p{L}/u, (c) => c.toUpperCase());
}

/**
 * Gets the current date in local timezone as YYYY-MM-DD string
 * @returns A date string in the format "YYYY-MM-DD"
 */
export function getLocalDateString(date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Parses a date string into a Date object, prioritizing DD/MM/YYYY or DD-MM-YYYY formats.
 */
export function parseDateFromString(dateStr: string): Date | null {
    const trimmed = dateStr.trim();
    if (!trimmed) return null;

    const slashMatch = trimmed.match(/^(\d{1,2})[\/-](\d{1,2})[\/-](\d{2,4})$/);
    if (slashMatch) {
        const day = slashMatch[1];
        const month = slashMatch[2];
        const year = slashMatch[3];
        if (!day || !month || !year) return null;
        const isoDate = `${year.padStart(4, '0')}-${month.padStart(2, '0')}-${day.padStart(2, '0')}T00:00:00`;
        const parsed = new Date(isoDate);
        return isNaN(parsed.getTime()) ? null : parsed;
    }

    const parsed = new Date(trimmed);
    return isNaN(parsed.getTime()) ? null : parsed;
}

/**
 * Formats a date string into 'Mon, Jun 30' format
 * @param dateStr - The date string to format (can be null or undefined)
 * @returns A formatted date string like 'Mon, Jun 30' or empty string if no date provided
 */
/**
 * Gets a human-readable string of time remaining or overdue
 * @param dateStr - The target date string
 * @returns A string like "in 2 days" or "3 days ago"
 */
export function getTimeRemainingString(dateStr: string): string {
    const dateOnly = getDateOnlyString(dateStr);
    if (!dateOnly) return '';
    const [year, month, day] = dateOnly.split('-').map(Number);
    if (!year || !month || !day) return '';
    const target = new Date(year, month - 1, day);
    const now = new Date();
    now.setHours(0, 0, 0, 0);
    const diffTime = target.getTime() - now.getTime();
    const diffDays = Math.round(diffTime / (1000 * 60 * 60 * 24));
    
    if (diffDays === 0) return 'Today';
    if (diffDays === 1) return 'Tomorrow';
    if (diffDays === -1) return 'Yesterday';
    if (diffDays > 0) return `In ${diffDays} days`;
    return `${Math.abs(diffDays)} days ago`;
}

export function formatDateShort(dateStr: string | null | undefined): string {
    if (!dateStr) return "";
    const dateOnly = getDateOnlyString(dateStr);
    if (!dateOnly) return "";
    const [year, month, day] = dateOnly.split('-').map(Number);
    if (!year || !month || !day) return "";
    const date = new Date(year, month - 1, day);
    const weekday = capitalizeFirst(date.toLocaleString(i18n.language, { weekday: 'short' }));
    const monthName = date.toLocaleString(i18n.language, { month: 'short' });
    return `${weekday}, ${monthName} ${day}`;
}

/**
 * Extracts YYYY-MM-DD from a date string without timezone conversion
 */
function getDateOnlyString(dateStr: string): string | null {
    const match = dateStr.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (match) return `${match[1]}-${match[2]}-${match[3]}`;
    const slashMatch = dateStr.match(/^(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})/);
    if (slashMatch && slashMatch[1] && slashMatch[2] && slashMatch[3]) {
        return `${slashMatch[3]}-${slashMatch[2].padStart(2, '0')}-${slashMatch[1].padStart(2, '0')}`;
    }
    return null;
}
