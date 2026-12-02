const argentinaClock = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'America/Argentina/Buenos_Aires',
  weekday: 'short',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23'
});
const weekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const timeRange = /^(\d{1,2}):(\d{2})\s*(?:a|[-–—])\s*(\d{1,2}):(\d{2})$/i;

export function parseHours(value) {
  const text = value?.trim();
  if (!text) return null;
  if (/^cerrad[oa]$/i.test(text)) return [];
  if (/^(?:abierto\s+)?24\s*(?:h|horas)$/i.test(text)) return [[0, 1440]];

  const ranges = [];
  for (const part of text.split(/[,;/]/)) {
    const match = part.trim().match(timeRange);
    if (!match) return null;
    const [startHour, startMinute, endHour, endMinute] = match.slice(1).map(Number);
    if (startHour > 23 || startMinute > 59 || endHour > 24 || endMinute > 59 || (endHour === 24 && endMinute !== 0)) return null;
    const start = startHour * 60 + startMinute;
    const end = endHour * 60 + endMinute;
    if (start === end) return null;
    ranges.push([start, end]);
  }
  return ranges;
}

export function getCommercialHours(schedule, date = new Date()) {
  const parts = Object.fromEntries(argentinaClock.formatToParts(date).map(({ type, value }) => [type, value]));
  const today = weekdays.indexOf(parts.weekday);
  const minute = Number(parts.hour) * 60 + Number(parts.minute);
  const previous = (today + 6) % 7;
  const todayRanges = parseHours(schedule[today]) ?? [];
  const previousRanges = parseHours(schedule[previous]) ?? [];
  const open = todayRanges.some(([start, end]) => minute >= start && (end < start || minute < end))
    || previousRanges.some(([start, end]) => end < start && minute < end);
  return { open, visibleDays: [today, (today + 1) % 7, (today + 2) % 7] };
}
