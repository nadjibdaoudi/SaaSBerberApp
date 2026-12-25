import { cors, getAdminClient, getShopSlug, json, publicShop, resolveShop } from './_supabase.js';
import { serializePublicStyles } from './_styles.js';

export function createStylesHandler(deps = {}) {
  const getClient = deps.getAdminClient || getAdminClient;
  const resolve = deps.resolveShop || resolveShop;

  return async function stylesHandler(req, res) {
    cors(res);
    if (req.method === 'OPTIONS') return res.status(200).end();
    if (req.method !== 'GET') return json(res, 405, { error: 'Method not allowed' });

    try {
      const supabase = getClient();
      const shop = await resolve(supabase, getShopSlug(req));

      const { data: looks, error: looksError } = await supabase
        .from('shop_style_looks')
        .select('id,name,category,service_id,summary,image1_url,image2_url,image3_url,position')
        .eq('shop_id', shop.id)
        .order('position', { ascending: true })
        .order('created_at', { ascending: true });

      if (looksError) throw looksError;

      const serviceIds = [...new Set(
        (looks || []).map((look) => look.service_id).filter(Boolean)
      )];

      let services = [];
      if (serviceIds.length) {
        const { data: serviceRows, error: servicesError } = await supabase
          .from('services')
          .select('id,name,price,duration,active')
          .eq('shop_id', shop.id)
          .in('id', serviceIds);
        if (servicesError) throw servicesError;
        services = serviceRows || [];
      }

      return json(res, 200, {
        shop: publicShop(shop),
        styles: serializePublicStyles(looks || [], services),
      });
    } catch (err) {
      return json(res, 400, { error: err.message || 'Failed to load style gallery' });
    }
  };
}

export default createStylesHandler();
