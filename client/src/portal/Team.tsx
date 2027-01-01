import { useState } from 'react';
import { Crown, Plus, Pencil, Trash2, Send, Users, Building2, ShieldCheck, Search } from 'lucide-react';
import { call } from './api';
import { usePortal, Head, Empty, Badge, Avatar, Modal, Tabs, Meter, Stat, ActionForm, ask, form, day, time } from './ui';
import { JobCard, overdue, FINISHED } from './Jobs';

/* A banner drawn from the department's colour and name, so every department looks distinct with no upload. */
export function Banner({ name, color, about }: { name: string; color: string; about?: string }) {
  let seed = [...name].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 9973, 7);
  const next = (max: number) => (seed = (seed * 137 + 187) % 9973) % max;
  return <div className="banner" style={{ background: `linear-gradient(120deg, #0a1230 10%, ${color})` }}>
    <svg viewBox="0 0 600 150" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      {Array.from({ length: 14 }, (_, i) => { const x = 220 + next(380), y = next(150), r = 8 + next(46); return i % 3 === 0
        ? <circle key={i} cx={x} cy={y} r={r} fill="none" stroke="#fff" strokeOpacity=".28" strokeWidth="2" />
        : i % 3 === 1 ? <rect key={i} x={x} y={y} width={r} height={r} rx="5" fill="#fff" fillOpacity=".1" transform={`rotate(${next(45)} ${x} ${y})`} />
          : <path key={i} d={`M${x} ${y} h${r} l${r / 2} ${r / 2} h${r}`} fill="none" stroke="#fff" strokeOpacity=".3" /> ; })}
    </svg>
    <div><small>YOBBY TECHNOLOGIES</small><h2>{name}</h2>{about && <p>{about}</p>}</div>
  </div>;
}

const Person = ({ u, note }: { u: any; note?: string }) => <div className="person-chip"><Avatar u={u} size={40} /><div><b>{u.name}</b><small>{u.title || note || 'Team member'}{u.rank ? ` · ${u.rank}` : ''}</small></div></div>;

/* ---------- departments ---------- */
function PlanForm({ dept, item, onClose }: { dept: string; item?: any; onClose: () => void }) {
  const { d } = usePortal();
  return <Modal title={item ? 'Edit plan item' : 'Add to the team plan'} onClose={onClose} small>
    <ActionForm reset={false} done="Plan saved" onSubmit={async v => { await call('/api/plan/save', { ...v, id: item?.id, dept }); onClose(); }}>
      <label>What the team will do<input name="title" required defaultValue={item?.title} /></label>
      <div className="grid2"><label>Owner<select name="owner" defaultValue={item?.owner || ''}><option value="">Whole team</option>{d.team.filter((u: any) => u.dept === dept).map((u: any) => <option key={u.id} value={u.id}>{u.name}</option>)}</select></label>
        <label>Target date<input type="date" name="due" defaultValue={item?.due} /></label></div>
      <label>Status<select name="status" defaultValue={item?.status || 'planned'}><option>planned</option><option>doing</option><option>blocked</option><option>done</option></select></label>
      <label>How we will handle it<textarea name="note" rows={4} defaultValue={item?.note} /></label>
      <div className="actions end"><button type="button" className="ghost" onClick={onClose}>Cancel</button><button>Save</button></div>
    </ActionForm>
  </Modal>;
}

export function DepartmentView({ name }: { name: string }) {
  const { d, me, admin, run, who, go } = usePortal();
  const [tab, setTab] = useState('people');
  const [plan, setPlan] = useState<any>(null);
  const dept = d.departments.find((x: any) => x.name === name);
  const canManage = admin || !!(me.lead && me.dept === name);
  const members = d.team.filter((u: any) => u.dept === name);
  const leads = members.filter((u: any) => u.lead);
  const ids = new Set(members.map((u: any) => u.id));
  const jobs = d.jobs.filter((j: any) => ids.has(j.uid) && !j.test);
  const active = jobs.filter((j: any) => !FINISHED.includes(j.status));
  const plans = d.plans.filter((p: any) => p.dept === name);
  const projects = d.projects.filter((p: any) => p.dept === name);
  const waiting = jobs.filter((j: any) => j.status === 'submitted' && !j.lead_ok && j.uid !== me.id);
  if (!dept) return <Empty text="You are not in a department yet. An admin can add you." />;
  return <>
    <Banner name={dept.name} color={dept.color} about={dept.about} />
    <div className="stats"><Stat icon={<Users size={18} />} label="People" value={members.length} /><Stat icon={<Crown size={18} />} label="Lead" value={leads.map((u: any) => u.name.split(' ')[0]).join(', ') || 'None'} />
      {canManage && <><Stat icon={<ShieldCheck size={18} />} label="Active jobs" value={active.length} /><Stat icon={<ShieldCheck size={18} />} label="Waiting for lead review" value={waiting.length} tone={waiting.length ? 'warn' : ''} onClick={() => setTab('work')} /></>}</div>
    <Tabs value={tab} onChange={setTab} items={[['people', 'People', members.length], ['plan', 'Team plan', plans.filter((p: any) => p.status !== 'done').length], ...(canManage ? [['work', 'Work and reviews', waiting.length] as [string, string, number]] : []), ['projects', 'Projects', projects.length]]} />
    {tab === 'people' && <div className="cards">{members.map((u: any) => { const theirs = jobs.filter((j: any) => j.uid === u.id), done = theirs.filter((j: any) => ['approved', 'paid', 'paying'].includes(j.status)).length;
      return <div className="card" key={u.id}><div className="row between"><Person u={u} />{!!u.lead && <Badge text="lead" tone="amber" />}</div>
        {canManage && <><Meter value={done} max={theirs.length} label={theirs.length ? `${done} of ${theirs.length} jobs done` : 'No jobs yet'} />{theirs.some((j: any) => overdue(j, d.today)) && <Badge text="overdue" />}</>}</div>; })}
      {!members.length && <p className="muted">No one is in this department yet.</p>}</div>}
    {tab === 'plan' && <>
      {canManage && <div className="actions"><button onClick={() => setPlan(true)}><Plus size={15} />Add to plan</button></div>}
      <div className="board four">{['planned', 'doing', 'blocked', 'done'].map(s => <div key={s}><h3>{s}<em>{plans.filter((p: any) => p.status === s).length}</em></h3>
        {plans.filter((p: any) => p.status === s).map((p: any) => <div className="card" key={p.id}><b>{p.title}</b>{p.note && <p className="pre muted">{p.note}</p>}<small className="muted">{who(p.owner) || 'Whole team'}{p.due && ` · by ${day(p.due)}`}</small>
          {(canManage || p.owner === me.id) && <div className="row wrap"><select aria-label="Status" value={p.status} onChange={e => run(() => call('/api/plan/save', { id: p.id, status: e.target.value }))}>{['planned', 'doing', 'blocked', 'done'].map(x => <option key={x}>{x}</option>)}</select>
            {canManage && <><button className="icon" aria-label="Edit" onClick={() => setPlan(p)}><Pencil size={14} /></button><button className="icon" aria-label="Delete" onClick={async () => { if (await ask('Remove from the plan?', p.title, 'Remove', true)) run(() => call('/api/plan/delete', { id: p.id })); }}><Trash2 size={14} /></button></>}</div>}</div>)}</div>)}</div>
    </>}
    {tab === 'work' && canManage && <>
      {!admin && <LeadAssign dept={name} />}
      {waiting.length > 0 && <><h3>Waiting for your review</h3><div className="cards">{waiting.map((j: any) => <JobCard key={j.id} j={j} />)}</div></>}
      <h3>In progress</h3>{active.length ? <div className="cards">{active.map((j: any) => <JobCard key={j.id} j={j} />)}</div> : <p className="muted">No active jobs.</p>}
    </>}
    {tab === 'projects' && <div className="cards">{projects.map((p: any) => <button type="button" className="card" key={p.id} onClick={() => go('projects', p.id)}><div className="row between"><b>{p.name}</b><Badge text={p.status} /></div><Meter value={p.done} max={p.total} /></button>)}
      {!projects.length && <p className="muted">No projects are set to this department.</p>}</div>}
    {plan && <PlanForm dept={name} item={plan === true ? undefined : plan} onClose={() => setPlan(null)} />}
  </>;
}

function LeadAssign({ dept }: { dept: string }) {
  const { d, me } = usePortal();
  const members = d.team.filter((u: any) => u.dept === dept && u.id !== me.id);
  const projects = d.projects.filter((p: any) => p.status !== 'archived' && (p.dept === dept || p.lead_uid === me.id || p.people.some((uid: number) => members.some((m: any) => m.id === uid))));
  const [details, setDetails] = useState('');
  return <details className="card"><summary><b><Plus size={15} /> Assign a job to your team</b></summary>
    <ActionForm done="Assigned. The admin will set the price." onSubmit={async (v, fd) => {
      const r = await call('/api/lead/job', v);
      for (const f of (fd.getAll('files') as File[]).filter(x => x.size)) await call('/api/post?' + new URLSearchParams({ kind: 'brief', body: 'Attachment: ' + f.name, name: f.name, job: String(r.id) }), undefined, f);
      setDetails('');
    }}>
      <div className="grid2"><label>Who<select name="uid" required>{members.map((m: any) => <option key={m.id} value={m.id}>{m.name}</option>)}</select></label>
        <label>Project<select name="project"><option value="">No project</option>{projects.map((p: any) => <option key={p.id}>{p.name}</option>)}</select></label>
        <label>Type<select name="type" onChange={e => setDetails(d.lists.jobTypes.find((t: any) => t.name === e.target.value)?.guide || '')}><option value="">Choose</option>{d.lists.jobTypes.map((t: any) => <option key={t.name}>{t.name}</option>)}</select></label>
        <label>Due<input type="date" name="due" required min={d.today} /></label></div>
      <label>Title<input name="title" required /></label>
      <label>Guidance<textarea name="details" rows={4} value={details} onChange={e => setDetails(e.target.value)} /></label>
      <label>Files<input type="file" name="files" multiple /></label>
      <button>Assign job</button>
    </ActionForm></details>;
}

const deptFields = (x?: any) => [{ name: 'name', label: 'Name', value: x?.name, required: true }, { name: 'about', label: 'What this department does', type: 'textarea', value: x?.about }, { name: 'color', label: 'Banner colour', type: 'color', value: x?.color || '#2f6fe4' }];
export function Departments() {
  const { d, me, admin, id, go, run } = usePortal();
  const open = admin || id ? id : me.dept;
  const name = open ? decodeURIComponent(open) : '';
  const dept = d.departments.find((x: any) => x.name === name);
  const add = async () => { const v = await form('New department', deptFields()); if (v) run(() => call('/api/department/save', v), 'Department added'); };
  if (name) return <>
    <Head title="Department">
      <button className="ghost" onClick={() => go('departments', admin ? '' : '_all')}><Building2 size={15} />All departments</button>
      {admin && dept && <><button className="ghost" onClick={async () => { const v = await form('Edit department', deptFields(dept)); if (v && await run(() => call('/api/department/save', { ...v, old: dept.name }), 'Saved')) go('departments', encodeURIComponent(v.name)); }}><Pencil size={15} />Edit</button>
        <button className="danger" onClick={async () => { if (await ask(`Delete ${dept.name}?`, 'People in it stay, without a department. Its team plan is removed.', 'Delete', true)) { if (await run(() => call('/api/department/delete', { name: dept.name }), 'Deleted')) go('departments'); } }}><Trash2 size={15} /></button></>}
    </Head>
    {name === '_all' ? <DeptGrid /> : <DepartmentView key={name} name={name} />}
  </>;
  return <><Head title="Departments" sub="Who sits where, who leads, and what each team is planning.">{admin && <button onClick={add}><Plus size={16} />New department</button>}</Head><DeptGrid /></>;
}
function DeptGrid() {
  const { d, go } = usePortal();
  return <div className="cards">{d.departments.map((x: any) => { const m = d.team.filter((u: any) => u.dept === x.name), lead = m.find((u: any) => u.lead);
    return <button type="button" className="card dept" key={x.name} onClick={() => go('departments', encodeURIComponent(x.name))}><Banner name={x.name} color={x.color} />
      <div className="row between"><span className="stack">{m.slice(0, 6).map((u: any) => <Avatar key={u.id} u={u} size={28} />)}</span><small className="muted">{m.length} {m.length === 1 ? 'person' : 'people'}</small></div>
      <small className="muted">{lead ? `Led by ${lead.name}` : 'No lead yet'}</small></button>; })}</div>;
}

/* ---------- team: hierarchy, directory and conversations ---------- */
export function Team() {
  const { d, me, admin, run, who, id } = usePortal();
  const [tab, setTab] = useState(id === 'tickets' ? 'tickets' : 'structure');
  const [find, setFind] = useState('');
  const rank = (u: any) => d.lists.ranks.indexOf(u.rank);
  const sorted = [...d.team].sort((a: any, b: any) => b.lead - a.lead || rank(b) - rank(a) || a.name.localeCompare(b.name));
  const admins = sorted.filter((u: any) => u.role === 'admin'), staff = sorted.filter((u: any) => u.role === 'worker');
  const of = (kind: string) => d.board.filter((x: any) => x.kind === kind && !x.parent);
  const send = (extra: any) => (v: any) => call('/api/board', { ...extra, body: v.body });
  const Reply = ({ extra, label }: { extra: any; label: string }) => <ActionForm className="inline" onSubmit={send(extra)}><input name="body" required placeholder={label} aria-label={label} /><button aria-label="Send"><Send size={14} /></button></ActionForm>;
  const del = (x: any) => admin && <button className="link" onClick={async () => { if (await ask('Delete this message?', x.body, 'Delete', true)) run(() => call('/api/board/delete', { id: x.id })); }}>delete</button>;
  const replies = (p: any) => d.board.filter((x: any) => x.parent === p.id).slice().reverse().map((r: any) => <div className="msg" key={r.id}><small>{who(r.uid)} · {time(r.at)}{r.points ? ` · ${r.points} points` : ''}{del(r)}
    {admin && p.kind === 'challenge' && <button className="link" onClick={async () => { const v = await form('Score this answer', [{ name: 'points', label: 'Points (0 to 100)', type: 'number', required: true }]); if (v) run(() => call('/api/board/update', { id: r.id, points: v.points })); }}>score</button>}</small><p>{r.body}</p></div>);
  return <>
    <Head title="Team" sub="How Yobby is organised, and where the team talks." />
    <Tabs value={tab} onChange={setTab} items={[['structure', 'Structure'], ['directory', 'Directory', staff.length], ['tickets', 'Questions and tickets', of('ticket').filter((t: any) => t.status === 'open').length], ['challenges', 'Challenges', of('challenge').length], ['chat', 'Team chat']]} />
    {tab === 'structure' && <div className="org">
      <div className="level"><small>Management</small><div className="row wrap center">{admins.map((u: any) => <div className="card" key={u.id}><Person u={u} note="Administrator · final approval" /></div>)}</div></div>
      <div className="trunk" />
      <div className="cards">{d.departments.map((x: any) => { const m = staff.filter((u: any) => u.dept === x.name); if (!m.length) return null;
        return <div className="card branch" key={x.name} style={{ borderTopColor: x.color }}><h3>{x.name}</h3>
          {m.filter((u: any) => u.lead).map((u: any) => <div className="lead-row" key={u.id}><Person u={u} /><Badge text="lead" tone="amber" /></div>)}
          {!m.some((u: any) => u.lead) && <p className="muted">No lead yet, reports to management.</p>}
          <div className="under">{m.filter((u: any) => !u.lead).map((u: any) => <Person key={u.id} u={u} />)}</div></div>; })}</div>
      {staff.some((u: any) => !u.dept) && <div className="card"><h3>Not yet in a department</h3><div className="row wrap">{staff.filter((u: any) => !u.dept).map((u: any) => <Person key={u.id} u={u} />)}</div></div>}
      <p className="muted">Work goes up in this order: team member → department lead approves → admin gives final approval. Ranks, highest first: {[...d.lists.ranks].reverse().join(', ')}.</p>
    </div>}
    {tab === 'directory' && <><span className="search"><Search size={14} /><input placeholder="Search team" aria-label="Search team" value={find} onChange={e => setFind(e.target.value)} /></span>
      <div className="cards">{sorted.filter((u: any) => `${u.name} ${u.title} ${u.dept} ${u.rank}`.toLowerCase().includes(find.toLowerCase())).map((u: any) => <div className="card" key={u.id}><Person u={u} /><small className="muted">{u.role === 'admin' ? 'Management' : u.dept || 'No department'}{u.lead ? ' · Team lead' : ''}</small></div>)}</div></>}
    {tab === 'tickets' && <>
      <p className="muted">{admin ? 'Questions from the team.' : me.lead ? 'Your questions, and those from your department that you can answer.' : 'Ask your lead and the admin.'}</p>
      {!admin && <ActionForm className="card" done="Sent" onSubmit={send({ kind: 'ticket' })}><label>New question or problem<textarea name="body" rows={2} required /></label><button>Send</button></ActionForm>}
      {of('ticket').map((t: any) => <div className="card" key={t.id}><div className="row between"><b>{who(t.uid)}</b><span className="row"><Badge text={t.status} tone={t.status === 'open' ? 'amber' : 'grey'} />{del(t)}</span></div><p className="pre">{t.body}</p>{replies(t)}
        {t.status === 'open' && <><Reply extra={{ kind: 'ticket', parent: t.id }} label="Reply" />{(admin || t.uid === me.id) && <button className="ghost" onClick={() => run(() => call('/api/board/update', { id: t.id, status: 'closed' }), 'Closed')}>Close</button>}</>}</div>)}
      {!of('ticket').length && <Empty text="No questions yet." />}
    </>}
    {tab === 'challenges' && <>
      {admin && <ActionForm className="card" done="Posted" onSubmit={send({ kind: 'challenge' })}><label>New challenge for the team<textarea name="body" rows={2} required /></label><button>Post challenge</button></ActionForm>}
      {of('challenge').map((c: any) => <div className="card" key={c.id}><div className="row between"><b className="pre">{c.body}</b>{del(c)}</div>{replies(c)}<Reply extra={{ kind: 'challenge', parent: c.id }} label={admin ? 'Comment' : 'Your answer'} /></div>)}
      {!of('challenge').length && <Empty text="No challenges yet." />}
    </>}
    {tab === 'chat' && <div className="card"><Reply extra={{ kind: 'chat' }} label="Message everyone" />
      {of('chat').map((m: any) => <div className={'msg' + (m.uid === me.id ? ' mine' : '')} key={m.id}><small>{who(m.uid)} · {time(m.at)}{del(m)}</small><p>{m.body}</p></div>)}</div>}
  </>;
}
