require('dotenv').config();
const express = require('express');
const { resolveMedia } = require('./lib/tmdb');
const moviedays = require('./scrapers/moviedays');
const moviemaster = require('./scrapers/moviemaster');

const app = express();
const PORT = process.env.PORT || 7000;
const TMDB_API_KEY = process.env.TMDB_API_KEY;

// CORS obligatorio para Stremio Web y clientes
app.use((req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', '*');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  next();
});

const manifest = {
  id: 'com.damian.latino.addon',
  version: '1.0.0',
  name: 'Latino Custom Addon',
  description: 'Addon personal con TMDB + MovieDays + MovieMaster',
  resources: ['stream'],
  types: ['movie', 'series'],
  idPrefixes: ['tt', 'tmdb:']
};

app.get('/manifest.json', (req, res) => {
  res.json(manifest);
});

app.get('/stream/:type/:id.json', async (req, res) => {
  const { type, id } = req.params;

  if (!manifest.types.includes(type)) {
    return res.json({ streams: [] });
  }

  try {
    const media = await resolveMedia(type, id, TMDB_API_KEY);
    if (!media) {
      return res.json({ streams: [] });
    }

    const providers = [
      { name: 'moviedays', fn: moviedays.getStreams },
      { name: 'moviemaster', fn: moviemaster.getStreams }
    ];

    const results = await Promise.allSettled(
      providers.map((p) => p.fn(media))
    );

    const streams = results.flatMap((r) =>
      r.status === 'fulfilled' && Array.isArray(r.value) ? r.value : []
    );

    res.json({ streams });
  } catch (err) {
    console.error('[stream error]', err.message);
    res.json({ streams: [] });
  }
});

app.listen(PORT, () => {
  console.log(`Addon corriendo en http://localhost:${PORT}/manifest.json`);
});
