// Shared building blocks of the portal.
import { createContext, useContext, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { ReactNode } from 'react';
import { CheckCircle2, AlertTriangle, X, ExternalLink, Download, FileText, Image as ImageIcon, Link2, Paperclip, Star, Inbox, Send } from 'lucide-react';
import { img } from '../utils/img';
import { call, download, fetchBlob, progressStore } from './api';

export type Portal = {
  d: any; load: () => Promise<void>; admin: boolean; me: any;
  go: (view: string, id?: string | number) => void; view: string; id: string;
  who: (id: number) => string; run: (fn: () => Promise<any>, done?: string) => Promise<boolean>;
};
export const PortalContext = createContext<Portal>(null as any);
export const usePortal = () => useContext(PortalContext);

/* ---------- toasts and dialogs ---------- */
type Toast = { id: number; text: string; bad?: boolean };
type Dialog = { title: string; text?: string; fields?: Field[]; ok?: string; danger?: boolean; copy?: string; done: (v: any) => void };
type Field = { name: string; label: string; value?: string; type?: string; options?: string[]; required?: boolean };
let toasts: Toast[] = [], dialog: Dialog | null = null;
const subs = new Set<() => void>(), emit = () => subs.forEach(f => f());
const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
export function toast(text: string, bad = false) {
  const id = Date.now() + Math.random(); toasts = [...toasts, { id, text, bad }]; emit();
  setTimeout(() => { toasts = toasts.filter(t => t.id !== id); emit(); }, bad ? 7000 : 3500);
}
const open = (d: Omit<Dialog, 'done'>) => new Promise<any>(done => { dialog = { ...d, done: v => { dialog = null; emit(); done(v); } }; emit(); });
export const ask = (title: string, text?: string, ok = 'Yes, continue', danger = false): Promise<boolean> => open({ title, text, ok, danger }).then(Boolean);
export const form = (title: string, fields: Field[], ok = 'Save', text?: string): Promise<Record<string, string> | null> => open({ title, fields, ok, text });
export const showLink = (title: string, link: string, emailed: boolean) =>
  open({ title, text: emailed ? 'Sent to them. You can also copy the link.' : 'Email is not set up, so copy this link and send it to them.', copy: link, ok: 'Done' });

export function Feedback() {
  const list = useSyncExternalStore(subscribe, () => toasts);
  const d = useSyncExternalStore(subscribe, () => dialog);
  const p = useSyncExternalStore(progressStore.subscribe, progressStore.get);
  return <>
    {p.active > 0 && <div className={'yp-bar' + (p.percent === null ? ' endless' : '')} role="progressbar" aria-label={p.label || 'Working'} aria-valuenow={p.percent ?? undefined}><i style={p.percent === null ? undefined : { width: p.percent + '%' }} /></div>}
    {p.percent !== null && <div className="yp-uploading">{p.label} {p.percent}%</div>}
    <div className="yp-toasts" role="status" aria-live="polite">{list.map(t => <div key={t.id} className={t.bad ? 'bad' : ''}>{t.bad ? <AlertTriangle size={16} /> : <CheckCircle2 size={16} />}{t.text}</div>)}</div>
    {d && <Modal title={d.title} onClose={() => d.done(null)} small>
      <form onSubmit={e => { e.preventDefault(); d.done(d.fields ? Object.fromEntries(new FormData(e.currentTarget)) : true); }}>
        {d.text && <p className="pre">{d.text}</p>}
        {d.fields?.map(f => <label key={f.name}>{f.label}
          {f.options ? <select name={f.name} defaultValue={f.value}>{f.options.map(o => <option key={o}>{o}</option>)}</select>
            : f.type === 'textarea' ? <textarea name={f.name} rows={5} defaultValue={f.value} required={f.required} />
              : <input name={f.name} type={f.type || 'text'} defaultValue={f.value} required={f.required} autoFocus />}</label>)}
        {d.copy && <div className="row"><input readOnly value={d.copy} aria-label="Link" onFocus={e => e.target.select()} /><button type="button" className="ghost" onClick={() => navigator.clipboard.writeText(d.copy!).then(() => toast('Copied'))}>Copy</button></div>}
        <div className="actions end">{!d.copy && <button type="button" className="ghost" onClick={() => d.done(null)}>Cancel</button>}<button className={d.danger ? 'danger' : ''}>{d.ok}</button></div>
      </form>
    </Modal>}
  </>;
}

/* ---------- layout pieces ---------- */
export function Modal({ title, children, onClose, small, side }: { title: ReactNode; children: ReactNode; onClose: () => void; small?: boolean; side?: boolean }) {
  const ref = useRef<HTMLDivElement>(null), close = useRef(onClose); close.current = onClose;
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    ref.current?.focus({ preventScroll: true });
    const key = (e: KeyboardEvent) => { const all = document.querySelectorAll('.yp-modal'); if (e.key === 'Escape' && all[all.length - 1] === ref.current) close.current(); };
    window.addEventListener('keydown', key);
    return () => { window.removeEventListener('keydown', key); before?.focus?.({ preventScroll: true }); };
  }, []);
  return <div className={'yp-veil' + (side ? ' side' : '')} onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
    <div ref={ref} tabIndex={-1} role="dialog" aria-modal="true" className={'yp-modal' + (small ? ' small' : '') + (side ? ' drawer' : '')}>
      <header><h2>{title}</h2><button type="button" className="icon" aria-label="Close" onClick={onClose}><X size={18} /></button></header>
      <div className="body">{children}</div>
    </div>
  </div>;
}
export const Head = ({ title, sub, children }: { title: string; sub?: ReactNode; children?: ReactNode }) =>
  <div className="yp-head"><div><h1>{title}</h1>{sub && <p className="muted">{sub}</p>}</div><div className="actions">{children}</div></div>;
export const Empty = ({ text, children }: { text: string; children?: ReactNode }) => <div className="empty"><Inbox size={28} /><p>{text}</p>{children}</div>;
const TONE: Record<string, string> = { assigned: 'grey', received: 'blue', started: 'blue', submitted: 'amber', approved: 'green', paying: 'amber', paid: 'green', failed: 'red', open: 'purple', overdue: 'red', active: 'blue', live: 'green', done: 'green', planning: 'purple', 'on hold': 'amber', archived: 'grey', planned: 'grey', doing: 'blue', blocked: 'red', urgent: 'red', high: 'amber', closed: 'grey' };
export const Badge = ({ text, tone }: { text: ReactNode; tone?: string }) => <span className={'badge ' + (tone || TONE[String(text)] || 'grey')}>{text}</span>;
export const Avatar = ({ u, size = 36 }: { u: any; size?: number }) => u?.photo
  ? <img className="avatar" src={img(u.photo)} alt="" style={{ width: size, height: size }} />
  : <span className="avatar" style={{ width: size, height: size, fontSize: size * .38 }} aria-hidden="true">{String(u?.name || '?').split(' ').map(x => x[0]).slice(0, 2).join('').toUpperCase()}</span>;
export const Stat = ({ icon, label, value, onClick, tone }: { icon: ReactNode; label: string; value: ReactNode; onClick?: () => void; tone?: string }) =>
  <button type="button" className={'stat ' + (tone || '')} onClick={onClick} disabled={!onClick}><span>{icon}</span><div><b>{value}</b><small>{label}</small></div></button>;
export const Meter = ({ value, max, label }: { value: number; max: number; label?: string }) => {
  const pc = max ? Math.round(value / max * 100) : 0;
  return <div className="meter" title={`${pc}%`}><div><i style={{ width: pc + '%' }} /></div><small>{label ?? `${value} of ${max} done`}</small></div>;
};
export const Bars = ({ data, unit = '' }: { data: [string, number][]; unit?: string }) => {
  const max = Math.max(1, ...data.map(x => x[1]));
  return data.length ? <div className="bars">{data.map(([k, v]) => <div key={k}><span title={k}>{k}</span><div><i style={{ width: v / max * 100 + '%' }} /></div><b>{unit}{v.toLocaleString()}</b></div>)}</div> : <p className="muted">No data yet.</p>;
};
export const Tabs = ({ items, value, onChange }: { items: [string, string, number?][]; value: string; onChange: (v: string) => void }) =>
  <div className="tabs" role="tablist">{items.map(([k, l, n]) => <button type="button" role="tab" aria-selected={k === value} key={k} onClick={() => onChange(k)}>{l}{!!n && <em>{n}</em>}</button>)}</div>;

export function Pick({ name, options, value = [], label }: { name: string; label: string; options: (string | { id: string | number; label: string })[]; value?: (string | number)[] }) {
  const [on, setOn] = useState<string[]>(value.map(String).filter(Boolean));
  const list = options.map(o => typeof o === 'object' ? o : { id: o, label: o });
  // keep values that are no longer offered, so saving does not silently drop them
  for (const v of on) if (!list.some(o => String(o.id) === v)) list.push({ id: v, label: v });
  return <fieldset className="pick"><legend>{label}{on.length > 0 && <em>{on.length} selected</em>}</legend>
    {list.map(o => { const k = String(o.id), sel = on.includes(k); return <label key={k} className={sel ? 'on' : ''}><input type="checkbox" name={name} value={k} checked={sel} onChange={() => setOn(sel ? on.filter(x => x !== k) : [...on, k])} />{o.label}</label>; })}
    {!list.length && <span className="muted">Nothing to choose yet.</span>}</fieldset>;
}

export const LinkList = ({ text }: { text?: string }) => {
  const links = String(text || '').split(/\s+/).filter(x => /^https?:\/\//.test(x));
  if (!links.length) return null;
  return <div className="links">{links.map(l => { let host = l; try { const u = new URL(l); host = u.hostname.replace(/^www\./, '') + (u.pathname.length > 1 ? u.pathname.slice(0, 30) : ''); } catch { /* keep the text */ } return <a key={l} href={l} target="_blank" rel="noreferrer"><Link2 size={14} />{host}<ExternalLink size={12} /></a>; })}</div>;
};

export const Stars = ({ n }: { n: number }) => <span className="stars" aria-label={`${n} out of 5`}>{[1, 2, 3, 4, 5].map(i => <Star key={i} size={14} fill={i <= n ? 'currentColor' : 'none'} />)}</span>;

/* ---------- file preview ---------- */
const TYPES: Record<string, string> = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif', pdf: 'application/pdf', mp4: 'video/mp4', webm: 'video/webm', mp3: 'audio/mpeg', wav: 'audio/wav' };
const TEXT = /\.(txt|md|csv|json|log|js|ts|tsx|jsx|py|java|c|cpp|css|sql|yml|yaml|xml|html|svg|sh)$/i;
export function FileChip({ path, name }: { path: string; name: string }) {
  const [view, setView] = useState<{ url: string; type: string; text?: string; blob: Blob; name: string } | null>(null);
  const shown = name.replace(/^\d{13}-/, '');
  async function show() {
    try {
      const raw = await fetchBlob(path), ext = shown.split('.').pop()!.toLowerCase();
      // The type is chosen here from a fixed list, so an uploaded page can never run as one.
      const type = TYPES[ext] || (TYPES_BY_MIME.has(raw.type) && shown.indexOf('.') < 0 ? raw.type : '');
      const blob = new Blob([raw], { type: type || 'application/octet-stream' });
      const text = !type && TEXT.test(shown) && raw.size < 500_000 ? await raw.text() : undefined;
      setView({ url: URL.createObjectURL(blob), type, text, blob, name: shown });
    } catch (e: any) { toast(e.message, true); }
  }
  useEffect(() => () => { if (view) URL.revokeObjectURL(view.url); }, [view]);
  return <>
    <button type="button" className="chip" onClick={show}>{/\.(png|jpe?g|webp|gif)$/i.test(shown) ? <ImageIcon size={14} /> : /\.pdf$/i.test(shown) ? <FileText size={14} /> : <Paperclip size={14} />}{shown}</button>
    {view && <Modal title={view.name} onClose={() => setView(null)}>
      <div className="actions"><button type="button" onClick={() => download(view.blob, view.name)}><Download size={15} />Download</button>
        {view.type && <a className="btn ghost" href={view.url} target="_blank" rel="noreferrer"><ExternalLink size={15} />Open in new tab</a>}</div>
      {view.type.startsWith('image/') ? <img className="preview" src={view.url} alt={view.name} />
        : view.type === 'application/pdf' ? <iframe className="preview" src={view.url} title={view.name} />
          : view.type.startsWith('video/') ? <video className="preview" src={view.url} controls />
            : view.type.startsWith('audio/') ? <audio src={view.url} controls />
              : view.text !== undefined ? <pre className="preview">{view.text}</pre> : <p className="muted">This type cannot be previewed. Download it to open.</p>}
    </Modal>}
  </>;
}
const TYPES_BY_MIME = new Set(Object.values(TYPES));

/* ---------- a conversation where a message can go to everyone or one person ---------- */
export function Talk({ items, people, onSend, group = 0, empty, extra }: { items: any[]; people: { id: number; name: string }[]; onSend: (body: string, to: string) => Promise<any>; group?: number; empty?: string; extra?: (m: any) => ReactNode }) {
  const { me, who, run } = usePortal();
  const [to, setTo] = useState('');
  const [busy, setBusy] = useState(false);
  const others = people.filter((p, i) => p.id !== me.id && people.findIndex(x => x.id === p.id) === i);
  const chosen = to === 'all' || others.some(p => String(p.id) === to) ? to : '';
  return <>
    {items.map(m => <div className={'msg' + (m.uid === me.id ? ' mine' : '') + (m.to_uid ? ' private' : '')} key={m.id}>
      <small>{who(m.uid) || 'Admin'}{m.to_uid ? ` → ${m.to_uid === me.id ? 'you' : who(m.to_uid)} (private)` : ''} · {time(m.at)}
        {m.uid !== me.id && others.some(p => p.id === m.uid) && <button type="button" className="link" onClick={() => setTo(String(m.uid))}>reply</button>}</small>
      {m.body.startsWith('My location: https://maps.google.com/?q=') ? <a href={m.body.slice(13)} target="_blank" rel="noreferrer">Location check-in</a> : <p>{m.body}</p>}
      {extra?.(m)}</div>)}
    {!items.length && empty && <p className="muted">{empty}</p>}
    <form className="talk" onSubmit={async e => {
      e.preventDefault(); const f = e.currentTarget, body = String(new FormData(f).get('body')); setBusy(true);
      if (await run(() => onSend(body, chosen))) f.reset();
      setBusy(false);
    }}>
      {others.length > 0 && <select value={chosen} onChange={e => setTo(e.target.value)} aria-label="Send to">
        <option value="">To: everyone here</option>{group > 1 && <option value="all">To: all {group} people on this job</option>}{others.map(p => <option key={p.id} value={p.id}>Only {p.name}</option>)}</select>}
      <input name="body" required placeholder={chosen && chosen !== 'all' ? 'Private message' : 'Write a message'} aria-label="Message" />
      <button disabled={busy} aria-label="Send"><Send size={15} /></button>
    </form>
  </>;
}

/* ---------- a form that posts, reloads and reports ---------- */
export function ActionForm({ onSubmit, children, done, reset = true, className = '' }: { onSubmit: (v: any, fd: FormData) => Promise<any>; children: ReactNode; done?: string; reset?: boolean; className?: string }) {
  const { run } = usePortal();
  const [busy, setBusy] = useState(false);
  return <form className={className} onSubmit={async e => {
    e.preventDefault(); const f = e.currentTarget, fd = new FormData(f);
    setBusy(true);
    if (await run(() => onSubmit(Object.fromEntries(fd), fd), done) && reset) f.reset();
    setBusy(false);
  }}><fieldset disabled={busy} className="plain">{children}</fieldset></form>;
}
export const post = (url: string, body: any) => call(url, body);
export const day = (s?: string) => s ? new Date(s.length === 10 ? s + 'T12:00:00' : s.replace(' ', 'T') + (s.includes('T') ? '' : 'Z')).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
export const time = (s?: string) => s ? new Date(s.replace(' ', 'T') + (s.includes('T') ? '' : 'Z')).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '';
export const money = (n: number) => 'KES ' + Number(n || 0).toLocaleString();
