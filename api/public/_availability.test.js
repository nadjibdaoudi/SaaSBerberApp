import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAvailability,
  filterPastSlots,
  generateSlots,
  getEmployeeDayHours,
  getShopDayHours,
  isPastSlot,
} from './_availability.js';

const MONDAY = '2027-01-04';

const shop = {
  timezone: 'UTC',
  slot_interval: 15,
  business_hours: {
    0: { open: '08:00', close: '22:30', closed: false },
    1: { open: '08:00', close: '22:30', closed: false },
    2: { open: '08:00', close: '22:30', closed: false },
    3: { open: '08:00', close: '22:30', closed: false },
    4: { open: '08:00', close: '22:30', closed: false },
    5: { open: '08:00', close: '22:30', closed: false },
    6: { open: '08:00', close: '22:30', closed: false },
  },
};

const service = { id: 'service-1', duration: 15 };

function availableMap(result) {
  return new Map(result.availability.map((slot) => [slot.time, slot.available]));
}

test('generateSlots walks the shop grid instead of stepping by service duration', () => {
  assert.deepEqual(generateSlots('09:00', '10:00', 45, 15), ['09:00', '09:15']);
  assert.deepEqual(generateSlots('09:00', '10:00', 15, 15), [
    '09:00',
    '09:15',
    '09:30',
    '09:45',
  ]);
});

test('a 45-minute service can start right after a 15-minute appointment', () => {
  const result = buildAvailability({
    shop,
    date: MONDAY,
    service: { id: 'service-1', duration: 45 },
    employees: [{ id: 'e1', name: 'A', service_ids: [], schedule: null }],
    appointments: [{ time: '09:30', duration: 15, employee_id: 'e1' }],
    barberId: '',
  });

  const map = availableMap(result);
  assert.equal(map.get('09:00'), false, 'a 09:00-09:45 booking would overlap the 09:30 appointment');
  assert.equal(map.get('09:30'), false);
  assert.equal(map.get('09:45'), true, 'the first real opening after the short booking must be offered');
  assert.equal(map.get('10:30'), true);
});

test('a 15-minute service can start right after a 45-minute appointment', () => {
  const result = buildAvailability({
    shop,
    date: MONDAY,
    service,
    employees: [{ id: 'e1', name: 'A', service_ids: [], schedule: null }],
    appointments: [{ time: '09:30', duration: 45, employee_id: 'e1' }],
    barberId: '',
  });

  const map = availableMap(result);
  assert.equal(map.get('09:15'), true, '09:15-09:30 ends exactly when the booking starts');
  assert.equal(map.get('09:30'), false);
  assert.equal(map.get('09:45'), false, '09:45-10:00 falls inside the booking');
  assert.equal(map.get('10:15'), true);
});

test('an unassigned appointment blocks every named barber', () => {
  const employees = [
    { id: 'e1', name: 'A', service_ids: [], schedule: null },
    { id: 'e2', name: 'B', service_ids: [], schedule: null },
  ];
  const appointments = [{ time: '10:00', duration: 30, employee_id: null }];

  const e1 = availableMap(buildAvailability({ shop, date: MONDAY, service, employees, appointments, barberId: 'e1' }));
  assert.equal(e1.get('10:00'), false);
  assert.equal(e1.get('10:30'), true);

  const any = availableMap(buildAvailability({ shop, date: MONDAY, service, employees, appointments, barberId: '' }));
  assert.equal(any.get('10:00'), false, 'no barber can take a slot reserved without a chair');
});

test('a booking for one barber does not block another barber', () => {
  const employees = [
    { id: 'e1', name: 'A', service_ids: [], schedule: null },
    { id: 'e2', name: 'B', service_ids: [], schedule: null },
  ];
  const appointments = [{ time: '10:00', duration: 30, employee_id: 'e1' }];

  const e2 = availableMap(buildAvailability({ shop, date: MONDAY, service, employees, appointments, barberId: 'e2' }));
  assert.equal(e2.get('10:00'), true);

  const any = availableMap(buildAvailability({ shop, date: MONDAY, service, employees, appointments, barberId: '' }));
  assert.equal(any.get('10:00'), true, 'the second barber still makes the slot bookable');
});

test('employee schedule narrows the shop day', () => {
  const employees = [
    { id: 'e1', name: 'A', service_ids: [], schedule: { 1: { start: '10:00', end: '12:00' } } },
  ];
  const result = buildAvailability({
    shop,
    date: MONDAY,
    service: { id: 'service-1', duration: 30 },
    employees,
    appointments: [],
    barberId: 'e1',
  });
  const map = availableMap(result);
  assert.equal(map.has('09:30'), false, 'slots outside the shift are not shown at all');
  assert.equal(map.get('10:00'), true);
  assert.equal(map.get('11:30'), true);
  assert.equal(map.has('12:00'), false);
});

test('slots outside the barber working hours are hidden, real conflicts stay unavailable', () => {
  const result = buildAvailability({
    shop,
    date: MONDAY,
    service: { id: 'service-1', duration: 30 },
    employees: [{ id: 'e1', name: 'A', service_ids: [], schedule: { 1: { start: '10:00', end: '12:00' } } }],
    appointments: [{ time: '10:30', duration: 30, employee_id: 'e1' }],
    barberId: 'e1',
  });
  const map = availableMap(result);
  assert.equal(result.timeSlots[0], '10:00');
  assert.equal(result.timeSlots[result.timeSlots.length - 1], '11:30');
  assert.equal(map.has('08:00'), false, 'before the shift is not shown as a phantom booking');
  assert.equal(map.has('12:00'), false, 'after the shift is not shown as a phantom booking');
  assert.equal(map.get('10:15'), false, 'overlapping a real appointment stays unavailable');
  assert.equal(map.get('10:30'), false, 'the booked start time stays unavailable');
  assert.equal(map.get('11:00'), true);
});

test('an off-day barber is reported as off instead of showing shop slots', () => {
  const employees = [
    { id: 'e1', name: 'A', service_ids: [], schedule: { 1: { available: false } } },
  ];
  const result = buildAvailability({
    shop,
    date: MONDAY,
    service,
    employees,
    appointments: [],
    barberId: 'e1',
  });
  assert.equal(result.barberOff, true);
  assert.deepEqual(result.availability, []);
});

test('a closed shop returns no availability', () => {
  const closedShop = {
    ...shop,
    business_hours: { ...shop.business_hours, 1: { open: '09:00', close: '19:00', closed: true } },
  };
  const result = buildAvailability({
    shop: closedShop,
    date: MONDAY,
    service,
    employees: [{ id: 'e1', name: 'A', service_ids: [], schedule: null }],
    appointments: [],
    barberId: '',
  });
  assert.equal(result.closed, true);
  assert.deepEqual(result.availability, []);
});

test('missing business_hours keys fall back to safe defaults', () => {
  const day = getShopDayHours({ business_hours: {} }, MONDAY);
  assert.equal(day.closed, false);
  assert.equal(day.open, '09:00');
  assert.equal(day.close, '19:00');
  assert.equal(getEmployeeDayHours({ schedule: null }, MONDAY, day).close, '19:00');
});

test('past slots are rejected and future slots are not', () => {
  assert.equal(isPastSlot('2000-01-01', '10:00', shop), true);
  assert.equal(isPastSlot('2999-01-01', '10:00', shop), false);
});

test('shop-level availability is used only when no staff is configured', () => {
  const result = buildAvailability({
    shop,
    date: MONDAY,
    service,
    employees: [],
    appointments: [{ time: '10:00', duration: 30, employee_id: null }],
    barberId: '',
  });
  const map = availableMap(result);
  assert.equal(map.get('10:00'), false);
  assert.equal(map.get('10:30'), true);
});

test('filterPastSlots hides passed times and keeps real future conflicts', () => {
  const slots = [
    { time: '09:00', available: true },
    { time: '10:00', available: false },
  ];
  assert.deepEqual(filterPastSlots(slots, '2000-01-01', shop), []);
  assert.deepEqual(filterPastSlots(slots, '2999-01-01', shop), slots);
});
