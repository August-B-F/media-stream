import React from 'react';
import PosterCard from './PosterCard.jsx';

export default function Row({ title, items }) {
  if (!items?.length) return null;
  return (
    <section className="row">
      <h2>{title}</h2>
      <div className="strip">
        {items.map((it) => <PosterCard key={it.id} item={it} />)}
      </div>
    </section>
  );
}
