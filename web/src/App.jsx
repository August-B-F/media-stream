import React, { createContext, useContext, useEffect, useState } from 'react';
import { Routes, Route } from 'react-router-dom';
import Nav from './components/Nav.jsx';
import Home from './pages/Home.jsx';
import Detail from './pages/Detail.jsx';
import Search from './pages/Search.jsx';
import Watch from './pages/Watch.jsx';

// Theme: light/dark + accent, persisted. Mirrors the appearance settings of the original SPA,
// implemented with CSS custom properties (see styles.css).
const ThemeContext = createContext(null);
export const useTheme = () => useContext(ThemeContext);

function useThemeState() {
  const [theme, setTheme] = useState(() => localStorage.getItem('theme') || 'dark');
  const [accent, setAccent] = useState(() => localStorage.getItem('accent') || '#5b8cff');
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('theme', theme);
  }, [theme]);
  useEffect(() => {
    document.documentElement.style.setProperty('--accent', accent);
    localStorage.setItem('accent', accent);
  }, [accent]);
  return { theme, setTheme, accent, setAccent };
}

export default function App() {
  const themeState = useThemeState();
  return (
    <ThemeContext.Provider value={themeState}>
      <Nav />
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/title/:id" element={<Detail />} />
        <Route path="/search" element={<Search />} />
        <Route path="/watch" element={<Watch />} />
      </Routes>
    </ThemeContext.Provider>
  );
}
