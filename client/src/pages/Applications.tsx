export function Applications({ d, call, load, picker, admin }: any) {
  const review = (id: number, rec: string) => async (e: any) => {
    const fd = new FormData(e.currentTarget.form);
    try { await call('/api/hr/review', { id, rec, note: fd.get('note'), title: fd.get('title'), skills: fd.getAll('skills').join(', ') }); await load(); } catch { /* error is shown above */ }
  };
  const field = { display: 'block', width: '100%', padding: 8 };
  const approve = async (u: any) => {
    const r = await call('/api/invite', { id: u.id, title: u.title, skills: u.skills, test: confirm('Require an entry test first?') });
    await load(); prompt(r.emailed ? 'Invite emailed. Link:' : 'Copy this link to them:', r.link);
  };
  return <>
    <h2>Applications ({d.applications.length})</h2>
    {!d.applications.length && <p>No applications are waiting.</p>}
    {d.applications.map((u: any) => <details key={u.id} className="box"><summary><b>{u.name}</b> · {u.rec ? 'HR ' + u.rec : 'waiting for HR'}</summary>
      <p>{u.email}</p><p>{u.note.split(/(https?:\/\/\S+)/).map((x: string, i: number) => i % 2 ? <a key={i} href={x} target="_blank" rel="noreferrer">Open application file</a> : x)}</p>
      <form key={u.rec + u.title} onSubmit={e => e.preventDefault()}>
        <label>Designation<input name="title" defaultValue={u.title} style={field} /></label>{picker(u.skills)}
        <label>HR notes<textarea name="note" defaultValue={u.hr_note} rows={3} style={field} /></label>
        <button type="button" onClick={review(u.id, 'recommended')}>Recommend</button><button type="button" onClick={review(u.id, 'declined')}>Advise against</button>
      </form>
      {admin && <><button onClick={() => approve(u).catch(() => {})}>Approve and invite</button><button onClick={() => confirm(`Reject ${u.name}?`) && call('/api/hr/reject', { id: u.id }).then(load)}>Reject</button></>}
    </details>)}
  </>;
}
