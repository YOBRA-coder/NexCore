export function Department({ d, call, load, open }: any) {
  const { members, jobs, posts } = d.team;
  const send = (fn: (v: any) => Promise<any>) => async (e: any) => {
    e.preventDefault(); const f = e.currentTarget;
    try { await fn(Object.fromEntries(new FormData(f))); f.reset(); await load(); } catch { /* error is shown above */ }
  };
  const field = { display: 'block', width: '100%', padding: 8 };
  return <>
    <h2>{d.me.dept} department</h2>
    <form onSubmit={send(v => call('/api/lead/job', v))}>
      <label>Who<select name="uid" style={field}>{members.filter((m: any) => !m.testing).map((m: any) => <option key={m.id} value={m.id}>{m.name} ({m.skills})</option>)}</select></label>
      {[['project', 'Existing project (optional)'], ['title', 'Job title'], ['details', 'Details'], ['due', 'Due']].map(([n, l]) => <label key={n}>{l}<input name={n} style={field} type={n === 'due' ? 'date' : 'text'} required={n === 'title' || n === 'due'} /></label>)}
      <button>Assign job</button>
    </form>
    {jobs.map((j: any) => <div key={j.id} className="box">
      <b>{j.title}</b> · {d.names[j.uid]} · due {j.due} · {j.status}<p>{j.details}</p>
      {posts.filter((p: any) => p.job === j.id).slice().reverse().map((p: any) => <p key={p.id}>{d.names[p.uid]}: {p.body} {p.file && <button onClick={() => open(p)}>Download</button>}</p>)}
      <form onSubmit={send(v => call('/api/post?' + new URLSearchParams({ kind: 'comment', body: v.body, job: String(j.id) }), {}))}><label>Message<input name="body" required style={field} /></label><button>Send</button></form>
      {j.status === 'submitted' && (j.lead_ok ? <p><b>You approved this. Waiting for admin.</b></p> : j.uid !== d.me.id && <button onClick={() => call('/api/lead/approve', { id: j.id }).then(load).catch(() => {})}>Approve and send to admin</button>)}
      {j.status === 'submitted' && <button onClick={() => call('/api/step', { id: j.id, to: 'changes' }).then(load).catch(() => {})}>Ask for changes</button>}
    </div>)}
  </>;
}
