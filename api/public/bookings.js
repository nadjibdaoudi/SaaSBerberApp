import { cors, getAdminClient, getShopSlug, json, readJson, resolveShop, to24h } from './_supabase.js';

function clean(v) { return String(v ?? '').trim(); }

export default async function handler(req, res) {
  cors(res);
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return json(res, 405, { error: 'Method not allowed' });

  try {
    const supabase = getAdminClient();
    const body = await readJson(req);
    const slug = clean(body.shopSlug || body.shop || getShopSlug(req));
    const shop = await resolveShop(supabase, slug);

    const serviceId = clean(body.serviceId || body.service_id);
    const barberId = clean(body.barberId || body.employee_id || body.employeeId);
    const date = clean(body.date || body.dateIso); // YYYY-MM-DD
    const time = to24h(body.time || body.timeSlot);
    const durationMinutes = Number(body.durationMinutes || body.duration || 30);
    const priceFromBody = body.price !== undefined ? Number(body.price) : undefined;

    const customer = body.customer && typeof body.customer === 'object' ? body.customer : {};
    const customerName = clean(customer.name || body.customerName || body.name);
    const customerPhone = clean(customer.phone || body.customerPhone || body.phone);
    const customerEmail = clean(customer.email || body.customerEmail || body.email);
    const notes = clean(body.notes);

    if (!serviceId) return json(res, 400, { error: 'serviceId is required' });
    if (!date) return json(res, 400, { error: 'date is required (YYYY-MM-DD)' });
    if (!time) return json(res, 400, { error: 'time is required' });
    if (!customerName) return json(res, 400, { error: 'customer name is required' });

    // Validate service belongs to shop
    const { data: service, error: serviceErr } = await supabase
      .from('services')
      .select('id,name,price,duration,active')
      .eq('id', serviceId)
      .eq('shop_id', shop.id)
      .maybeSingle();
    if (serviceErr) throw serviceErr;
    if (!service || service.active === false) return json(res, 400, { error: 'Service not found for this shop' });

    // Validate barber if provided
    let employeeId = null;
    if (barberId) {
      const { data: emp, error: empErr } = await supabase
        .from('employees')
        .select('id,name,status')
        .eq('id', barberId)
        .eq('shop_id', shop.id)
        .maybeSingle();
      if (empErr) throw empErr;
      if (!emp) return json(res, 400, { error: 'Barber not found for this shop' });
      employeeId = emp.id;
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

    // Prevent double-booking same barber slot
    if (employeeId) {
      const { data: conflict, error: confErr } = await supabase
        .from('appointments')
        .select('id')
        .eq('shop_id', shop.id)
        .eq('employee_id', employeeId)
        .eq('date', date)
        .eq('time', time)
        .neq('status', 'cancelled')
        .limit(1);
      if (confErr) throw confErr;
      if (conflict && conflict.length) {
        return json(res, 409, { error: 'This time slot is already booked. Please choose another time.' });
      }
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
        employee_id: employeeId,
        date,
        time,
        duration: Number.isFinite(durationMinutes) && durationMinutes > 0 ? Math.round(durationMinutes) : Number(service.duration || 30),
        status: 'pending',
        price: Number.isFinite(priceFromBody) ? priceFromBody : Number(service.price || 0),
        notes: noteParts.join(' | '),
      })
      .select('id,date,time,status,client_id,service_id,employee_id')
      .single();

    if (aErr) throw aErr;

    return json(res, 201, {
      ok: true,
      id: appt.id,
      appointmentId: appt.id,
      referenceCode: `CB-${String(appt.id).replace(/[^a-zA-Z0-9]/g,'').slice(-6).toUpperCase()}`,
      status: appt.status,
      shop: { id: shop.id, name: shop.name, slug: shop.slug },
      message: 'Booking created and visible in SaaS dashboard.',
    });
  } catch (err) {
    return json(res, 400, { error: err.message || 'Failed to create booking' });
  }
}
