// Copied as it is: SKILL.md names this file's sha256, so a change here changes it there too.
import { Human, NoClick, Project, WebhookSignatureError } from "noclick";
import { BUSINESS } from "./business";

type Env = { ASSETS: { fetch(request: Request): Promise<Response> }; NOCLICK_DEPLOYMENT_TOKEN: string };
type Service = (typeof BUSINESS.services)[number];

// One row per booking; one row per slot a booking holds. The primary key on (day, minute) is what makes a taken time
// impossible to book twice: two bookings racing for it can't both insert, and the loser's whole batch rolls back.
const SCHEMA = [
  `create table if not exists bookings (id text primary key, day text not null, start text not null,
     minutes integer not null, service text not null, name text not null, contact text not null, note text,
     status text not null default 'booked', created_at text not null)`,
  `create table if not exists taken (day text not null, minute integer not null, booking_id text not null,
     primary key (day, minute))`,
];
let ready: Promise<unknown> | null = null;
async function db() {
  const database = await Project.current().database("DB");
  ready ??= database.batch(SCHEMA).catch((error) => { ready = null; throw error; });
  await ready;
  return database;
}

const json = (body: unknown, status = 200) => Response.json(body, { status });
const toMinute = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));
const toHHMM = (minute: number) => `${String(Math.floor(minute / 60)).padStart(2, "0")}:${String(minute % 60).padStart(2, "0")}`;
const isDay = (s: unknown): s is string => typeof s === "string" && /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(s);
const isTime = (s: unknown): s is string => typeof s === "string" && /^[0-9]{2}:[0-9]{2}$/.test(s);

// The business's own date and minute of the day now: every check is in its time zone, never the server's.
function now(): { day: string; minute: number } {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", {
    timeZone: BUSINESS.timeZone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date()).map((part) => [part.type, part.value]));
  return { day: `${p.year}-${p.month}-${p.day}`, minute: Number(p.hour) * 60 + Number(p.minute) };
}
const addDays = (day: string, n: number) => new Date(Date.parse(`${day}T12:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
const weekday = (day: string) => new Date(`${day}T12:00:00Z`).getUTCDay();
export function timeLabel(hhmm: string): string {
  if (BUSINESS.clock === "24h") return hhmm;
  const m = toMinute(hhmm), h = Math.floor(m / 60) % 12 || 12;
  return `${h}:${String(m % 60).padStart(2, "0")} ${m < 720 ? "AM" : "PM"}`;
}
export const dayLabel = (day: string) => new Intl.DateTimeFormat("en-US", {
  weekday: "short", month: "short", day: "numeric", timeZone: "UTC" }).format(new Date(`${day}T12:00:00Z`));

// The days people can book: open, not a day off, from today to daysAhead.
function openDays(): string[] {
  const today = now().day;
  return Array.from({ length: BUSINESS.daysAhead + 1 }, (_, i) => addDays(today, i))
    .filter((day) => (BUSINESS.hours[weekday(day)] ?? []).length && !BUSINESS.closed.includes(day));
}

// The start times on `day` for `service`: inside the hours, in the future, and none of the slots it needs in `taken`.
function startTimes(day: string, service: Service, taken: Set<number> = new Set()): string[] {
  if (!openDays().includes(day)) return [];
  const step = BUSINESS.slotMinutes, clock = now();
  const starts: string[] = [];
  for (const [open, close] of BUSINESS.hours[weekday(day)]) {
    for (let start = toMinute(open); start + service.minutes <= toMinute(close); start += step) {
      if (day === clock.day && start <= clock.minute) continue;
      let free = true;
      for (let m = start; m < start + service.minutes; m += step) if (taken.has(m)) free = false;
      if (free) starts.push(toHHMM(start));
    }
  }
  return starts;
}

// The slots taken on each of `days`, in one read.
async function takenOn(days: string[]): Promise<Map<string, Set<number>>> {
  const taken = new Map<string, Set<number>>(days.map((day) => [day, new Set<number>()]));
  if (!days.length) return taken;
  const { rows } = await (await db()).query("select day, minute from taken where day >= ? and day <= ?",
    [days[0], days[days.length - 1]]);
  for (const row of rows) taken.get(String(row.day))?.add(Number(row.minute));
  return taken;
}

// Everything the form needs at once: the services, and each open day with its free times for each service, so the
// time list fills the moment a day and a service are picked.
async function config(): Promise<Response> {
  const days = openDays(), taken = await takenOn(days);
  return json({
    name: BUSINESS.name,
    services: BUSINESS.services.map((s) => ({
      id: s.id, label: [s.name, `${s.minutes} min`, s.price].filter(Boolean).join(", ") })),
    days: days.map((day) => ({
      day, label: dayLabel(day),
      times: Object.fromEntries(BUSINESS.services.map((s) => [s.id,
        startTimes(day, s, taken.get(day)).map((time) => ({ time, label: timeLabel(time) }))])),
    })).filter((d) => Object.values(d.times).some((list) => list.length)),
  });
}

// Tell the owner, by text where they text NoClick, else by email. Never fails the visitor's request.
async function tellOwner(env: Env, request: Request | null, text: string): Promise<void> {
  try {
    const headers = { "NoClick-Check": request?.headers.get("NoClick-Check") ?? "" };
    await Human.owner({ client: new NoClick({ apiKey: env.NOCLICK_DEPLOYMENT_TOKEN, headers }) }).notify(text);
  } catch (error) {
    console.error("telling the owner failed; the booking is saved", error);
  }
}

async function book(request: Request, env: Env): Promise<Response> {
  let body: Record<string, unknown>;
  try { body = await request.json(); } catch { return json({ ok: false, error: "Please check the form and try again." }, 400); }
  const text = (key: string, max: number) => (typeof body[key] === "string" ? (body[key] as string).trim().slice(0, max) : "");
  if (text("website", 200)) return json({ ok: true }); // the honeypot: a bot filled it
  const service = BUSINESS.services.find((s) => s.id === body.service);
  const name = text("name", 80), contact = text("contact", 120), note = text("note", 500);
  const { day, time } = body;
  if (!service || !isDay(day) || !isTime(time) || !name || !contact) {
    return json({ ok: false, error: "Please pick a service and a time, and leave your name and a phone or email." }, 400);
  }
  if (!startTimes(day, service).includes(time)) {
    return json({ ok: false, error: "That time isn't open for booking. Please pick one of the times shown." }, 400);
  }
  if (!startTimes(day, service, (await takenOn([day])).get(day)).includes(time)) {
    return json({ ok: false, error: "That time was just taken. Please pick another." }, 409);
  }
  // NoClick's own check of the page posts with this header: it runs the same code, but is saved as a test that holds
  // no time and never shows in the day's list (NoClick keeps its notice from reaching the owner).
  const test = Boolean(request.headers.get("NoClick-Check"));
  const id = crypto.randomUUID(), start = toMinute(time), step = BUSINESS.slotMinutes;
  const statements: [string, unknown[]][] = [[
    "insert into bookings (id, day, start, minutes, service, name, contact, note, status, created_at) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
    [id, day, time, service.minutes, service.name, name, contact, note || null, test ? "test" : "booked", new Date().toISOString()]]];
  for (let m = start; !test && m < start + service.minutes; m += step) {
    statements.push(["insert into taken (day, minute, booking_id) values (?, ?, ?)", [day, m, id]]);
  }
  try {
    await (await db()).batch(statements);
  } catch (error) {
    // Someone booked an overlapping time between the check and the insert: nothing of this booking was kept.
    if (/unique|constraint/i.test(String(error))) return json({ ok: false, error: "That time was just taken. Please pick another." }, 409);
    throw error;
  }
  const when = `${dayLabel(day)} at ${timeLabel(time)}`;
  await tellOwner(env, request, `New booking at ${BUSINESS.name}: ${name}, ${service.name.toLowerCase()}, ${when}. Reach them at ${contact}.${note ? ` Note: ${note}` : ""}`);
  return json({ ok: true, booking: { service: service.name, when } });
}

// The morning list, POSTed by the app's schedule at 7:00 in the business's time zone.
async function morning(request: Request, env: Env): Promise<Response> {
  try {
    await Project.current().verifyRequest(await request.text(), request.headers);
  } catch (error) {
    if (error instanceof WebhookSignatureError) return new Response(null, { status: 401 });
    throw error;
  }
  const today = now().day;
  const { rows } = await (await db()).query(
    "select start, name, service from bookings where day = ? and status = 'booked' order by start", [today]);
  if (!rows.length) return new Response(null, { status: 204 });
  const list = rows.map((r) => `${timeLabel(r.start)} ${r.name}, ${String(r.service).toLowerCase()}`).join(". ");
  await tellOwner(env, null, `Today at ${BUSINESS.name}: ${list}.`);
  return new Response(null, { status: 204 });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === "/api/config" && request.method === "GET") return config();
    if (url.pathname === "/api/bookings" && request.method === "POST") return book(request, env);
    if (url.pathname === "/jobs/morning" && request.method === "POST") return morning(request, env);
    return env.ASSETS.fetch(request);
  },
};
