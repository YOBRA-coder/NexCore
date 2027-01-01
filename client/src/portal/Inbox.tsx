// Clients, website enquiries and feedback, and the client's own page.
import { useState } from 'react';
import { Trash2, Pencil, Send, UserPlus, Check, Share2 } from 'lucide-react';
import { call, fetchBlob, download } from './api';
import { usePortal, Head, Empty, Badge, Avatar, Tabs, Stars, Meter, Stat, ActionForm, ask, form, showLink, toast, day, time } from './ui';
import { sendReset } from './People';

export function Clients() {
  const { d, run, load, who, id } = usePortal();
  const [tab, setTab] = useState(id || 'feedback');
  const pending = d.reviews.filter((r: any) => !r.approved), news = d.enquiries.filter((e: any) => !e.done);
  const approved = d.reviews.filter((r: any) => r.approved);
  const avg = d.reviews.length ? (d.reviews.reduce((n: number, r: any) => n + r.stars, 0) / d.reviews.length).toFixed(1) : '—';
  const clients = d.users.filter((u: any) => u.role === 'client');
  const edit = async (r: any) => { const v = await form('Edit feedback', [{ name: 'name', label: 'Name shown', value: r.name, required: true }, { name: 'company', label: 'Company', value: r.company }, { name: 'stars', label: 'Stars', options: ['5', '4', '3', '2', '1'], value: String(r.stars) }, { name: 'body', label: 'Feedback', type: 'textarea', value: r.body, required: true }]); if (v) run(() => call('/api/review/save', { ...v, uid: r.uid }), 'Saved'); };
  const link = location.origin + '/feedback';
  return <>
    <Head title="Clients and feedback"><button className="ghost" onClick={() => navigator.clipboard.writeText(link).then(() => toast('Feedback link copied: ' + link))}><Share2 size={15} />Copy feedback link</button></Head>
    <div className="stats"><Stat icon={<Check size={18} />} label="Waiting for approval" value={pending.length} tone={pending.length ? 'warn' : ''} onClick={() => setTab('feedback')} /><Stat icon={<Check size={18} />} label="Average rating" value={avg} /><Stat icon={<Check size={18} />} label="Shown on website" value={approved.length} /><Stat icon={<Check size={18} />} label="New enquiries" value={news.length} tone={news.length ? 'warn' : ''} onClick={() => setTab('enquiries')} /></div>
    <Tabs value={tab} onChange={setTab} items={[['feedback', 'Feedback', pending.length], ['enquiries', 'Enquiries', news.length], ['clients', 'Client portal', clients.length]]} />
    {tab === 'feedback' && (d.reviews.length ? <div className="cards">{d.reviews.map((r: any) => <div className="card" key={r.uid}>
      <div className="row between"><b>{r.name}{r.company && <small className="muted"> · {r.company}</small>}</b><Badge text={r.approved ? 'on website' : 'waiting'} tone={r.approved ? 'green' : 'amber'} /></div>
      <Stars n={r.stars} /><p className="pre">{r.body}</p><small className="muted">{r.at ? time(r.at) : ''}{r.uid < 0 ? ' · from a website visitor' : ' · from a client'}</small>
      <div className="actions"><button className={r.approved ? 'ghost' : ''} onClick={() => run(() => call('/api/review/approve', { uid: r.uid, on: !r.approved }), r.approved ? 'Hidden from website' : 'Now on the website')}>{r.approved ? 'Hide' : 'Approve and show'}</button>
        <button className="icon" aria-label="Edit" onClick={() => edit(r)}><Pencil size={14} /></button><button className="icon" aria-label="Delete" onClick={async () => { if (await ask('Delete this feedback?', r.body, 'Delete', true)) run(() => call('/api/review/delete', { uid: r.uid })); }}><Trash2 size={14} /></button></div></div>)}</div>
      : <Empty text="No feedback yet. Share the feedback link with clients." />)}
    {tab === 'enquiries' && (d.enquiries.length ? d.enquiries.map((x: any) => <div className="card" key={x.id}><div className="row between"><span><b>{x.name}</b> · <a href={`mailto:${x.email}?subject=Your enquiry to Yobby`}>{x.email}</a></span><Badge text={x.done ? 'handled' : 'new'} tone={x.done ? 'grey' : 'amber'} /></div><p className="pre">{x.message}</p><small className="muted">{time(x.at)}</small>
      <div className="actions">{!x.done && <button onClick={() => run(() => call('/api/enquiry/done', { id: x.id }))}>Mark handled</button>}<button className="icon" aria-label="Delete" onClick={async () => { if (await ask('Delete this enquiry?', undefined, 'Delete', true)) run(() => call('/api/enquiry/delete', { id: x.id })); }}><Trash2 size={14} /></button></div></div>) : <Empty text="No enquiries." />)}
    {tab === 'clients' && <>
      <ActionForm className="card" onSubmit={async v => { const r = await call('/api/client/invite', v); await load(); showLink('Client invite', r.link, r.emailed); }}>
        <h3><UserPlus size={16} /> Invite a client to follow a project</h3>
        <div className="grid2"><label>Name<input name="name" required /></label><label>Email<input name="email" type="email" required /></label>
          <label>Project<select name="project" required>{d.projects.map((p: any) => <option key={p.id}>{p.name}</option>)}</select></label></div><button>Send invite</button>
      </ActionForm>
      {clients.map((u: any) => <details className="card" key={u.id}><summary><span className="row"><Avatar u={u} size={30} /><b>{u.name}</b> <span className="muted">{u.email}</span></span></summary>
        {d.messages.filter((m: any) => m.uid === u.id).map((m: any) => <div className={'msg' + (m.admin ? ' mine' : '')} key={m.id}><small>{m.admin ? 'Yobby' : who(m.uid)} · {time(m.at)}</small><p>{m.body}</p></div>)}
        <ActionForm className="inline" onSubmit={v => call('/api/client/message', { body: v.body, uid: u.id })}><input name="body" required placeholder="Reply" aria-label="Reply" /><button aria-label="Send"><Send size={14} /></button></ActionForm>
        <div className="actions"><button className="ghost" onClick={() => sendReset(run, u)}>Reset password</button><button className="danger" onClick={async () => { if (await ask(`Remove ${u.name}'s access?`, undefined, 'Remove', true)) run(() => call('/api/deactivate', { id: u.id })); }}>Remove access</button></div></details>)}
      <p className="muted">Choose which documents a client sees from the project page (“Client sees it”).</p>
    </>}
  </>;
}

export function ClientHome({ d, reload }: { d: any; reload: () => Promise<void> }) {
  const send = (url: string, done: string) => async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault(); const f = e.currentTarget;
    try { await call(url, Object.fromEntries(new FormData(f))); f.reset(); await reload(); toast(done); } catch (x: any) { toast(x.message, true); }
  };
  return <>
    <h2>Your projects</h2>
    <div className="cards">{d.projects.map((p: any) => <div key={p.name} className="card"><b>{p.name}</b><Meter value={p.done || 0} max={p.total} label={`${p.done || 0} of ${p.total} tasks done`} />
      {p.docs.map((x: any) => <div className="entry" key={x.id}><span>{x.title}</span><span className="row">{x.url && <a href={x.url} target="_blank" rel="noreferrer">Open link</a>}{x.file && <button className="ghost" onClick={() => fetchBlob('/api/client/doc/' + x.id).then(b => download(b, x.file.replace(/^\d{13}-/, ''))).catch(e => toast(e.message, true))}>Download</button>}</span></div>)}</div>)}</div>
    <h2>Rate our work</h2>
    <form className="card" onSubmit={send('/api/client/review', 'Thank you. It appears on our website after we approve it.')}><label>Stars<select name="stars">{[5, 4, 3, 2, 1].map(n => <option key={n}>{n}</option>)}</select></label><label>Your review (shown with your name)<textarea name="body" required maxLength={600} /></label><button>Send review</button></form>
    <h2>Messages with Yobby</h2>
    <div className="card">{d.messages.map((m: any) => <div className={'msg' + (!m.admin ? ' mine' : '')} key={m.id}><small>{m.admin ? 'Yobby' : 'You'} · {day(m.at.slice(0, 10))}</small><p>{m.body}</p></div>)}
      <form className="inline" onSubmit={send('/api/client/message', 'Sent')}><input name="body" required placeholder="Write a message" aria-label="Message" /><button aria-label="Send"><Send size={14} /></button></form></div>
  </>;
}
