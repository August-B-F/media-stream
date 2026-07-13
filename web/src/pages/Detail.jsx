import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { api } from '../api.js';
import Row from '../components/Row.jsx';

// Detail page: metadata from /api/meta, playable streams from /api/streams (the source layer).
// A title with no source resolves to an honest "no source available" state rather than a dead
// play button — metadata existing does not imply the bytes exist.
export default function Detail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [meta, setMeta] = useState(null);
  const [streams, setStreams] = useState(null);
  const [err, setErr] = useState('');

  useEffect(() => {
    let alive = true;
    setMeta(null); setStreams(null); setErr('');
    api.meta(id)
      .then((m) => {
        if (!alive) return;
        setMeta(m);
        return api.streams(m).then((s) => { if (alive) setStreams(s.streams); });
      })
      .catch((e) => alive && setErr(String(e.message)));
    return () => { alive = false; };
  }, [id]);

  if (err) return <main className="page"><div className="empty">{err}</div></main>;
  if (!meta) return <main className="page"><div className="empty">Loading…</div></main>;

  const play = (stream) => {
    const params = new URLSearchParams({ src: stream.url, mime: stream.mime || '', title: meta.title });
    if (meta.poster) params.set('poster', meta.poster);
    navigate(`/watch?${params}`);
  };

  return (
    <main className="page">
      <div className="detail">
        <div className="poster-lg">{meta.poster && <img src={meta.poster} alt={meta.title} />}</div>
        <div>
          <h1>{meta.title}</h1>
          <div className="meta-line">
            {[meta.year, meta.runtime && `${meta.runtime} min`, meta.rating && `★ ${meta.rating}`, meta.license]
              .filter(Boolean).join('  ·  ')}
          </div>
          {meta.genres?.length > 0 && (
            <div style={{ marginBottom: 14 }}>{meta.genres.map((g) => <span key={g} className="badge" style={{ marginRight: 6 }}>{g}</span>)}</div>
          )}
          <p className="overview">{meta.overview}</p>

          <div className="sources">
            <h2 style={{ fontSize: 14, color: 'var(--fg-dim)' }}>Sources</h2>
            {streams === null && <div className="muted">Resolving sources…</div>}
            {streams?.length === 0 && (
              <div className="muted">
                No source available for this title. Browse metadata comes from TMDB; playback needs a
                matching file in your library or a public-domain source.
              </div>
            )}
            {streams?.map((s) => (
              <button key={s.id} className="source-btn" onClick={() => play(s)}>
                <span className="q">{s.quality || '▶'}</span>
                <span className="lbl">{s.label} · <em>{s.source}</em></span>
              </button>
            ))}
          </div>
        </div>
      </div>
      {meta.related?.length > 0 && (
        <div style={{ marginTop: 40 }}><Row title="Related" items={meta.related} /></div>
      )}
    </main>
  );
}
