import { cors, getAdminClient, getShopSlug, json, readJson, resolveShop, to24h } from './_supabase.js';
import {
  filterServiceEmployees,
  fitsWorkingDay,
  getEmployeeDayHours,
  getShopDayHours,
  intervalsOverlap,
  isPastSlot,
  minutesOf,
  normalizeTime,
} from './_availability.js';
import {
  clean,
  hashToken,
  isOnSlotGrid,
  isOverlapError,
  isSafeText,
  isValidEmail,
  isValidPhone,
  referenceFor,
} from './_rules.js';

function appointmentBlocks(appointments, employeeId, time, duration) {
  const start = minutesOf(time);
  if (start === null) return true;

  return appointments.some((appointment) => {
    // An unassigned appointment has no known chair, so treat it as blocking
    // every barber. A different named barber can still take the slot.
    if (employeeId && appointment.employee_id && appointment.employee_id !== employeeId) {
      return false;
    }
    const otherStart = minutesOf(appointment.time);
    if (otherStart === null) return false;
    return intervalsOverlap(
      start,
      duration,
      otherStart,
      Math.max(1, Number(appointment.duration) || 30)
    );
  });
}

function apiKeyError(shop, req, url, body) {
  const configured = clean(shop.public_api_key);
  if (!configured) return null;

  const provided = clean(
    req.headers['x-api-key'] ||
      body?.apiKey ||
      body?.api_key ||
      url.searchParams.get('apiKey') ||
      url.searchParams.get('api_key')
  );
  if (provided === configured) return null;

  return { status: 401, body: { error: 'A valid shop API key is required.' } };
}

async function cancelBooking(supabase, shop, req, body) {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const id = clean(url.searchParams.get('id') || body.id || body.appointmentId || body.bookingId);
  const token = clean(url.searchParams.get('token') || body.token || body.cancelToken);
  const reference = clean(
    url.searchParams.get('reference') ||
      url.searchParams.get('referenceCode') ||
      body.reference ||
      body.referenceCode
  );

  if (!id) return { status: 400, body: { error: 'id is required' } };

  const { data: appointment, error } = await supabase
    .from('appointments')
    .select('id,status,date,time,client_id,employee_id,cancel_token_hash')
    .eq('id', id)
    .eq('shop_id', shop.id)
    .maybeSingle();
  if (error) throw error;

  if (!appointment) {
    return { status: 404, body: { error: 'Booking not found for this shop' } };
  }

  if (appointment.cancel_token_hash) {
    // New bookings carry an independent secret. The appointment id alone is
    // not enough to cancel someone else's booking.
    if (!token || hashToken(token) !== appointment.cancel_token_hash) {
      return { status: 403, body: { error: 'A valid cancellation code is required for this booking.' } };
    }
  } else {
    // Legacy bookings (created before the token existed) only had the short
    // reference derived from the appointment id.
    if (!reference || reference.toUpperCase() !== referenceFor(appointment.id)) {
      return { status: 403, body: { error: 'Booking reference does not match' } };
    }
  }

  if (appointment.status === 'cancelled') {
    return { status: 200, body: { ok: true, id: appointment.id, status: 'cancelled', alreadyCancelled: true } };
  }

  if (appointment.status === 'completed') {
    return { status: 400, body: { error: 'A completed appointment cannot be cancelled online' } };
  }

  const { error: updateError } = await supabase
    .from('appointments')
    .update({ status: 'cancelled' })
    .eq('id', appointment.id)
    .eq('shop_id', shop.id);
  if (updateError) throw updateError;

  return {
    status: 200,
    body: {
      ok: true,
      id: appointment.id,
      status: 'cancelled',
      shop: { id: shop.id, name: shop.name, slug: shop.slug, currency: shop.currency || 'DZD' },
    },
  };
}

export default async function handler(req, res) {
  cors(res);
  if (req.method === 'OPTIONS') return res.status(200).end();

  if (req.method !== 'POST' && req.method !== 'DELETE') {
    return json(res, 405, { error: 'Method not allowed' });
  }

  try {
    const supabase = getAdminClient();
    const body = await readJson(req);
    const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    const slug = clean(body.shopSlug || body.shop || getShopSlug(req));
    const shop = await resolveShop(supabase, slug);

    const keyError = apiKeyError(shop, req, url, body);
    if (keyError) return json(res, keyError.status, keyError.body);

    if (req.method === 'DELETE') {
      const result = await cancelBooking(supabase, shop, req, body);
      return json(res, result.status, result.body);
    }

    const serviceId = clean(body.serviceId || body.service_id);
    const barberId = clean(body.barberId || body.employee_id || body.employeeId);
    const date = clean(body.date || body.dateIso); // YYYY-MM-DD
    const time = normalizeTime(to24h(body.time || body.timeSlot));

    const customer = body.customer && typeof body.customer === 'object' ? body.customer : {};
    const customerName = clean(customer.name || body.customerName || body.name);
    const customerPhone = clean(customer.phone || body.customerPhone || body.phone);
    const customerEmail = clean(customer.email || body.customerEmail || body.email);
    const notes = clean(body.notes);

    if (!serviceId) return json(res, 400, { error: 'serviceId is required' });
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return json(res, 400, { error: 'date is required (YYYY-MM-DD)' });
    if (!time) return json(res, 400, { error: 'time is required' });
    if (!customerName) return json(res, 400, { error: 'customer name is required' });
    if (!isSafeText(customerName, 120) || /[\r\n]/.test(customerName)) {
      return json(res, 400, { error: 'customer name is invalid' });
    }
    if (customerPhone && (!isValidPhone(customerPhone) || !isSafeText(customerPhone, 30))) {
      return json(res, 400, { error: 'customer phone is invalid' });
    }
    if (customerEmail && (!isValidEmail(customerEmail) || !isSafeText(customerEmail, 254))) {
      return json(res, 400, { error: 'customer email is invalid' });
    }
    if (notes && !isSafeText(notes, 1000)) {
      return json(res, 400, { error: 'notes are too long' });
    }

    // Service is the source of truth for name, price and duration.
    const { data: service, error: serviceErr } = await supabase
      .from('services')
      .select('id,name,price,duration,employee_ids,active')
      .eq('id', serviceId)
      .eq('shop_id', shop.id)
      .maybeSingle();
    if (serviceErr) throw serviceErr;
    if (!service || service.active === false) {
      return json(res, 400, { error: 'Service not found for this shop' });
    }

    const duration = Math.max(1, Number(service.duration) || 30);

    const shopDay = getShopDayHours(shop, date);
    if (shopDay.closed) {
      return json(res, 400, { error: 'The shop is closed on this day' });
    }
    if (!fitsWorkingDay(shopDay, time, duration)) {
      return json(res, 400, {
        error: `This time does not fit the shop's opening hours (${shopDay.open} - ${shopDay.close}) for a ${duration}-minute service.`,
      });
    }
    if (!isOnSlotGrid(time, shopDay.open, shop.slot_interval)) {
      return json(res, 400, {
        error: `Please choose a time on the ${Number(shop.slot_interval) || 15}-minute booking grid.`,
      });
    }
    if (isPastSlot(date, time, shop)) {
      return json(res, 400, { error: 'This time is in the past. Please choose another slot.' });
    }

    const { data: employeeRows, error: employeeErr } = await supabase
      .from('employees')
      .select('id,name,status,service_ids,schedule')
      .eq('shop_id', shop.id)
      .eq('status', 'active')
      .order('name', { ascending: true });
    if (employeeErr) throw employeeErr;

    const activeEmployees = employeeRows || [];
    const employees = filterServiceEmployees(activeEmployees, service);
    let employee = null;

    if (barberId) {
      employee = employees.find((row) => row.id === barberId) || null;
      if (!employee) {
        return json(res, 400, { error: 'Barber not found or not assigned to this service' });
      }
    } else if (activeEmployees.length > 0 && employees.length === 0) {
      // The shop has staff, but none of them performs this service. Creating an
      // unassigned appointment here would hide the problem from the owner.
      return json(res, 409, {
        error: 'No barber is assigned to this service. Please choose another service.',
      });
    }

    const { data: appointmentRows, error: appointmentErr } = await supabase
      .from('appointments')
      .select('time,duration,employee_id,status')
      .eq('shop_id', shop.id)
      .eq('date', date)
      .neq('status', 'cancelled');
    if (appointmentErr) throw appointmentErr;

    const appointments = (appointmentRows || []).map((row) => ({
      time: String(row.time || '').slice(0, 5),
      duration: Number(row.duration || 30),
      employee_id: row.employee_id,
    }));

    if (!employee) {
      // "Any available barber": pick the first qualified barber who is on
      // schedule and free for the whole service duration.
      const candidates = employees.filter((candidate) => {
        const day = getEmployeeDayHours(candidate, date, shopDay);
        if (!fitsWorkingDay(day, time, duration)) return false;
        return !appointmentBlocks(appointments, candidate.id, time, duration);
      });
      employee = candidates[0] || null;

      if (!employee && employees.length > 0) {
        return json(res, 409, {
          error: 'No barber is available for this time. Please choose another slot.',
        });
      }
    } else {
      const day = getEmployeeDayHours(employee, date, shopDay);
      if (!fitsWorkingDay(day, time, duration)) {
        return json(res, 409, {
          error: 'This barber is not available at this time. Please choose another slot.',
        });
      }
      if (appointmentBlocks(appointments, employee.id, time, duration)) {
        return json(res, 409, {
          error: 'This time overlaps another booking for the barber. Please choose another time.',
        });
      }
    }

    if (!employee && appointmentBlocks(appointments, null, time, duration)) {
      return json(res, 409, { error: 'This time is already booked. Please choose another time.' });
    }

    const noteParts = [
      'Online booking (website)',
      customerName ? `Client: ${customerName}` : null,
      customerPhone ? `Phone: ${customerPhone}` : null,
      customerEmail ? `Email: ${customerEmail}` : null,
      notes ? `Notes: ${notes}` : null,
    ].filter(Boolean);

    // One transaction: advisory lock, client dedupe, appointment insert and
    // cancellation token. No user input is ever interpolated into a filter.
    const { data: created, error: rpcError } = await supabase.rpc('create_public_booking', {
      p_shop_id: shop.id,
      p_client_name: customerName,
      p_client_phone: customerPhone,
      p_client_email: customerEmail,
      p_service_id: service.id,
      p_employee_id: employee?.id || null,
      p_date: date,
      p_time: time,
      p_duration: duration,
      p_price: Number(service.price || 0),
      p_notes: noteParts.join(' | '),
    });

    if (rpcError) {
      const message = String(rpcError.message || '');
      if (message.toLowerCase().includes('too many bookings')) {
        return json(res, 429, { error: message });
      }
      if (isOverlapError(rpcError)) {
        return json(res, 409, {
          error: 'This time overlaps another booking. Please choose another time.',
        });
      }
      if (
        message.includes('Service not found') ||
        message.includes('Employee not found') ||
        message.includes('required') ||
        message.includes('invalid') ||
        message.includes('too long')
      ) {
        return json(res, 400, { error: message });
      }
      throw rpcError;
    }

    const row = Array.isArray(created) ? created[0] : created;
    if (!row || !row.appointment_id) {
      throw new Error('The booking could not be created.');
    }

    return json(res, 201, {
      ok: true,
      id: row.appointment_id,
      appointmentId: row.appointment_id,
      clientId: row.client_id,
      referenceCode: referenceFor(row.appointment_id),
      cancelToken: row.cancel_token,
      status: row.status,
      duration: row.duration,
      barberName: employee?.name || null,
      shop: { id: shop.id, name: shop.name, slug: shop.slug, currency: shop.currency || 'DZD' },
      message: 'Booking created and visible in SaaS dashboard.',
    });
  } catch (err) {
    if (isOverlapError(err)) {
      return json(res, 409, { error: 'This time overlaps another booking. Please choose another time.' });
    }
    return json(res, 400, { error: err.message || 'Failed to create booking' });
  }
}
