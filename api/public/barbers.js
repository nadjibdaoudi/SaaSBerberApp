import { cors, getAdminClient, getShopSlug, json, resolveShop } from './_supabase.js';

export default async function handler(req, res) {
  cors(res);
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'GET') return json(res, 405, { error: 'Method not allowed' });

  try {
    const supabase = getAdminClient();
    const shop = await resolveShop(supabase, getShopSlug(req));

    const { data, error } = await supabase
      .from('employees')
      .select('id,name,role,status,specialties,service_ids')
      .eq('shop_id', shop.id)
      .eq('status', 'active')
      .order('name', { ascending: true });

    if (error) throw error;

    return json(res, 200, {
      shop: { id: shop.id, name: shop.name, slug: shop.slug },
      barbers: (data || []).map((e) => ({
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
