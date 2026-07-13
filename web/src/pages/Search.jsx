import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api } from '../api.js';
import PosterCard from '../components/PosterCard.jsx';

export default function Search() {
  const [params] = useSearchParams();
  const q = params.get('q') || '';
  const [items, setItems] = useState(null);

  useEffect(() => {
    let alive = true;
    setItems(null);
    api.search(q).then((d) => alive && setItems(d.items)).catch(() => alive && setItems([]));
    return () => { alive = false; };
  }, [q]);

  return (
    <main className="page">
      <h2 style={{ color: 'var(--fg-dim)' }}>Results for “{q}”</h2>
      {items === null && <div className="empty">Searching…</div>}
      {items?.length === 0 && <div className="empty">Nothing found.</div>}
      <div className="strip" style={{ flexWrap: 'wrap' }}>
        {items?.map((it) => <PosterCard key={it.id} item={it} />)}
      </div>
    </main>
  );
}
