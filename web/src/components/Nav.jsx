import React, { useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { useTheme } from '../App.jsx';

export default function Nav() {
  const [q, setQ] = useState('');
  const navigate = useNavigate();
  const { theme, setTheme } = useTheme();
  const submit = (e) => {
    e.preventDefault();
    if (q.trim()) navigate(`/search?q=${encodeURIComponent(q.trim())}`);
  };
  return (
    <nav className="nav">
      <NavLink to="/" className="brand">media<b>·</b>server</NavLink>
      <NavLink to="/" end>Home</NavLink>
      <div className="spacer" />
      <form onSubmit={submit}>
        <input placeholder="Search titles…" value={q} onChange={(e) => setQ(e.target.value)} />
      </form>
      <button className="icon-btn" title="Toggle theme" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>
        {theme === 'dark' ? '☾' : '☀'}
      </button>
    </nav>
  );
}
