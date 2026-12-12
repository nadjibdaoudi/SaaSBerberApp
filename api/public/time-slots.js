import { cors, getAdminClient, getShopSlug, json, resolveShop, to12h } from './_supabase.js';
import {
  buildAvailability,
  filterServiceEmployees,
  getShopDayHours,
  getNowInZone,
  generateSlots,
  dayOfWeek,
} from './_availability.js';

function clean(value) {
  return String(value ?? '').trim();
}

export default async function handler(req, res) {
  cors(res);
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'GET') return json(res, 405, { error: 'Method not allowed' });

  try {
    const supabase = getAdminClient();
    const shop = await resolveShop(supabase, getShopSlug(req));
    const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    const date = clean(url.searchParams.get('date')); // YYYY-MM-DD
    const barberId = clean(url.searchParams.get('barberId') || url.searchParams.get('employee_id'));
    const serviceId = clean(url.searchParams.get('serviceId') || url.searchParams.get('service_id'));

    if (date && !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      return json(res, 400, { error: 'date must be YYYY-MM-DD' });
    }

    let service = null;
    if (serviceId) {
      const { data, error } = await supabase
        .from('services')
        .select('id,name,duration,employee_ids,active')
        .eq('id', serviceId)
        .eq('shop_id', shop.id)
        .maybeSingle();
      if (error) throw error;
      if (!data || data.active === false) {
        return json(res, 400, { error: 'Service not found for this shop' });
      }
      service = data;
    }

    const { data: employeeRows, error: employeeError } = await supabase
      .from('employees')
      .select('id,name,status,service_ids,schedule')
      .eq('shop_id', shop.id)
      .eq('status', 'active')
      .order('name', { ascending: true });
    if (employeeError) throw employeeError;

    const employees = filterServiceEmployees(employeeRows || [], service);

    if (barberId && !employees.some((employee) => employee.id === barberId)) {
      return json(res, 400, { error: 'Barber not found for this shop' });
    }

    // No date: return the shop's usual slot grid for today so the booking UI
    // still has a sensible fallback before a date is selected.
    if (!date) {
      const today = getNowInZone(shop.timezone).date;
      const day = getShopDayHours(shop, today);
      const duration = Number(service?.duration || 30);
      const slots = day.closed
        ? []
        : generateSlots(day.open, day.close, duration, shop.slot_interval || 30);

      return json(res, 200, {
        shop: { id: shop.id, name: shop.name, slug: shop.slug },
        date: today,
        closed: day.closed,
        open: day.open,
        close: day.close,
        duration,
        timeSlots: slots.map(to12h),
      });
    }

    const { data: appointmentRows, error: appointmentError } = await supabase
      .from('appointments')
      .select('time,duration,employee_id,status')
      .eq('shop_id', shop.id)
      .eq('date', date)
      .neq('status', 'cancelled');
    if (appointmentError) throw appointmentError;

    const result = buildAvailability({
      shop,
      date,
      service,
      employees,
      appointments: (appointmentRows || []).map((row) => ({
        time: String(row.time || '').slice(0, 5),
        duration: Number(row.duration || 30),
        employee_id: row.employee_id,
      })),
      barberId,
      interval: shop.slot_interval || 30,
    });

    return json(res, 200, {
      shop: { id: shop.id, name: shop.name, slug: shop.slug },
      date,
      day: dayOfWeek(date),
      closed: result.closed,
      barberOff: result.barberOff,
      open: result.open,
      close: result.close,
      duration: result.duration,
      slotInterval: shop.slot_interval || 30,
      timeSlots: result.timeSlots.map(to12h),
      availability: result.availability.map((slot) => ({
        time: to12h(slot.time),
        available: slot.available,
      })),
    });
  } catch (err) {
    return json(res, 400, { error: err.message || 'Failed to load time slots' });
  }
}
