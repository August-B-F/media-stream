import React from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import Player from '../components/Player.jsx';

// Playback page. The signed, range-served stream URL comes in via the query string from the
// detail page's source picker; the player hands it straight to <video>.
export default function Watch() {
  const [params] = useSearchParams();
  const src = params.get('src');
  const mime = params.get('mime') || '';
  const poster = params.get('poster') || undefined;
  const title = params.get('title') || '';

  if (!src) return <main className="player-wrap"><div className="empty">No stream selected. <Link to="/">Back to browse</Link></div></main>;

  return (
    <main className="player-wrap">
      <Player src={src} mime={mime} poster={poster} />
      <h2 style={{ marginTop: 16 }}>{title}</h2>
      <p className="muted">Range-served through the media-server playback proxy.</p>
    </main>
  );
}
