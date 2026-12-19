---
name: booking-page
description: Build, change and look after a small business's booking page, where a taken time can't be booked twice and each booking reaches the owner. Use for every build, every change to it and every question about its bookings.
---

# Booking page

A booking page does four things, and each one is already proven in the files beside this one:

- people pick a service, a day it's open and a free start time, and leave a name and a phone or email;
- a time someone has taken can never be booked twice, even when two people press at the same moment;
- the owner hears about each booking the moment it's made, and gets the day's list at 7:00 in the morning, the
  business's own time;
- every time on the page, in the confirmation and in each notice is the business's local time, said as people say it
  (Sat, Dec 19 at 4:00 PM).

Read the four files before you write anything: `skill__read` with `path` set to `worker.ts`, `business.ts`, `book.js`
and `form.html`. Start from them; don't write your own booking logic or your own form.

## Build it

1. A database named after the app (`maple-barbers-bookings`), bound to the app as `DB`.
2. The repo holds:
   - `server/worker.ts`: `worker.ts` as it is;
   - `server/business.ts`: `business.ts` with the owner's details. `timeZone` is the IANA zone of the business's
     city (Toronto is `America/Toronto`). `clock` is `12h` unless they write times as 14:00. Each service has an
     `id`, `name`, `minutes` and `price`, as they gave them; `hours` is by weekday, 0 for Sunday; `closed` lists
     days off as `YYYY-MM-DD`;
   - `public/book.js`: `book.js` as it is. It fills the form from `/api/config` (every open day's free times for
     each service, so the time list fills the moment a day and a service are picked) and posts to `/api/bookings`;
   - `public/index.html`: the page, in the business's own look (`skill:design-a-site`), holding the form from
     `form.html` with its ids, names and attributes unchanged. Keep the form's three native `select`s: they're a
     phone's own pickers, and NoClick's check of the page can fill them, where it can't press buttons made to look
     like choices. Style them as you like. Above the form: what the business is, in a line; each service with its
     length and price; the hours; the address with a map link when they gave one. Load `book.js` with
     `<script type="module">`;
   - `public/styles.css`, `public/404.html` in the same look;
   - `wrangler.jsonc`: `{"name": "<app>", "main": "server/worker.ts", "compatibility_date": "2025-10-01",
     "compatibility_flags": ["nodejs_compat"], "assets": {"directory": "public", "binding": "ASSETS",
     "not_found_handling": "404-page"}}`;
   - `package.json`: `{"dependencies": {"noclick": "^0.2.10"}}`.
3. Deploy to production. Then add the morning list: `POST /v1/projects/{id}/schedules` with
   `{"name": "morning-list", "cron": "0 7 * * *", "tz": "<the business's zone>", "path": "/jobs/morning"}`.
   Calling it again with the same name changes it, so a new zone means calling it again.
4. Check it live with NoClick's deployment check, forms submitted (`submit_forms: true`): it fills the form and books
   as a visitor would. Its booking carries the `NoClick-Check` header, so it's saved as a test: it holds no time,
   never shows in the day's list, and its notice reaches nobody. Only once that passes, tell the owner it's live.

## The tables

- `bookings`: `id`, `day` (`YYYY-MM-DD`), `start` (`HH:MM`), `minutes`, `service`, `name`, `contact`, `note`,
  `status` (`booked`, `cancelled` or `test`), `created_at`.
- `taken`: one row per 15-minute slot a booking holds, `(day, minute)` as its primary key, with its `booking_id`.
  This is what refuses a second booking of the same time. Change `bookings` and `taken` together, in one call.

## Answer from the bookings

Read with `POST /v1/databases/{id}/query`. Count only `status = 'booked'`:

```sql
select start, name, service, contact from bookings where day = ? and status = 'booked' order by start
```

Say a day's bookings in time order, one per line or run together: "Saturday: 10:00 Sam Ortiz, haircut. 2:00 Ana
Ruiz, haircut." Times as people say them, in the business's time zone. Today and tomorrow are the business's, not
yours: work them out in its zone.

## Move or cancel one

Always in one call with `statements`, so it all happens or none of it does. A move onto a time someone holds fails
on the `taken` key and changes nothing: then say who has that time and offer the nearest free ones.

Move (one `insert into taken` per 15 minutes of the service):

```json
{"statements": [
  {"sql": "delete from taken where booking_id = ?", "params": ["<id>"]},
  {"sql": "insert into taken (day, minute, booking_id) values (?, ?, ?)", "params": ["2026-12-19", 870, "<id>"]},
  {"sql": "update bookings set day = ?, start = ? where id = ?", "params": ["2026-12-19", "14:30", "<id>"]}
]}
```

`minute` counts from midnight: 14:30 is 870. Cancel: delete its `taken` rows and set its `status` to `cancelled`.

Neither tells the client: say that the owner should let them know, unless the owner says they already did.

## Change the page

- Services, prices, hours, days off, time zone: change `server/business.ts`, commit and deploy. A day off added where
  bookings already stand: list them for the owner and ask whether to cancel them; never cancel unasked.
- A new zone: change `timeZone`, deploy, and call the schedule again with the new `tz`.
- The look or the words: `public/`, as `skill:design-a-site` says.

Never change `worker.ts`'s booking logic, the `taken` table or its key.
