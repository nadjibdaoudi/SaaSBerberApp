import { cors, getAdminClient, getShopSlug, json, readJson, resolveShop, to24h } from './_supabase.js';
import {
  filterServiceEmployees,
  fitsWorkingDay,
  getEmployeeDayHours,
  getShopDayHours,
  intervalsOverlap,
  isPastSlot,
  minutesOf,
} from './_availability.js';

function clean(value) {
  return String(value ?? '').trim();
}

function referenceFor(id) {
  return `CB-${String(id || '').replace(/[^a-zA-Z0-9]/g, '').slice(-6).toUpperCase()}`;
}

function isOverlapError(error) {
  const code = error?.code;
  const message = String(error?.message || '').toLowerCase();
  return code === '23P01' || code === '23505' || message.includes('overlap') || message.includes('duplicate');
}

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

async function cancelBooking(supabase, shop, req, body) {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const id = clean(url.searchParams.get('id') || body.id || body.appointmentId || body.bookingId);
  const reference = clean(
    url.searchParams.get('reference') ||
      url.searchParams.get('referenceCode') ||
      body.reference ||
      body.referenceCode
  );

  if (!id) return { status: 400, body: { error: 'id is required' } };

  const { data: appointment, error } = await supabase
    .from('appointments')
    .select('id,status,date,time,client_id,employee_id')
    .eq('id', id)
    .eq('shop_id', shop.id)
    .maybeSingle();
  if (error) throw error;

  if (!appointment) {
    return { status: 404, body: { error: 'Booking not found for this shop' } };
  }

  if (reference && reference.toUpperCase() !== referenceFor(appointment.id)) {
    return { status: 403, body: { error: 'Booking reference does not match' } };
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
      shop: { id: shop.id, name: shop.name, slug: shop.slug },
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
    const slug = clean(body.shopSlug || body.shop || getShopSlug(req));
    const shop = await resolveShop(supabase, slug);

    if (req.method === 'DELETE') {
      const result = await cancelBooking(supabase, shop, req, body);
      return json(res, result.status, result.body);
    }

    const serviceId = clean(body.serviceId || body.service_id);
    const barberId = clean(body.barberId || body.employee_id || body.employeeId);
    const date = clean(body.date || body.dateIso); // YYYY-MM-DD
    const time = to24h(body.time || body.timeSlot);
    const requestedDuration = Number(body.durationMinutes || body.duration || 0);

    const customer = body.customer && typeof body.customer === 'object' ? body.customer : {};
    const customerName = clean(customer.name || body.customerName || body.name);
    const customerPhone = clean(customer.phone || body.customerPhone || body.phone);
    const customerEmail = clean(customer.email || body.customerEmail || body.email);
    const notes = clean(body.notes);

    if (!serviceId) return json(res, 400, { error: 'serviceId is required' });
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return json(res, 400, { error: 'date is required (YYYY-MM-DD)' });
    if (!time) return json(res, 400, { error: 'time is required' });
    if (!customerName) return json(res, 400, { error: 'customer name is required' });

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

    const duration = Math.max(1, Number(service.duration) || requestedDuration || 30);

    const shopDay = getShopDayHours(shop, date);
    if (shopDay.closed) {
      return json(res, 400, { error: 'The shop is closed on this day' });
    }
    if (!fitsWorkingDay(shopDay, time, duration)) {
      return json(res, 400, {
        error: `This time does not fit the shop's opening hours (${shopDay.open} - ${shopDay.close}) for a ${duration}-minute service.`,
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

    const employees = filterServiceEmployees(employeeRows || [], service);
    let employee = null;

    if (barberId) {
      employee = employees.find((row) => row.id === barberId) || null;
      if (!employee) {
        return json(res, 400, { error: 'Barber not found or not assigned to this service' });
      }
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

    // Find or create client by phone/email/name within same shop
    let clientId = null;
    if (customerPhone || customerEmail) {
      let q = supabase.from('clients').select('id,name,phone,email').eq('shop_id', shop.id).limit(1);
      if (customerPhone && customerEmail) q = q.or(`phone.eq.${customerPhone},email.eq.${customerEmail}`);
      else if (customerPhone) q = q.eq('phone', customerPhone);
      else q = q.eq('email', customerEmail);
      const { data: existing, error: exErr } = await q.maybeSingle();
      if (exErr) throw exErr;
      if (existing) clientId = existing.id;
    }

    if (!clientId) {
      const { data: createdClient, error: cErr } = await supabase
        .from('clients')
        .insert({
          shop_id: shop.id,
          name: customerName,
          phone: customerPhone || '',
          email: customerEmail || '',
          status: 'active',
          notes: notes ? `Website booking: ${notes}` : 'Created from website booking',
        })
        .select('id')
        .single();
      if (cErr) throw cErr;
      clientId = createdClient.id;
    }

    const noteParts = [
      'Online booking (website)',
      customerName ? `Client: ${customerName}` : null,
      customerPhone ? `Phone: ${customerPhone}` : null,
      customerEmail ? `Email: ${customerEmail}` : null,
      notes ? `Notes: ${notes}` : null,
    ].filter(Boolean);

    const { data: appt, error: aErr } = await supabase
      .from('appointments')
      .insert({
        shop_id: shop.id,
        client_id: clientId,
        service_id: service.id,
        employee_id: employee?.id || null,
        date,
        time,
        duration,
        status: 'pending',
        price: Number(service.price || 0),
        notes: noteParts.join(' | '),
      })
      .select('id,date,time,status,duration,client_id,service_id,employee_id')
      .single();

    if (aErr) {
      if (isOverlapError(aErr)) {
        return json(res, 409, {
          error: 'This time overlaps another booking. Please choose another time.',
        });
      }
      throw aErr;
    }

    return json(res, 201, {
      ok: true,
      id: appt.id,
      appointmentId: appt.id,
      referenceCode: referenceFor(appt.id),
      status: appt.status,
      duration: appt.duration,
      barberName: employee?.name || null,
      shop: { id: shop.id, name: shop.name, slug: shop.slug },
      message: 'Booking created and visible in SaaS dashboard.',
    });
  } catch (err) {
    if (isOverlapError(err)) {
      return json(res, 409, { error: 'This time overlaps another booking. Please choose another time.' });
    }
    return json(res, 400, { error: err.message || 'Failed to create booking' });
  }
}
