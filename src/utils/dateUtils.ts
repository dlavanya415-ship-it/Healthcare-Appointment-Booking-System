import type { TimezoneOption } from '../types/healthcare';

export const TIMEZONE_OPTIONS: TimezoneOption[] = [
  {
    id: 'America/Los_Angeles',
    label: 'Pacific Time (PT)',
    shortCode: 'PT',
    offsetFromPTMinutes: 0,
  },
  {
    id: 'America/Denver',
    label: 'Mountain Time (MT)',
    shortCode: 'MT',
    offsetFromPTMinutes: 60,
  },
  {
    id: 'America/Chicago',
    label: 'Central Time (CT)',
    shortCode: 'CT',
    offsetFromPTMinutes: 120,
  },
  {
    id: 'America/New_York',
    label: 'Eastern Time (ET)',
    shortCode: 'ET',
    offsetFromPTMinutes: 180,
  },
  {
    id: 'Europe/London',
    label: 'London (GMT)',
    shortCode: 'GMT',
    offsetFromPTMinutes: 480,
  },
  {
    id: 'Asia/Kolkata',
    label: 'India Standard (IST)',
    shortCode: 'IST',
    offsetFromPTMinutes: 810,
  },
];

export function detectDefaultTimezoneId(): string {
  try {
    const resolved = Intl.DateTimeFormat().resolvedOptions().timeZone;
    const match = TIMEZONE_OPTIONS.find((tz) => tz.id === resolved);
    if (match) return match.id;
  } catch {
    // Fallback below
  }
  return 'America/Los_Angeles';
}

export function getTimezoneOption(tzId: string): TimezoneOption {
  return (
    TIMEZONE_OPTIONS.find((tz) => tz.id === tzId) ?? TIMEZONE_OPTIONS[0]
  );
}

export function formatSlotForTimezone(
  time12h: string,
  tzId: string
): { time: string; shortCode: string; dayShiftLabel?: string } {
  const tz = getTimezoneOption(tzId);
  if (tz.offsetFromPTMinutes === 0) {
    return { time: time12h, shortCode: tz.shortCode };
  }

  const match = time12h.trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (!match) return { time: time12h, shortCode: tz.shortCode };

  let hours = Number(match[1]);
  const minutes = Number(match[2]);
  const period = match[3].toUpperCase();
  if (period === 'PM' && hours !== 12) hours += 12;
  if (period === 'AM' && hours === 12) hours = 0;

  let totalMins = hours * 60 + minutes + tz.offsetFromPTMinutes;
  let dayShiftLabel: string | undefined;
  if (totalMins >= 1440) {
    totalMins -= 1440;
    dayShiftLabel = '+1d';
  } else if (totalMins < 0) {
    totalMins += 1440;
    dayShiftLabel = '-1d';
  }

  const outH24 = Math.floor(totalMins / 60);
  const outM = totalMins % 60;
  const outPeriod = outH24 >= 12 ? 'PM' : 'AM';
  const outH12 = outH24 % 12 === 0 ? 12 : outH24 % 12;

  return {
    time: `${String(outH12).padStart(2, '0')}:${String(outM).padStart(2, '0')} ${outPeriod}`,
    shortCode: tz.shortCode,
    dayShiftLabel,
  };
}

export function getRelativeDateISO(offsetDays: number): string {
  const date = new Date();
  date.setHours(12, 0, 0, 0);
  date.setDate(date.getDate() + offsetDays);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getTodayISO(): string {
  return getRelativeDateISO(0);
}

export interface DayOption {
  iso: string;
  dayName: string;
  shortDate: string;
  isToday: boolean;
  isTomorrow: boolean;
}

export function getUpcomingDays(count = 7): DayOption[] {
  const days: DayOption[] = [];
  for (let i = 0; i < count; i++) {
    const iso = getRelativeDateISO(i);
    const d = parseISODate(iso);
    const dayName =
      i === 0
        ? 'Today'
        : i === 1
          ? 'Tomorrow'
          : d.toLocaleDateString('en-US', { weekday: 'short' });
    const shortDate = d.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
    });
    days.push({
      iso,
      dayName,
      shortDate,
      isToday: i === 0,
      isTomorrow: i === 1,
    });
  }
  return days;
}

export function parseISODate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 12, 0, 0);
}

export function formatReadableDate(iso: string): string {
  const today = getTodayISO();
  const tomorrow = getRelativeDateISO(1);
  if (iso === today) {
    const d = parseISODate(iso);
    return `Today, ${d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`;
  }
  if (iso === tomorrow) {
    const d = parseISODate(iso);
    return `Tomorrow, ${d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`;
  }
  const d = parseISODate(iso);
  return d.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function sortTimeSlots(slots: string[]): string[] {
  const toMinutes = (timeStr: string): number => {
    const match = timeStr.trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
    if (!match) return 0;
    let hours = Number(match[1]);
    const minutes = Number(match[2]);
    const period = match[3].toUpperCase();
    if (period === 'PM' && hours !== 12) hours += 12;
    if (period === 'AM' && hours === 12) hours = 0;
    return hours * 60 + minutes;
  };
  return [...new Set(slots)].sort((a, b) => toMinutes(a) - toMinutes(b));
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim());
}

export function isValidPhone(phone: string): boolean {
  const digits = phone.replace(/\D/g, '');
  return digits.length >= 10 && digits.length <= 15;
}

export function generateReferenceId(): string {
  const num = Math.floor(10000 + Math.random() * 90000);
  return `MC-${num}`;
}

export function getVirtualMeetingLink(referenceId: string): string {
  return `https://meet.mediconnect.health/room/${referenceId}`;
}

export function generateTokenNumber(mode: 'In-Clinic' | 'Telehealth'): string {
  const prefix = mode === 'Telehealth' ? 'V' : 'T';
  const num = Math.floor(10 + Math.random() * 89);
  return `${prefix}-${num}`;
}

export function calculateDistanceKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
}

export function formatDistanceLabel(km: number): string {
  if (km < 1) return `${Math.round(km * 1000)} m away`;
  if (km > 99) return `${Math.round(km)} km away`;
  return `${km.toFixed(1)} km away`;
}

export function getDirectionsUrl(address: string, lat: number, lng: number): string {
  const query = encodeURIComponent(`${address} (${lat},${lng})`);
  return `https://www.google.com/maps/dir/?api=1&destination=${query}`;
}

export function downloadICSReminder(params: {
  title: string;
  description: string;
  location: string;
  dateISO: string;
  time12h: string;
}) {
  const match = params.time12h.trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  let hours = 9;
  let minutes = 0;
  if (match) {
    hours = Number(match[1]);
    minutes = Number(match[2]);
    const period = match[3].toUpperCase();
    if (period === 'PM' && hours !== 12) hours += 12;
    if (period === 'AM' && hours === 12) hours = 0;
  }

  const [y, m, d] = params.dateISO.split('-').map(Number);
  const start = new Date(y, (m || 1) - 1, d || 1, hours, minutes, 0);
  const end = new Date(start.getTime() + 30 * 60000);

  const fmt = (dt: Date) =>
    `${dt.getFullYear()}${String(dt.getMonth() + 1).padStart(2, '0')}${String(dt.getDate()).padStart(2, '0')}T${String(dt.getHours()).padStart(2, '0')}${String(dt.getMinutes()).padStart(2, '0')}00`;

  const ics = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//MediConnect//Appointment//EN',
    'BEGIN:VEVENT',
    `DTSTART:${fmt(start)}`,
    `DTEND:${fmt(end)}`,
    `SUMMARY:${params.title}`,
    `DESCRIPTION:${params.description.replace(/\n/g, '\\n')}`,
    `LOCATION:${params.location}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');

  const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `mediconnect-${params.dateISO}.ics`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export interface ClinicOpenStatus {
  isOpen: boolean;
  is24Hours: boolean;
  statusLabel: string;
}

export function getClinicOpenStatus(hours: string): ClinicOpenStatus {
  const lower = hours.toLowerCase();
  if (lower.includes('24 hours') || lower.includes('24/7')) {
    return {
      isOpen: true,
      is24Hours: true,
      statusLabel: 'Open 24 Hours',
    };
  }

  const timeMatches = hours.match(/(\d{1,2}:\d{2}\s*(?:AM|PM))/gi);
  if (timeMatches && timeMatches.length >= 2) {
    const parseMins = (str: string): number => {
      const m = str.trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
      if (!m) return 0;
      let h = Number(m[1]);
      const min = Number(m[2]);
      const p = m[3].toUpperCase();
      if (p === 'PM' && h !== 12) h += 12;
      if (p === 'AM' && h === 12) h = 0;
      return h * 60 + min;
    };

    const openMins = parseMins(timeMatches[0]);
    const closeMins = parseMins(timeMatches[1]);
    const now = new Date();
    const day = now.getDay(); // 0 = Sun
    const nowMins = now.getHours() * 60 + now.getMinutes();

    const closedSunday = lower.includes('mon–sat') && day === 0;
    const closedWeekend = lower.includes('mon–fri') && (day === 0 || day === 6);

    if (closedSunday || closedWeekend) {
      return {
        isOpen: false,
        is24Hours: false,
        statusLabel: `Closed today · Opens ${timeMatches[0]}`,
      };
    }

    if (nowMins >= openMins && nowMins < closeMins) {
      return {
        isOpen: true,
        is24Hours: false,
        statusLabel: `Open Now · Closes ${timeMatches[1]}`,
      };
    }

    return {
      isOpen: false,
      is24Hours: false,
      statusLabel:
        nowMins < openMins
          ? `Closed · Opens ${timeMatches[0]}`
          : `Closed · Opens ${timeMatches[0]} tomorrow`,
    };
  }

  return {
    isOpen: true,
    is24Hours: false,
    statusLabel: hours,
  };
}

