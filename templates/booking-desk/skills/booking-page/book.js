// Copied as it is: SKILL.md names this file's sha256, so a change here changes it there too.
// The booking form: native selects (a phone's own pickers, and what NoClick's form check fills), filled from
// /api/config, which holds every open day's free times for each service, so the time list fills at once.
const form = document.querySelector('#book');
const service = form.elements.service, day = form.elements.day, time = form.elements.time;
const status = document.querySelector('#status');
const button = form.querySelector('button[type=submit]');
let days = [];

function options(select, prompt, list) {
  select.replaceChildren(new Option(prompt, ''), ...list.map(([value, label]) => new Option(label, value)));
}

function fillTimes() {
  const picked = days.find((d) => d.day === day.value);
  const list = picked && service.value ? picked.times[service.value] || [] : [];
  const prompt = !service.value || !day.value ? 'Pick a service and a day first'
    : list.length ? 'Pick a time' : 'No free times that day';
  options(time, prompt, list.map((t) => [t.time, t.label]));
}

async function load() {
  const config = await (await fetch('/api/config')).json();
  days = config.days;
  const keep = { service: service.value, day: day.value };
  options(service, 'Pick a service', config.services.map((s) => [s.id, s.label]));
  options(day, 'Pick a day', days.map((d) => [d.day, d.label]));
  service.value = keep.service; day.value = keep.day;
  fillTimes();
}

service.addEventListener('change', fillTimes);
day.addEventListener('change', fillTimes);

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!form.reportValidity()) return;
  button.disabled = true;
  status.textContent = 'Booking…';
  try {
    const r = await fetch('/api/bookings', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify(Object.fromEntries(new FormData(form))),
    });
    const data = await r.json();
    if (r.ok && data.ok) {
      form.reset();
      status.textContent = data.booking
        ? `You're booked: ${data.booking.service}, ${data.booking.when}. See you then.` : 'Thanks, we got it.';
    } else {
      status.textContent = data.error || 'That didn’t go through. Please try again.';
    }
  } catch {
    status.textContent = 'That didn’t go through. Please check your connection and try again.';
  }
  button.disabled = false;
  await load();
});

load();
