import { cors, getAdminClient, getShopSlug, json, resolveShop, to12h, to24h } from './_supabase.js';

const DEFAULT_SLOTS = ['09:00 AM','10:00 AM','11:00 AM','12:30 PM','02:00 PM','03:30 PM','05:00 PM','06:30 PM'];

export default async function handler(req, res) {
  cors(res);
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'GET') return json(res, 405, { error: 'Method not allowed' });

  try {
    const supabase = getAdminClient();
    const shop = await resolveShop(supabase, getShopSlug(req));
    const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    const date = (url.searchParams.get('date') || '').trim(); // YYYY-MM-DD
    const barberId = (url.searchParams.get('barberId') || url.searchParams.get('employee_id') || '').trim();

    // Return availability-aware slots when date+barber provided
    if (date && barberId) {
      const { data, error } = await supabase
        .from('appointments')
        .select('time,status')
        .eq('shop_id', shop.id)
        .eq('employee_id', barberId)
        .eq('date', date)
        .neq('status', 'cancelled');
      if (error) throw error;
      const taken = new Set((data || []).map((r) => to12h(String(r.time || '').slice(0,5))));
      return json(res, 200, {
        shop: { id: shop.id, name: shop.name, slug: shop.slug },
        timeSlots: DEFAULT_SLOTS,
        availability: DEFAULT_SLOTS.map((time) => ({ time, available: !taken.has(time) })),
      });
    }

    return json(res, 200, {
      shop: { id: shop.id, name: shop.name, slug: shop.slug },
      timeSlots: DEFAULT_SLOTS,
    });
  } catch (err) {
    return json(res, 400, { error: err.message || 'Failed to load time slots' });
  }
}
