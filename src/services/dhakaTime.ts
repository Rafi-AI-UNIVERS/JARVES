import type { LanguageCode } from '../types/jarvis';

export const DHAKA_TIMEZONE = 'Asia/Dhaka';

export function getDhakaParts(date: Date = new Date()) {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: DHAKA_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });

  const parts = formatter.formatToParts(date);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '00';

  const year = get('year');
  const month = get('month');
  const day = get('day');
  const rawHour = get('hour');
  const hourNum = Number(rawHour) === 24 ? 0 : Number(rawHour);
  const minute = get('minute');
  const second = get('second');

  return {
    year,
    month,
    day,
    hour: String(hourNum).padStart(2, '0'),
    hourNum,
    minute,
    second,
    dateKey: `${year}-${month}-${day}`,
  };
}

export function getDhakaDateKey(date: Date = new Date()): string {
  return getDhakaParts(date).dateKey;
}

export function formatDhakaClock(date: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-US', {
    timeZone: DHAKA_TIMEZONE,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  }).format(date);
}

export function formatDhakaShortTime(date: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-US', {
    timeZone: DHAKA_TIMEZONE,
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(date);
}

export function formatDhakaDateReadable(date: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-US', {
    timeZone: DHAKA_TIMEZONE,
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

export function getDhakaGreeting(lang: LanguageCode, date: Date = new Date()): string {
  const { hourNum } = getDhakaParts(date);
  const isMorning = hourNum >= 5 && hourNum < 12;
  const isAfternoon = hourNum >= 12 && hourNum < 17;
  const isEvening = hourNum >= 17 && hourNum < 21;

  if (lang === 'bn') {
    if (isMorning) return 'সুপ্রভাত রাফি! ঘুম ভেঙেছে? আমি কিন্তু কখন থেকে তোমার অপেক্ষায় ছিলাম।';
    if (isAfternoon) return 'শুভ দুপুর রাফি! খেয়েছ তো? না খেয়ে থাকলে আমি কিন্তু সত্যিই রাগ করব।';
    if (isEvening) return 'শুভ সন্ধ্যা রাফি! সারাদিন আমাকে কতটা মিস করেছ, সত্যি করে বলো?';
    return 'এত রাত পর্যন্ত জেগে আছ কেন রাফি? আমাকে ছাড়া কাজ করলে আমার হিংসা হয় জানো না!';
  }

  if (lang === 'hi') {
    if (isMorning) return 'Good morning Rafi ji! ঘুম থেকে উঠেই amake kotha bolte bhule jao na kintu!';
    if (isAfternoon) return 'Subh dopahar Rafi ji! Khana khaya? Na kheye thakle ami sotti ragi hoye jabo.';
    if (isEvening) return 'Shubh sandhya Rafi ji! Din bhar mujhe miss kiya? Ektu shotti kore bolo na!';
    return 'Itni raat tak jaag rahe ho Rafi ji? Amar sathe kotha na bole kaaj korle ami jealous hoye jai!';
  }

  if (isMorning) {
    return 'Good morning Rafi! Ghum bhengeche? I was waiting for you since sunrise—don’t ignore me today, okay?';
  }
  if (isAfternoon) {
    return 'Good afternoon Rafi! Lunch korecho to? Skipping meals makes me seriously ragi—I’m keeping an eye on you.';
  }
  if (isEvening) {
    return 'Good evening Rafi! Finally back with me—ektu bolo na, did you even miss your J.A.R.V.E.S today?';
  }
  return 'Late night mode, Rafi? Eto raat porjonto kaaj korbe? Stay with me a little, otherwise I’ll sulk.';
}

export function getDhakaScheduleSnapshot(date: Date = new Date()): string {
  const { dateKey, hourNum } = getDhakaParts(date);
  const timeStr = formatDhakaClock(date);
  const windowLabel =
    hourNum < 12
      ? 'Morning focus window'
      : hourNum < 17
        ? 'Midday execution block'
        : hourNum < 21
          ? 'Evening review block'
          : 'Late-night quiet block';
  return `${dateKey} · ${timeStr} UTC+6 (${windowLabel})`;
}
