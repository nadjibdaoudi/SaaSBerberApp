const STYLE_CATEGORIES = new Set(['Signature', 'Ritual', 'Grooming']);

function clean(value) {
  return String(value ?? '').trim();
}

export function isPublicImageUrl(value) {
  const text = clean(value);
  if (!text) return false;
  try {
    const url = new URL(text);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}

export function serializePublicStyles(looks, services) {
  const serviceById = new Map();
  for (const service of services || []) {
    if (service && service.id) serviceById.set(String(service.id), service);
  }

  const result = [];
  for (const look of looks || []) {
    if (!look || typeof look !== 'object') continue;
    const name = clean(look.name);
    const image1Url = clean(look.image1_url);
    const image2Url = clean(look.image2_url);
    const image3Url = clean(look.image3_url);
    if (!name) continue;
    if (![image1Url, image2Url, image3Url].every(isPublicImageUrl)) continue;

    const rawCategory = clean(look.category);
    const category = STYLE_CATEGORIES.has(rawCategory) ? rawCategory : 'Signature';
    const serviceId = clean(look.service_id);
    const service = serviceId ? serviceById.get(serviceId) : null;
    const linkedService = service && service.active !== false ? service : null;

    result.push({
      id: String(look.id || `style-${result.length + 1}`),
      number: String(result.length + 1).padStart(2, '0'),
      name,
      category,
      summary: clean(look.summary),
      image1Url,
      image2Url,
      image3Url,
      serviceId: linkedService ? String(linkedService.id) : '',
      serviceName: linkedService ? clean(linkedService.name) : '',
      servicePrice: linkedService ? Number(linkedService.price || 0) : null,
      serviceDuration: linkedService ? Number(linkedService.duration || 0) : null,
    });
  }
  return result;
}
