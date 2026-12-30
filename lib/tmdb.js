const cache = new Map();
const TTL_MS = 1000 * 60 * 60 * 6;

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

async function getCatalog(type, apiKey, { skip = 0, search = '' } = {}) {
  if (!apiKey) return [];
  const page = Math.floor(Number(skip || 0) / 20) + 1;
  const mediaType = type === 'series' ? 'tv' : 'movie';

  const url = search
    ? `https://api.themoviedb.org/3/search/${mediaType}?api_key=${encodeURIComponent(apiKey)}&language=es-MX&query=${encodeURIComponent(search)}&page=${page}`
    : `https://api.themoviedb.org/3/${mediaType}/popular?api_key=${encodeURIComponent(apiKey)}&language=es-MX&page=${page}`;

  const data = await fetchJson(url);
  const results = Array.isArray(data.results) ? data.results : [];

  return results.map((item) => {
    const id = `tmdb:${item.id}`;
    const name = item.title || item.name || 'Sin titulo';
    const release = item.release_date || item.first_air_date || '';
    return {
      id,
      type,
      name,
      poster: item.poster_path ? `https://image.tmdb.org/t/p/w500${item.poster_path}` : undefined,
      background: item.backdrop_path ? `https://image.tmdb.org/t/p/w1280${item.backdrop_path}` : undefined,
      description: item.overview || undefined,
      releaseInfo: release ? release.slice(0, 4) : undefined
    };
  });
}

module.exports = { resolveMedia, getCatalog };
