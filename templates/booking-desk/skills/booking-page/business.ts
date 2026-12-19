// What the page offers. Change this file (and deploy) to change services, prices, hours or days off.
export const BUSINESS = {
  name: "Maple Barbers",
  timeZone: "America/Toronto", // IANA zone where the business is: every time on the page is local to it
  clock: "12h" as "12h" | "24h",
  slotMinutes: 15, // start times are on this grid; every service's minutes are a multiple of it
  daysAhead: 30, // how far ahead people can book
  services: [
    { id: "haircut", name: "Haircut", minutes: 30, price: "$35" },
    { id: "beard-trim", name: "Beard trim", minutes: 15, price: "$15" },
  ],
  // By weekday (0 Sunday ... 6 Saturday): open ranges, local "HH:MM". A missing day is closed.
  hours: {
    2: [["10:00", "18:00"]],
    3: [["10:00", "18:00"]],
    4: [["10:00", "18:00"]],
    5: [["10:00", "18:00"]],
    6: [["10:00", "18:00"]],
  } as Record<number, [string, string][]>,
  closed: [] as string[], // days off, "YYYY-MM-DD"
};
