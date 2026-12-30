const cheerio = require('cheerio');

const BASE_URL = (process.env.MOVIEMASTER_URL || 'https://demo.moviemaster.lat').replace(/\/+$/, '');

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

async function getStreams(media) {
  if (!media?.title) return [];

  const query = encodeURIComponent(media.title);
  const searchHtml = await fetchHtml(`${BASE_URL}/?s=${query}`);
  const $ = cheerio.load(searchHtml);

  const links = [];
  $('a[href]').each((_, el) => {
    const href = $(el).attr('href') || '';
    const text = ($(el).text() || '').trim();
    if (/\/(movie|pelicula|series|serie|watch)\//i.test(href) && text) {
      const fullUrl = href.startsWith('http') ? href : `${BASE_URL}/${href.replace(/^\/+/, '')}`;
      links.push({ title: text, url: fullUrl });
    }
  });

  if (!links.length) return [];

  const target = links[0];
  const pageHtml = await fetchHtml(target.url);
  const $$ = cheerio.load(pageHtml);
  const streams = [];
  const seen = new Set();

  $$('iframe[src], [data-url], [data-src]').each((_, el) => {
    const raw = $$(el).attr('src') || $$(el).attr('data-url') || $$(el).attr('data-src');
    if (!raw || !/^https?:\/\//i.test(raw) || seen.has(raw)) return;
    seen.add(raw);

    if (/\.(m3u8|mp4)(\?|$)/i.test(raw)) {
      streams.push({
        name: 'MovieMaster',
        title: `${target.title} • Stream`,
        url: raw
      });
    } else {
      streams.push({
        name: 'MovieMaster',
        title: `${target.title} • Player`,
        externalUrl: raw
      });
    }
  });

  return streams;
}

module.exports = { getStreams };
