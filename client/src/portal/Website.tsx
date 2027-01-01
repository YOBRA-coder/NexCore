import { useEffect, useState } from 'react';
import { Plus, Trash2, Eye, EyeOff, ImagePlus } from 'lucide-react';
import { API, call, uploadImage } from './api';
import { usePortal, Head, Empty, Badge, Tabs, ActionForm, ask, toast } from './ui';
import { PROJECTS, ARTICLES, JOBS, SERVICES, TEAM, SKILLS, STACK, PARTNERS } from '../utils/data';
import { img } from '../utils/img';

const KINDS: [string, string, any[], any][] = [
  ['project', 'Products', PROJECTS, { name: '', category: '', status: 'live', tagline: '', description: '', url: '', image: '', tags: [], stats: [], accent: '#2f6fe4', icon: '✦' }],
  ['article', 'Articles', ARTICLES, { title: '', excerpt: '', category: '', date: '', readTime: '4 min', author: '', authorRole: '', featured: false, image: '', content: '', accent: '#2f6fe4' }],
  ['job', 'Careers', JOBS, { title: '', department: '', type: 'Full time', location: 'Remote', level: '', description: '', responsibilities: [], requirements: [], accent: '#2f6fe4', icon: '💼' }],
  ['service', 'Services', SERVICES, { title: '', subtitle: '', description: '', features: [], price: '', accent: '#2f6fe4', icon: '✦' }],
  ['member', 'Founder and leaders', TEAM, { name: '', role: '', bio: '', founder: true, image: '', link: '' }],
  ['partner', 'Partners', PARTNERS, { name: '', about: '', url: '', image: '' }],
  ['skill', 'Skills', SKILLS, { title: '' }],
  ['stack', 'Tech stack', STACK, { title: '' }],
];
const LABEL: Record<string, string> = { url: 'Link', image: 'Image', readTime: 'Read time', authorRole: 'Author role', content: 'Article text (Markdown)', tags: 'Tags (one per line)', features: 'Features (one per line)', responsibilities: 'Responsibilities (one per line)', requirements: 'Requirements (one per line)', stats: 'Figures (one per line, like “Users: 500”)', founder: 'Mark as founder', featured: 'Featured' };
const HIDDEN = ['id', 'hidden', 'pos', 'images', 'gradient'];
const long = ['content', 'description', 'bio', 'excerpt', 'about'];

function Editor({ kind, item, blank, onDone }: { kind: string; item: any; blank: any; onDone: (id: string) => void }) {
  const template = { ...blank, ...item };
  const fields = Object.keys(template).filter(f => !HIDDEN.includes(f) && typeof template[f] !== 'function' && !template[f]?.$$typeof);
  const [image, setImage] = useState<string>(item?.image || item?.images?.fallback || '');
  const [content, setContent] = useState<string>(item?.content || '');
  const show = (f: string) => { const v = template[f]; if (f === 'stats') return (v || []).map((s: any) => `${s.label}: ${s.value}`).join('\n'); return Array.isArray(v) ? v.join('\n') : typeof v === 'object' ? JSON.stringify(v) : String(v ?? ''); };
  const pickImage = async (file?: File) => { if (!file) return; try { setImage(await uploadImage(file)); toast('Image ready. Save to publish it.'); } catch (e: any) { toast(e.message, true); } };
  const insert = async (files: FileList | null) => {
    for (const f of Array.from(files || [])) try { const url = await uploadImage(f); setContent(c => `${c}\n\n![${f.name.replace(/\.\w+$/, '')}](${API}${url})\n`); } catch (e: any) { toast(`${f.name}: ${e.message}`, true); }
  };
  return <ActionForm reset={false} done="Saved. It shows on the website after a reload." className="card" onSubmit={async (_, fd) => {
    const out: any = { id: item?.id || '' };
    for (const f of fields) {
      const raw = String(fd.get(f) ?? ''), t = template[f];
      if (f === 'image') { out.image = image; if (item?.images && image !== item.images.fallback) out.images = null; }
      else if (f === 'content') out.content = content;
      else if (f === 'stats') out.stats = raw.split('\n').filter(x => x.includes(':')).map(x => ({ label: x.split(':')[0].trim(), value: x.slice(x.indexOf(':') + 1).trim() }));
      else if (typeof t === 'boolean') out[f] = fd.has(f);
      else if (Array.isArray(t)) out[f] = raw.split('\n').map(x => x.trim()).filter(Boolean);
      else if (t && typeof t === 'object') out[f] = raw ? JSON.parse(raw) : undefined;
      else out[f] = raw;
    }
    await call('/api/content', { kind, item: out, hidden: fd.has('_hidden') });
    onDone(out.id || String(out.title || out.name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''));
  }}>
    {fields.map(f => f === 'image' ? <div key={f} className="image-field"><span>Image</span>{image ? <img src={img(image)} alt="" /> : <div className="no-image"><ImagePlus size={24} /></div>}
      <div><input type="file" accept="image/png,image/jpeg,image/webp" aria-label="Upload image" onChange={e => pickImage(e.target.files?.[0])} /><input aria-label="Image address" value={image} placeholder="or paste an image address" onChange={e => setImage(e.target.value)} />{image && <button type="button" className="link" onClick={() => setImage('')}>Remove image</button>}</div></div>
      : typeof template[f] === 'boolean' ? <label key={f} className="inline-label"><input type="checkbox" name={f} defaultChecked={!!template[f]} />{LABEL[f] || f}</label>
        : <label key={f}>{LABEL[f] || f[0].toUpperCase() + f.slice(1)}
          {f === 'content' ? <><textarea rows={16} value={content} onChange={e => setContent(e.target.value)} /><span className="row">Add pictures into the text<input type="file" multiple accept="image/png,image/jpeg,image/webp" onChange={e => { insert(e.target.files); e.target.value = ''; }} /></span></>
            : long.includes(f) || Array.isArray(template[f]) || typeof template[f] === 'object' ? <textarea name={f} rows={4} defaultValue={show(f)} />
              : <input name={f} defaultValue={show(f)} required={f === 'title' || f === 'name'} />}</label>)}
    <label className="inline-label"><input name="_hidden" type="checkbox" defaultChecked={item?.hidden} />Hide from the website</label>
    <div className="actions"><button>Save</button>{item && <button type="button" className="danger" onClick={async () => { if (!await ask('Delete this permanently?', item.title || item.name, 'Delete', true)) return; try { await call('/api/content/delete', { kind, id: item.id }); toast('Deleted'); onDone(''); } catch (e: any) { toast(e.message, true); } }}><Trash2 size={14} />Delete</button>}</div>
  </ActionForm>;
}

export function Website() {
  const { run } = usePortal();
  const [tab, setTab] = useState('project');
  const [rows, setRows] = useState<any[] | null>(null);
  const [pick, setPick] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  const load = () => call('/api/content').then(r => { setRows(r); setVersion(v => v + 1); }).catch(e => toast(e.message, true));
  useEffect(() => { load(); }, []);
  if (!rows) return <p className="muted">Loading website content…</p>;
  const text = (id: string) => rows.find(r => r.kind === 'text' && r.item.id === id)?.item.value ?? '';
  const setText = async (id: string, value: string) => { await call('/api/content', { kind: 'text', item: { id, title: id, value } }); await load(); };
  const kind = KINDS.find(k => k[0] === tab);
  const items = kind ? rows.filter(r => r.kind === tab).map(r => r.item) : [];
  const current = items.find(x => x.id === pick);
  return <>
    <Head title="Website" sub="What visitors see at yobbytech.com." />
    <Tabs value={tab} onChange={t => { setTab(t); setPick(null); }} items={[...KINDS.map(k => [k[0], k[1], rows.filter(r => r.kind === k[0]).length] as [string, string, number]), ['page', 'Page text and switches']]} />
    {kind ? <div className="split">
      <div className="list"><button type="button" className={pick === '' ? 'on' : ''} onClick={() => setPick('')}><Plus size={14} />Add new</button>
        {items.map(x => <button type="button" key={x.id} className={pick === x.id ? 'on' : ''} onClick={() => setPick(x.id)}>{(x.image || x.images?.fallback) && <img src={img(x.image || x.images.fallback)} alt="" />}<span>{x.title || x.name}</span>{x.hidden ? <EyeOff size={14} /> : <Eye size={14} />}</button>)}</div>
      <div>{pick === null ? <Empty text="Choose an item to edit, or add a new one." /> : <Editor key={tab + pick + (current ? version : '')} kind={tab} item={current} blank={kind[3]} onDone={async id => { await load(); setPick(id || null); }} />}</div>
    </div> : <div className="cards wide">
      <div className="card"><h3>Switches</h3>{[['promo_show', 'Show the offer banner'], ['animations', 'Website animations'], ['reviews_show', 'Show client feedback']].map(([id, label]) => <label key={id} className="inline-label"><input type="checkbox" checked={text(id) !== 'no'} onChange={e => run(() => setText(id, e.target.checked ? 'yes' : 'no'), 'Saved')} />{label}</label>)}
        <label>Homepage transition<select value={text('hero_style') || 'camo'} onChange={e => run(() => setText('hero_style', e.target.value), 'Saved')}><option value="camo">Camouflage</option><option value="morph">Soft morph</option><option value="wipe">Light sweep</option></select></label></div>
      <div className="card"><h3>Page text</h3><ActionForm key={version} reset={false} done="Saved" onSubmit={async v => { for (const [k, val] of Object.entries(v)) if (val !== text(k)) await call('/api/content', { kind: 'text', item: { id: k, title: k, value: val } }); await load(); }}>
        {[['headline', 'Homepage headline'], ['intro', 'Homepage introduction'], ['about', 'About us'], ['email', 'Public email'], ['phone', 'Phone'], ['location', 'Location'], ['reply', 'Reply promise'], ['nda', 'Confidentiality line'], ['card_terms', 'Staff card terms']].map(([id, l]) => <label key={id}>{l}{['intro', 'about', 'card_terms'].includes(id) ? <textarea name={id} rows={3} defaultValue={text(id)} /> : <input name={id} defaultValue={text(id)} />}</label>)}<button>Save text</button></ActionForm></div>
      <Social />
    </div>}
  </>;
}
function Social() {
  const [list, setList] = useState<any[]>([]);
  const load = () => call('/api/social', undefined, undefined, true).then(setList).catch(() => {});
  useEffect(() => { load(); }, []);
  return <div className="card"><h3>Social media links</h3>{list.map(x => <div className="entry" key={x.name}><span><b>{x.name}</b> <span className="muted">{x.url}</span></span></div>)}
    <ActionForm done="Saved" onSubmit={async v => { await call('/api/social', v); await load(); }}><label>Platform<select name="name">{['Facebook', 'X', 'Instagram', 'LinkedIn', 'YouTube', 'TikTok', 'WhatsApp', 'GitHub'].map(n => <option key={n}>{n}</option>)}</select></label><label>Page address (leave empty to remove)<input name="url" type="url" /></label><button>Save link</button></ActionForm>
    <Badge text="shown in the website footer" /></div>;
}
