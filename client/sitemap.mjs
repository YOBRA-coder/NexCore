// Runs before each build: adds admin-managed pages to the sitemap and drops hidden ones.
import { readFileSync, writeFileSync } from 'node:fs';
const file = new URL('./public/sitemap.xml', import.meta.url);
try {
  const res = await fetch((process.env.VITE_API_URL || 'http://localhost:4000') + '/api/content', { signal: AbortSignal.timeout(8000) });
  let xml = readFileSync(file, 'utf8');
  const rows = await res.json();
  writeFileSync(new URL('./public/content.json', import.meta.url), JSON.stringify(rows));
  for (const { kind, item } of rows) {
    const path = { article: 'articles', job: 'careers' }[kind];
    if (!path) continue;
    const loc = `https://yobbytech.com/${path}/${item.id}`;
    xml = xml.replace(new RegExp(`\\s*<url>\\s*<loc>${loc}</loc>[\\s\\S]*?</url>`, 'g'), '');
    if (!item.hidden) xml = xml.replace('</urlset>', `  <url>\n    <loc>${loc}</loc>\n    <priority>0.7</priority>\n  </url>\n</urlset>`);
  }
  writeFileSync(file, xml);
} catch { console.warn('Sitemap: API unreachable, keeping the existing file'); }
