const cheerio = require('cheerio');

const BASE_URL = (process.env.MOVIEDAYS_URL || 'https://moviedays.lat').replace(/\/+$/, '');

const HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
  'Referer': `${BASE_URL}/`,
  'Accept-Language': 'es-419,es;q=0.9,en;q=0.8'
};

async function fetchHtml(url, timeoutMs = 9000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { headers: HEADERS, signal: controller.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.text();
  } finally {
    clearTimeout(timer);
  }
}

function normalize(str = '') {
  return str
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

async function getStreams(media) {
  if (!media?.title) return [];

  // Ajusta la ruta de búsqueda si el sitio usa /?s= o /buscar/
  const query = encodeURIComponent(media.title);
  const searchHtml = await fetchHtml(`${BASE_URL}/?s=${query}`);
  const $ = cheerio.load(searchHtml);

  const candidates = [];
  $('a[href]').each((_, el) => {
    const href = $(el).attr('href') || '';
    const text = ($(el).attr('title') || $(el).text() || '').trim();
    if (!href || !text) return;
    if (/\/(movie|pelicula|series|serie|tv)\//i.test(href)) {
      const fullUrl = href.startsWith('http') ? href : `${BASE_URL}/${href.replace(/^\/+/, '')}`;
      candidates.push({ title: text, url: fullUrl });
    }
  });

  const target = normalize(media.title);
  const match =
    candidates.find((c) => normalize(c.title) === target) ||
    candidates.find((c) => normalize(c.title).includes(target)) ||
    candidates[0];

  if (!match) return [];

  const pageHtml = await fetchHtml(match.url);
  const $$ = cheerio.load(pageHtml);
  const streams = [];
  const seen = new Set();

  // Busca iframes o enlaces directos/embed en la ficha
  $$('iframe[src], source[src], video[src]').each((_, el) => {
    const src = $$(el).attr('src') || $$(el).attr('data-src');
    if (!src || seen.has(src)) return;
    seen.add(src);

    const url = src.startsWith('http') ? src : `https:${src}`;
    if (/\.(m3u8|mp4)(\?|$)/i.test(url)) {
      streams.push({
        name: 'MovieDays',
        title: `${match.title} • Directo`,
        url
      });
    } else {
      streams.push({
        name: 'MovieDays',
        title: `${match.title} • Embed`,
        externalUrl: url
      });
    }
  });

  return streams;
}

module.exports = { getStreams };
