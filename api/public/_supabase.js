import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

export function getAdminClient() {
  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error('Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY on server.');
  }
  return createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export function cors(res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,DELETE,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, x-api-key');
}

export function json(res, status, body) {
  cors(res);
  res.status(status).setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(body));
}

export async function readJson(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  if (!raw) return {};
  try { return JSON.parse(raw); } catch { return {}; }
}

export function getShopSlug(req) {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  return (url.searchParams.get('shop') || url.searchParams.get('shopSlug') || '').trim();
}

export async function resolveShop(supabase, slug) {
  if (slug) {
    const { data, error } = await supabase
      .from('shops')
      .select('id,name,slug,currency,logo_url,about_text,timezone,business_hours,slot_interval,tax_rate,public_api_key')
      .eq('slug', slug)
      .maybeSingle();
    if (error) throw error;
    if (!data) throw new Error(`Shop not found for slug "${slug}".`);
    return data;
  }
  // fallback: single-shop setups only
  const { data, error } = await supabase
    .from('shops')
    .select('id,name,slug,currency,logo_url,about_text,timezone,business_hours,slot_interval,tax_rate,public_api_key')
    .order('created_at', { ascending: true })
    .limit(2);
  if (error) throw error;
  if (!data || data.length === 0) throw new Error('No shop found.');
  if (data.length > 1) throw new Error('shop slug is required.');
  return data[0];
}

export function publicShop(shop) {
  return {
    id: shop.id,
    name: shop.name,
    slug: shop.slug,
    currency: shop.currency || 'DZD',
    logo_url: shop.logo_url || null,
    about_text: shop.about_text || '',
  };
}

export function to24h(time) {
  const t = String(time || '').trim();
  const m = t.match(/^(\d{1,2}):(\d{2})\s*([AaPp][Mm])$/);
  if (m) {
    let h = parseInt(m[1], 10);
    const min = m[2];
    const ap = m[3].toUpperCase();
    if (ap === 'PM' && h !== 12) h += 12;
    if (ap === 'AM' && h === 12) h = 0;
    return `${String(h).padStart(2,'0')}:${min}`;
  }
  const m24 = t.match(/^(\d{1,2}):(\d{2})$/);
  if (m24) return `${String(parseInt(m24[1],10)).padStart(2,'0')}:${m24[2]}`;
  return t;
}

export function to12h(time24) {
  const m = String(time24 || '').trim().match(/^(\d{1,2}):(\d{2})/);
  if (!m) return String(time24 || '');
  let h = parseInt(m[1],10);
  const min = m[2];
  const ap = h >= 12 ? 'PM' : 'AM';
  h = h % 12;
  if (h === 0) h = 12;
  return `${String(h).padStart(2,'0')}:${min} ${ap}`;
}
