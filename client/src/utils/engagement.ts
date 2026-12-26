import { useEffect, useState } from 'react';
const API = import.meta.env.VITE_API_URL || 'http://localhost:4000';
let all: Promise<any> | null = null;
export function useProjectEngagement(id: string, _base?: number) {
  const mine = JSON.parse(localStorage.getItem('r-' + id) || '{}');
  const [s, setS] = useState({ liked: !!mine.liked, rating: mine.stars || 0, likes: 0 });
  useEffect(() => { (all ||= fetch(API + '/api/reactions').then(r => r.json())).then(r => setS(x => ({ ...x, likes: r[id]?.likes || 0 }))).catch(() => { all = null; }); }, [id]);
  const send = async (next: { liked: boolean; rating: number }) => {
    try {
      const r = await fetch(API + '/api/react', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id, liked: next.liked, stars: next.rating }) });
      if (!r.ok) return;
      const { likes } = await r.json(); all = null;
      localStorage.setItem('r-' + id, JSON.stringify({ liked: next.liked, stars: next.rating })); setS({ ...next, likes });
    } catch { /* offline: leave as it was */ }
  };
  return { ...s, toggleLike: () => send({ liked: !s.liked, rating: s.rating }), rate: (n: number) => send({ liked: s.liked, rating: n }) };
}
