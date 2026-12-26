import { useEffect, useState } from 'react';
export function Social() {
  const [links, setLinks] = useState<{ name: string; url: string }[]>([]);
  useEffect(() => { fetch((import.meta.env.VITE_API_URL || 'http://localhost:4000') + '/api/social').then(r => r.json()).then(setLinks).catch(() => {}); }, []);
  return <p style={{ display: 'flex', flexWrap: 'wrap', gap: 16, justifyContent: 'center' }}>{links.map(l => <a key={l.name} href={l.url} target="_blank" rel="noreferrer">{l.name}</a>)}</p>;
}
