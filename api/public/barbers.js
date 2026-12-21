import { cors, getAdminClient, getShopSlug, json, resolveShop } from './_supabase.js';
import { filterServiceEmployees } from './_availability.js';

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
    const serviceId = clean(url.searchParams.get('serviceId') || url.searchParams.get('service_id'));

    let service = null;
    if (serviceId) {
      const { data, error } = await supabase
        .from('services')
        .select('id,employee_ids,active')
        .eq('id', serviceId)
        .eq('shop_id', shop.id)
        .maybeSingle();
      if (error) throw error;
      if (!data || data.active === false) {
        return json(res, 400, { error: 'Service not found for this shop' });
      }
      service = data;
    }

    const { data, error } = await supabase
      .from('employees')
      .select('id,name,role,status,specialties,service_ids')
      .eq('shop_id', shop.id)
      .eq('status', 'active')
      .order('name', { ascending: true });

    if (error) throw error;

    const employees = filterServiceEmployees(data || [], service);

    return json(res, 200, {
      shop: { id: shop.id, name: shop.name, slug: shop.slug, currency: shop.currency || 'DZD' },
      barbers: employees.map((e) => ({
        id: e.id,
        name: e.name,
        specialty: e.role || 'Barber',
        experience: Array.isArray(e.specialties) && e.specialties.length ? e.specialties.join(', ') : 'Barber',
        serviceIds: Array.isArray(e.service_ids) ? e.service_ids : [],
      })),
    });
  } catch (err) {
    return json(res, 400, { error: err.message || 'Failed to load barbers' });
  }
}
