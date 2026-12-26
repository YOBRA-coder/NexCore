import { useEffect, useState } from 'react';
import { PROJECTS, ARTICLES, JOBS, SERVICES, TEAM, SKILLS, STACK } from '../utils/data';
const KINDS: Record<string, any> = { project: PROJECTS, article: ARTICLES, job: JOBS, service: SERVICES, member: TEAM, skill: SKILLS, stack: STACK, text: [] };
const BLANK: Record<string, any> = { member: { name: '', role: '', bio: '', image: '' }, skill: { title: '' }, stack: { title: '' }, text: { title: '', value: '' } };
const key = (x: any) => x.id || x.title || x.name;
const long = ['content', 'description', 'bio', 'excerpt'];

export function ContentManager({ call }: any) {
  const [kind, setKind] = useState('project');
  const [rows, setRows] = useState<any[]>([]);
  const [pick, setPick] = useState('');
  const [note, setNote] = useState('');
  const load = () => call('/api/content').then(setRows);
  useEffect(() => { load(); }, []);
  const items = new Map<string, any>(rows.some(r => r.kind === '_seeded') ? [] : KINDS[kind].map((x: any) => [key(x), x]));
  rows.filter(r => r.kind === kind).forEach(r => items.set(r.item.id, { ...items.get(r.item.id), ...r.item }));
  const current = items.get(pick);
  const template = { ...(BLANK[kind] || KINDS[kind][0] || { title: '', description: '', image: '' }), ...current };
  const fields = Object.keys(template).filter(f => !['id', 'hidden', 'pos'].includes(f) && !template[f]?.$$typeof && typeof template[f] !== 'function');
  const isList = (v: any) => Array.isArray(v) && v.every(x => typeof x === 'string');
  const show = (v: any) => !current ? '' : isList(v) ? v.join('\n') : typeof v === 'object' ? JSON.stringify(v) : String(v ?? '');

  async function save(e: any) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    try {
      const item: any = { id: pick };
      for (const f of fields) {
        const raw = String(form.get(f) ?? ''), type = template[f];
        item[f] = isList(type) ? raw.split('\n').map(x => x.trim()).filter(Boolean)
          : typeof type === 'object' ? (raw ? JSON.parse(raw) : Array.isArray(type) ? [] : undefined)
          : typeof type === 'boolean' ? raw === 'true' : raw;
      }
      const file = form.get('_file') as File;
      if (file?.size) item.image = (await call('/api/image?name=' + encodeURIComponent(file.name), undefined, file)).url;
      await call('/api/content', { kind, item, hidden: form.get('_hidden') === 'on' });
      await load(); setNote('Saved. Reload the website to see it.');
    } catch (x: any) { setNote(x.message); }
  }
  return <>
    <h2>Website content</h2>
    <select value={kind} onChange={e => { setKind(e.target.value); setPick(''); }}>{Object.keys(KINDS).map(k => <option key={k} value={k}>{k === 'job' ? 'careers' : k === 'member' ? 'team members' : k + 's'}</option>)}</select>
    <p>{items.size} items. Choose one to edit or delete.</p>
    <div>{[['', { title: '+ Add new' }], ...items].map(([id, x]: any) => <button type="button" key={id} aria-pressed={pick === id} style={{ opacity: pick === id ? 1 : .7 }} onClick={() => { setPick(id); setNote(''); }}>{x.title || x.name}{x.hidden ? ' (hidden)' : ''}</button>)}</div>
    <p role="status">{note}</p>
    <form key={kind + pick + rows.length} onSubmit={save}>
      {fields.map(f => <label key={f} style={{ display: 'block' }}>{f}
        {long.includes(f) || (template[f] && typeof template[f] === 'object')
          ? <textarea name={f} rows={f === 'content' ? 14 : 4} defaultValue={show(template[f])} style={{ display: 'block', width: '100%' }} />
          : <input name={f} defaultValue={show(template[f])} style={{ display: 'block', width: '100%', padding: 8 }} />}</label>)}
      <label>Upload image <input name="_file" type="file" accept="image/png,image/jpeg,image/webp" /></label><br />
      <label><input name="_hidden" type="checkbox" defaultChecked={current?.hidden} /> Hide from website</label><br /><button>Save</button>
      {current && <button type="button" onClick={async () => { if (!confirm('Delete this permanently?')) return; try { await call('/api/content/delete', { kind, id: pick }); setPick(''); await load(); setNote('Deleted.'); } catch (x: any) { setNote(x.message); } }}>Delete</button>}
    </form>
  </>;
}
