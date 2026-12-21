import { cors, getAdminClient, getShopSlug, json, resolveShop } from './_supabase.js';

export default async function handler(req, res) {
  cors(res);
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'GET') return json(res, 405, { error: 'Method not allowed' });

  try {
    const supabase = getAdminClient();
    const shop = await resolveShop(supabase, getShopSlug(req));

    const { data, error } = await supabase
      .from('services')
      .select('id,name,description,price,duration,category,active')
      .eq('shop_id', shop.id)
      .eq('active', true)
      .order('name', { ascending: true });

    if (error) throw error;

    return json(res, 200, {
      shop: { id: shop.id, name: shop.name, slug: shop.slug, currency: shop.currency || 'DZD' },
      services: (data || []).map((s, i) => ({
        id: s.id,
        number: String(i + 1).padStart(2, '0'),
        name: s.name,
        description: s.description || '',
        price: Number(s.price || 0),
        durationMinutes: Number(s.duration || 30),
        category: s.category || '',
      })),
    });
  } catch (err) {
    return json(res, 400, { error: err.message || 'Failed to load services' });
  }
}
