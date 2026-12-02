export const defaultAddress = 'Pilar 3974, Francisco Álvarez, Moreno, Buenos Aires, Argentina';
const googleMaps = 'https://www.google.com/maps';
const googleHosts = new Set(['www.google.com', 'google.com', 'maps.google.com', 'www.google.com.ar', 'google.com.ar', 'maps.google.com.ar']);

export function mapEmbed(location) {
  const query = new URLSearchParams({ q: location, z: '17', output: 'embed', hl: 'es-419' });
  return googleMaps + '?' + query;
}

export function customDirections(value) {
  if (!value) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.username || url.password || url.port ||
        !googleHosts.has(url.hostname) || !/^\/maps\/dir\/?$/.test(url.pathname) ||
        !url.searchParams.get('destination')?.trim()) return null;
    url.searchParams.set('api', '1');
    url.searchParams.delete('origin');
    url.searchParams.delete('origin_place_id');
    return url.href;
  } catch {
    return null;
  }
}

export function mapDirections(location, customLink) {
  return customDirections(customLink) ||
    googleMaps + '/dir/?' + new URLSearchParams({ api: '1', destination: location });
}

export function mapHeight(value, fallback) {
  const height = Number(value);
  return Number.isInteger(height) && height >= 200 && height <= 600 ? height : fallback;
}
