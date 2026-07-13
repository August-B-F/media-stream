import React from 'react';
import { Link } from 'react-router-dom';

export default function PosterCard({ item }) {
  return (
    <Link to={`/title/${encodeURIComponent(item.id)}`} className="card">
      <div className="poster">
        {item.poster ? <img src={item.poster} alt={item.title} loading="lazy" /> : <span>{item.title}</span>}
      </div>
      <div className="title">{item.title}</div>
      <div className="sub">
        {item.year || '—'}
        {item.provider === 'public-domain' && ' · public domain'}
        {item.provider === 'local' && ' · library'}
      </div>
    </Link>
  );
}
