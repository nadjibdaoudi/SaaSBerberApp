// Shared booking-hours helpers for the public API.
//
// A shop stores per-weekday opening hours in shops.business_hours:
//   { "0": { "open": "09:00", "close": "19:00", "closed": false }, ... }
// 0 = Sunday ... 6 = Saturday (same as JavaScript's Date#getDay).
//
// Employees may override the shop hours with employees.schedule, using either
// { start, end, available } or { open, close, closed } entries.

const DAY_KEYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
const DAY_NAMES = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

const DEFAULT_DAY = { open: '09:00', close: '19:00', closed: false };

export const DEFAULT_BUSINESS_HOURS = Object.fromEntries(
  DAY_KEYS.map((_, index) => [String(index), { ...DEFAULT_DAY }])
);

export function normalizeTime(value) {
  const match = String(value ?? '').trim().match(/^(\d{1,2}):(\d{2})/);
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (!Number.isFinite(hours) || !Number.isFinite(minutes)) return null;
  if (hours > 23 || minutes > 59) return null;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

export function minutesOf(time) {
  const normalized = normalizeTime(time);
  if (!normalized) return null;
  const [hours, minutes] = normalized.split(':').map(Number);
  return hours * 60 + minutes;
}

export function timeFromMinutes(totalMinutes) {
  const safe = Math.max(0, Math.min(23 * 60 + 59, Math.round(totalMinutes)));
  return `${String(Math.floor(safe / 60)).padStart(2, '0')}:${String(safe % 60).padStart(2, '0')}`;
}

export function dayOfWeek(dateIso) {
  const date = new Date(`${String(dateIso).trim()}T12:00:00Z`);
  if (Number.isNaN(date.getTime())) return null;
  return date.getUTCDay();
}

function aliasesForDay(day) {
  return [String(day), DAY_KEYS[day], DAY_NAMES[day]];
}

function findDayEntry(source, dateIso) {
  const day = dayOfWeek(dateIso);
  if (day === null || !source || typeof source !== 'object' || Array.isArray(source)) {
    return null;
  }

  for (const key of aliasesForDay(day)) {
    if (source[key] != null) return source[key];
  }

  const wanted = new Set(aliasesForDay(day).map((key) => key.toLowerCase()));
  for (const [key, value] of Object.entries(source)) {
    if (wanted.has(String(key).toLowerCase())) return value;
  }

  return null;
}

function readDayEntry(raw, fallback) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return fallback;

  const closed =
    raw.closed === true ||
    raw.available === false ||
    raw.open === false ||
    raw.enabled === false;

  return {
    open: normalizeTime(raw.open ?? raw.start ?? raw.from) ?? fallback.open,
    close: normalizeTime(raw.close ?? raw.end ?? raw.to) ?? fallback.close,
    closed,
  };
}

export function getShopDayHours(shop, dateIso) {
  const entry = findDayEntry(shop?.business_hours, dateIso);
  return readDayEntry(entry, { ...DEFAULT_DAY });
}

export function getEmployeeDayHours(employee, dateIso, shopDay) {
  const entry = findDayEntry(employee?.schedule, dateIso);
  if (entry === null) return shopDay;

  const own = readDayEntry(entry, shopDay);
  if (own.closed) return { ...shopDay, closed: true };

  const shopOpen = minutesOf(shopDay.open);
  const shopClose = minutesOf(shopDay.close);
  const ownOpen = minutesOf(own.open);
  const ownClose = minutesOf(own.close);

  return {
    open: timeFromMinutes(Math.max(shopOpen, ownOpen)),
    close: timeFromMinutes(Math.min(shopClose, ownClose)),
    closed: false,
  };
}

export function generateSlots(open, close, durationMinutes, intervalMinutes) {
  const start = minutesOf(open);
  const end = minutesOf(close);
  const duration = Math.max(1, Number(durationMinutes) || 30);
  const interval = Math.max(5, Number(intervalMinutes) || 15);
  if (start === null || end === null || end <= start) return [];

  // Always walk the shop grid. The caller removes slots that cannot fit the
  // requested service, so a 45-minute service can still start at 09:45 after
  // a 15-minute appointment at 09:30. Stepping by the service duration
  // instead would leave dead gaps in the calendar.
  const step = interval;

  const slots = [];
  for (let cursor = start; cursor + duration <= end; cursor += step) {
    slots.push(timeFromMinutes(cursor));
  }
  return slots;
}

export function intervalsOverlap(startA, durationA, startB, durationB) {
  return startA < startB + durationB && startB < startA + durationA;
}

export function getNowInZone(timezone) {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: timezone || 'UTC',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(new Date());

    const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
    const hour = Number(values.hour) % 24;

    return {
      date: `${values.year}-${values.month}-${values.day}`,
      minutes: hour * 60 + Number(values.minute),
    };
  } catch {
    const now = new Date();
    return {
      date: `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}-${String(now.getUTCDate()).padStart(2, '0')}`,
      minutes: now.getUTCHours() * 60 + now.getUTCMinutes(),
    };
  }
}

export function isPastSlot(dateIso, time, shop) {
  const normalized = normalizeTime(time);
  if (!normalized) return true;
  const now = getNowInZone(shop?.timezone);
  if (dateIso < now.date) return true;
  if (dateIso > now.date) return false;
  return (minutesOf(normalized) ?? 0) <= now.minutes;
}

/**
 * Removes slots that are already in the past for the shop's timezone.
 * Today's grid should only show future times (available or blocked by a real
 * appointment), never rows that look unavailable merely because they passed.
 */
export function filterPastSlots(availability, dateIso, shop) {
  return (Array.isArray(availability) ? availability : []).filter(
    (slot) => slot && !isPastSlot(dateIso, slot.time, shop)
  );
}

export function filterServiceEmployees(employees, service) {
  const list = Array.isArray(employees) ? employees : [];
  const assigned = Array.isArray(service?.employee_ids)
    ? service.employee_ids.filter(Boolean)
    : [];

  if (assigned.length) {
    const allowed = new Set(assigned);
    return list.filter((employee) => allowed.has(employee.id));
  }

  const serviceId = service?.id;
  if (!serviceId) return list;

  return list.filter((employee) => {
    const services = Array.isArray(employee?.service_ids) ? employee.service_ids : [];
    return services.length === 0 || services.includes(serviceId);
  });
}

/**
 * Builds the slot list for one date.
 *
 * Returns:
 *   closed      -> the shop is closed that day
 *   barberOff   -> a specific barber is off that day
 *   timeSlots   -> every generated slot (12h labels)
 *   availability-> [{ time, available }]
 */
export function buildAvailability({
  shop,
  date,
  service,
  employees = [],
  appointments = [],
  barberId = '',
  interval = 15,
}) {
  const shopDay = getShopDayHours(shop, date);

  if (shopDay.closed || (minutesOf(shopDay.close) ?? 0) <= (minutesOf(shopDay.open) ?? 0)) {
    return { closed: true, barberOff: false, timeSlots: [], availability: [] };
  }

  const duration = Math.max(1, Number(service?.duration) || 30);
  const step = Math.max(5, Number(shop?.slot_interval) || Number(interval) || 15);
  const slots = generateSlots(shopDay.open, shopDay.close, duration, step);
  const slotStarts = new Map(slots.map((time) => [time, minutesOf(time)]));

  const candidates = barberId
    ? employees.filter((employee) => employee.id === barberId)
    : employees;

  const available = new Set();

  if (candidates.length === 0 && barberId) {
    // A specific barber was requested but is not part of the candidate list.
    // Never fall back to shop-level availability in that case.
    return {
      closed: false,
      barberOff: true,
      duration,
      open: shopDay.open,
      close: shopDay.close,
      timeSlots: [],
      availability: [],
    };
  }

  if (candidates.length === 0) {
    // No staff configured: fall back to shop-level availability.
    for (const time of slots) {
      if (isPastSlot(date, time, shop)) continue;
      const start = slotStarts.get(time);
      const blocked = appointments.some((appointment) => {
        const otherStart = minutesOf(appointment.time);
        if (otherStart === null) return false;
        return intervalsOverlap(
          start,
          duration,
          otherStart,
          Math.max(1, Number(appointment.duration) || 30)
        );
      });
      if (!blocked) available.add(time);
    }

    return {
      closed: false,
      barberOff: false,
      duration,
      open: shopDay.open,
      close: shopDay.close,
      timeSlots: slots,
      availability: slots.map((time) => ({ time, available: available.has(time) })),
    };
  }

  let anyWorkingDay = false;
  // Slots that fit inside at least one candidate's working day. Slots outside
  // working hours are removed from the grid entirely (they are not bookings);
  // only real appointment conflicts remain visible as unavailable.
  const workingSlots = new Set();

  for (const employee of candidates) {
    const employeeDay = getEmployeeDayHours(employee, date, shopDay);
    if (employeeDay.closed) continue;
    anyWorkingDay = true;

    const employeeStart = minutesOf(employeeDay.open);
    const employeeEnd = minutesOf(employeeDay.close);
    const employeeAppointments = appointments.filter(
      (appointment) =>
        appointment.employee_id === employee.id || !appointment.employee_id
    );

    for (const time of slots) {
      const start = slotStarts.get(time);
      if (start < employeeStart || start + duration > employeeEnd) continue;
      workingSlots.add(time);
      if (isPastSlot(date, time, shop)) continue;

      const blocked = employeeAppointments.some((appointment) => {
        const otherStart = minutesOf(appointment.time);
        if (otherStart === null) return false;
        return intervalsOverlap(
          start,
          duration,
          otherStart,
          Math.max(1, Number(appointment.duration) || 30)
        );
      });

      if (!blocked) available.add(time);
    }
  }

  const visibleSlots = slots.filter((time) => workingSlots.has(time));

  return {
    closed: false,
    barberOff: Boolean(barberId) && !anyWorkingDay,
    duration,
    open: shopDay.open,
    close: shopDay.close,
    timeSlots: visibleSlots,
    availability: visibleSlots.map((time) => ({ time, available: available.has(time) })),
  };
}

/** True when the requested start + duration fit in the employee/shop day. */
export function fitsWorkingDay(shopDay, startTime, durationMinutes) {
  if (shopDay.closed) return false;
  const start = minutesOf(startTime);
  const open = minutesOf(shopDay.open);
  const close = minutesOf(shopDay.close);
  if (start === null || open === null || close === null) return false;
  return start >= open && start + Math.max(1, Number(durationMinutes) || 30) <= close;
}
