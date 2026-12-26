const field = { display: 'block', width: '100%', padding: 8 };
const submit = (load: () => any, fn: (v: any) => Promise<any>) => async (e: any) => {
  e.preventDefault(); const f = e.currentTarget;
  try { await fn(Object.fromEntries(new FormData(f))); f.reset(); await load(); } catch { /* error is shown above */ }
};
const thread = (messages: any[], them: string, mine: boolean) => messages.map(m => <p key={m.id}>{!!m.admin === mine ? 'You' : them}: {m.body}</p>);
const Reply = ({ call, load, uid }: any) => <form onSubmit={submit(load, v => call('/api/client/message', { ...v, uid }))}><label>Message<textarea name="body" required rows={2} style={field} /></label><button>Send</button></form>;

export function ClientHome({ d, call, load, open }: any) {
  return <>
    <h2>Your projects</h2>
    {d.projects.map((p: any) => <div key={p.name} className="box"><b>{p.name}</b> · {p.done || 0} of {p.total} tasks done<progress style={field} value={p.done || 0} max={p.total || 1} />
      {p.docs.map((x: any) => <p key={x.id}>{x.title} {x.url && <a href={x.url} target="_blank" rel="noreferrer">Open link</a>} {x.file && <button onClick={() => open(x, 'client/doc')}>Download</button>}</p>)}</div>)}
    <h2>Rate our work</h2>
    <form onSubmit={submit(load, async v => { await call('/api/client/review', v); alert('Thank you. It appears on our website after we approve it.'); })}><label>Stars<select name="stars" style={field}>{[5, 4, 3, 2, 1].map(n => <option key={n}>{n}</option>)}</select></label><label>Your review (shown with your name)<textarea name="body" required maxLength={600} style={field} /></label><button>Send review</button></form>
    <h2>Messages with Yobby</h2>{thread(d.messages, 'Yobby', false)}<Reply call={call} load={load} />
  </>;
}

export function ClientsAdmin({ d, call, load }: any) {
  return <>
    <h2>Enquiries</h2>
    {d.enquiries.map((x: any) => <div key={x.id} className="box"><b>{x.name}</b> · <a href={`mailto:${x.email}`}>{x.email}</a><p>{x.message}</p><button onClick={() => call('/api/enquiry/done', { id: x.id }).then(load)}>Mark handled</button></div>)}
    <h2>Client reviews</h2>
    {d.reviews.map((x: any) => <div key={x.uid} className="box"><b>{x.name}</b> · {'★'.repeat(x.stars)}<p>{x.body}</p><label><input type="checkbox" checked={!!x.approved} onChange={e => call('/api/review/approve', { uid: x.uid, on: e.target.checked }).then(load)} /> Show on website</label></div>)}
    <h2>Invite a client to a project</h2>
    <form onSubmit={submit(load, async v => { const r = await call('/api/client/invite', v); prompt(r.emailed ? 'Invite emailed. Link:' : 'Copy this link to the client:', r.link); })}>
      {[['name', 'Name'], ['email', 'Email']].map(([n, l]) => <label key={n}>{l}<input name={n} required style={field} type={n === 'email' ? 'email' : 'text'} /></label>)}
      <label>Project<select name="project" style={field}>{d.projects.map((p: any) => <option key={p.name}>{p.name}</option>)}</select></label><button>Invite</button>
    </form>
    {d.users.filter((u: any) => u.role === 'client').map((u: any) => <div key={u.id} className="box"><b>{u.name}</b> · {u.email}
      {thread(d.messages.filter((m: any) => m.uid === u.id), u.name, true)}<Reply call={call} load={load} uid={u.id} />
      <button onClick={() => confirm(`Remove ${u.name}'s access?`) && call('/api/deactivate', { id: u.id }).then(load)}>Remove access</button></div>)}
    <h2>Documents clients can see</h2>
    {d.docs.map((x: any) => <label key={x.id} style={{ display: 'block' }}><input type="checkbox" checked={!!x.client} onChange={e => call('/api/client/share', { id: x.id, on: e.target.checked }).then(load)} /> {x.project}: {x.title}</label>)}
  </>;
}
