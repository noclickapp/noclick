// How a channel says when: the local day a message falls on, the label of a day's divider, a message's time on the
// reader's clock, and the window inside which one author's messages share a header. With nothing of a page, for a
// native app's timeline too.

/** Consecutive messages from one author inside this window share a header. */
export const GROUP_WINDOW_MS = 5 * 60 * 1000;

const pad = (n: number) => String(n).padStart(2, '0');

/** The local calendar day a moment falls on, as YYYY-MM-DD. */
export function localDay(iso: string): string {
    const d = new Date(iso);
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** A day's label as the timeline's pill says it: Today, Yesterday, else the weekday and date (with the year, outside
 *  this one). */
export function dayLabel(day: string, today: string): string {
    if (day === today) return 'Today';
    // Local noon and local fields: an ISO round trip shifts the date east of UTC.
    const d = new Date(`${today}T12:00:00`);
    d.setDate(d.getDate() - 1);
    if (day === localDay(d.toISOString())) return 'Yesterday';
    const date = new Date(`${day}T12:00:00`);
    const thisYear = date.getFullYear() === new Date(`${today}T12:00:00`).getFullYear();
    return date.toLocaleDateString('en-US', thisYear ? { weekday: 'long', month: 'short', day: 'numeric' } : { month: 'short', day: 'numeric', year: 'numeric' });
}

/** A message's time as Slack writes it: the reader's own clock ("9:24 AM"). */
export function timeLabel(iso: string): string {
    return new Date(iso).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
}

/** The same clock with no AM or PM ("9:29", "21:29"), short enough for the gutter beside a grouped message. */
export function clockLabel(iso: string, locale?: string): string {
    const parts = new Intl.DateTimeFormat(locale, { hour: 'numeric', minute: '2-digit' }).formatToParts(new Date(iso));
    const from = parts.findIndex((p) => p.type === 'hour');
    const to = parts.findIndex((p) => p.type === 'minute');
    return parts
        .slice(from, to + 1)
        .map((p) => p.value)
        .join('');
}
