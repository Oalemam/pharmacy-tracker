import { format, formatDistanceToNow, differenceInHours, isAfter, subDays } from 'date-fns';

export function formatDate(dateStr) {
  if (!dateStr) return '';
  return format(new Date(dateStr), 'MMM d, yyyy');
}

export function formatDateTime(dateStr) {
  if (!dateStr) return '';
  return format(new Date(dateStr), 'MMM d, yyyy · h:mm a');
}

export function formatTime(dateStr) {
  if (!dateStr) return '';
  return format(new Date(dateStr), 'h:mm a');
}

export function isOlderThan48Hours(dateStr) {
  if (!dateStr) return false;
  return differenceInHours(new Date(), new Date(dateStr)) > 48;
}

export function isBetween36And48Hours(dateStr) {
  if (!dateStr) return false;
  const hours = differenceInHours(new Date(), new Date(dateStr));
  return hours >= 36 && hours <= 48;
}

export function isWithinDays(dateStr, days) {
  if (!dateStr) return false;
  const cutoff = subDays(new Date(), days);
  return isAfter(new Date(dateStr), cutoff);
}

export function getRowColorClass(updatedAt) {
  if (!updatedAt) return '';
  if (isOlderThan48Hours(updatedAt)) {
    return 'border-l-4 border-rose-500 bg-rose-50/40 dark:bg-rose-950/20';
  }
  if (isBetween36And48Hours(updatedAt)) {
    return 'border-l-4 border-amber-500 bg-amber-50/40 dark:bg-amber-950/20';
  }
  return '';
}

export function todayDateString() {
  return format(new Date(), 'yyyy-MM-dd');
}

export function thirtyDaysAgoString() {
  return format(subDays(new Date(), 30), 'yyyy-MM-dd');
}
