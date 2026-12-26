export function Team({ d, call, load, admin }: any) {
  const who = (id: number) => d.users.find((u: any) => u.id === id)?.name || d.names[id] || 'Admin';
  const send = (extra: any) => async (e: any) => {
    e.preventDefault(); const f = e.currentTarget;
    try { await call('/api/board', { ...extra, ...Object.fromEntries(new FormData(f)) }); f.reset(); load(); } catch { /* error is shown above */ }
  };
  const box = (label: string, extra: any) => <form onSubmit={send(extra)}><label>{label}<textarea name="body" rows={2} required style={{ display: 'block', width: '100%' }} /></label><button>Send</button></form>;
  const of = (kind: string) => d.board.filter((x: any) => x.kind === kind && !x.parent);
  const replies = (p: any) => d.board.filter((x: any) => x.parent === p.id).slice().reverse().map((r: any) => <p key={r.id}>{who(r.uid)}: {r.body}{r.points ? ` · ${r.points} points` : ''}
    {admin && p.kind === 'challenge' && <button onClick={() => { const n = prompt('Points (0 to 100)'); if (n !== null) call('/api/board/update', { id: r.id, points: n }).then(load); }}>Score</button>}</p>);
  return <>
    <h2>Challenges</h2>
    {of('challenge').map((c: any) => <div className="box" key={c.id}><b>{c.body}</b>{replies(c)}{box(admin ? 'Comment' : 'Your answer', { kind: 'challenge', parent: c.id })}</div>)}
    {admin && box('New challenge', { kind: 'challenge' })}
    <h2>Support tickets</h2>
    {of('ticket').map((t: any) => <div className="box" key={t.id}><b>{who(t.uid)}: {t.body}</b> · {t.status}{replies(t)}
      {t.status === 'open' && <>{box('Reply', { kind: 'ticket', parent: t.id })}<button onClick={() => call('/api/board/update', { id: t.id, status: 'closed' }).then(load)}>Close ticket</button></>}</div>)}
    {!admin && box('New ticket: what do you need help with?', { kind: 'ticket' })}
    <h2>Team chat</h2>
    {box('Message everyone', { kind: 'chat' })}
    {of('chat').map((m: any) => <p key={m.id}>{who(m.uid)}: {m.body}</p>)}
  </>;
}
