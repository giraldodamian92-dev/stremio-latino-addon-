const cache = new Map();
const TTL_MS = 1000 * 60 * 60 * 6; // 6 horas

async function fetchJson(url, timeoutMs = 8000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) throw new Error(`TMDB HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

function parseStremioId(type, rawId) {
  const clean = decodeURIComponent(rawId).replace(/\.json$/, '');
  const parts = clean.split(':');
  const baseId = parts[0];
  const season = type === 'series' ? Number(parts[1] || 1) : null;
  const episode = type === 'series' ? Number(parts[2] || 1) : null;
  return { baseId, season, episode };
}

async function resolveMedia(type, rawId, apiKey) {
  if (!apiKey) throw new Error('Falta TMDB_API_KEY');

  const { baseId, season, episode } = parseStremioId(type, rawId);
  const cacheKey = `${type}:${baseId}`;
  const cached = cache.get(cacheKey);

  let meta = cached && Date.now() - cached.ts < TTL_MS ? cached.data : null;

  if (!meta) {
    if (baseId.startsWith('tt')) {
      const findUrl = `https://api.themoviedb.org/3/find/${encodeURIComponent(baseId)}?api_key=${encodeURIComponent(apiKey)}&external_source=imdb_id&language=es-MX`;
      const found = await fetchJson(findUrl);
      const item = type === 'movie' ? found.movie_results?.[0] : found.tv_results?.[0];
      if (!item) return null;

      meta = {
        tmdbId: item.id,
        title: item.title || item.name || '',
        originalTitle: item.original_title || item.original_name || '',
        year: (item.release_date || item.first_air_date || '').slice(0, 4)
      };
    } else {
      const tmdbId = baseId.replace(/^tmdb:/, '');
      const endpoint = type === 'movie' ? 'movie' : 'tv';
      const url = `https://api.themoviedb.org/3/${endpoint}/${encodeURIComponent(tmdbId)}?api_key=${encodeURIComponent(apiKey)}&language=es-MX`;
      const item = await fetchJson(url);

      meta = {
        tmdbId: item.id,
        title: item.title || item.name || '',
        originalTitle: item.original_title || item.original_name || '',
        year: (item.release_date || item.first_air_date || '').slice(0, 4)
      };
    }

    cache.set(cacheKey, { ts: Date.now(), data: meta });
  }

  return {
    type,
    tmdbId: meta.tmdbId,
    title: meta.title,
    originalTitle: meta.originalTitle,
    year: meta.year,
    season,
    episode
  };
}

module.exports = { resolveMedia };
