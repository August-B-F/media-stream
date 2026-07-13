import React, { useEffect, useState } from 'react';
import { api } from '../api.js';
import Row from '../components/Row.jsx';

// Browse. Each row is one /api/catalog call; the server merges the bundled/public-domain and
// local-library items with TMDB rows (when a key is configured).
const ROWS = [
  { key: 'trending-movie', title: 'Trending Movies', kind: 'trending', type: 'movie' },
  { key: 'popular-movie', title: 'Popular Movies', kind: 'popular', type: 'movie' },
  { key: 'trending-tv', title: 'Trending Shows', kind: 'trending', type: 'tv' },
  { key: 'top-movie', title: 'Top Rated', kind: 'top', type: 'movie' },
];

export default function Home() {
  const [rows, setRows] = useState({});
  const [err, setErr] = useState('');

  useEffect(() => {
    let alive = true;
    Promise.all(ROWS.map((r) => api.catalog(r.kind, r.type).then((d) => [r.key, d.items]).catch(() => [r.key, []])))
      .then((pairs) => { if (alive) setRows(Object.fromEntries(pairs)); })
      .catch((e) => setErr(String(e.message)));
    return () => { alive = false; };
  }, []);

  return (
    <main className="page rows">
      {err && <div className="empty">Could not reach the server: {err}</div>}
      {ROWS.map((r) => <Row key={r.key} title={r.title} items={rows[r.key]} />)}
    </main>
  );
}
