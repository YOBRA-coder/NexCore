import { PROJECTS, ARTICLES, JOBS, SERVICES, TEAM, SKILLS, STACK, PARTNERS } from './data';
import { T } from './text';
import { img } from './img';
const API = import.meta.env.VITE_API_URL || 'http://localhost:4000';
const json = async (url: string) => (await fetch(url, { signal: AbortSignal.timeout(4000) })).json();

// The database is the source. If the API is down: last copy seen, then the build-time snapshot.
export async function loadContent() {
  let rows: { kind: string; item: any }[] | null = null;
  try { rows = await json(API + '/api/content'); localStorage.setItem('content', JSON.stringify(rows)); }
  catch { try { rows = JSON.parse(localStorage.getItem('content') || 'null') || await json('/content.json'); } catch { /* built-in copy */ } }
  if (!rows?.some(r => r.kind === '_seeded')) return;
  const lists: Record<string, any[]> = { project: PROJECTS, article: ARTICLES, job: JOBS, service: SERVICES, member: TEAM, skill: SKILLS, stack: STACK, partner: PARTNERS };
  const blank = Object.fromEntries(Object.entries(lists).map(([k, l]) => [k, Object.fromEntries(Object.entries(typeof l[0] === 'object' ? l[0] : {}).filter(([, v]) => Array.isArray(v) || typeof v === 'string').map(([f, v]) => [f, Array.isArray(v) ? [] : '']))]));
  // Skills and stack arrived in a later seed: keep the built-in ones until the server has them.
  const later = rows.some(r => r.kind === '_seeded2');
  Object.entries(lists).forEach(([k, l]) => { if (later || (k !== 'skill' && k !== 'stack')) l.splice(0); });
  rows.filter(r => r.kind === 'text').forEach(r => { T[r.item.id] = r.item.value; });
  document.documentElement.classList.toggle('still', T.animations === 'no');
  for (const { kind, item } of rows) {
    if (!lists[kind] || item.hidden) continue;
    if (item.image) item.image = img(item.image);
    // an article saved with only one uploaded image still gets its header picture
    if (kind === 'article') {
      if (!item.images && item.image) item.images = { fallback: item.image };
      else if (item.images) item.images = Object.fromEntries(Object.entries(item.images).map(([k, v]) => [k, img(v as string)]));
      if (item.content) item.content = item.content.replace(/\]\((?:https?:\/\/[^/)]+)?\/img\//g, `](${API}/img/`);
    }
    lists[kind].push(kind === 'skill' || kind === 'stack' ? item.title : { ...blank[kind], date: '', posted: 'New', ...item });
  }
}
