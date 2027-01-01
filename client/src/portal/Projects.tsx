import { useState } from 'react';
import { Plus, Pencil, Trash2, Search, FolderKanban, CalendarDays, Heart, Star, Activity } from 'lucide-react';
import { call, uploadImage } from './api';
import { usePortal, Head, Empty, Badge, Avatar, Modal, Tabs, LinkList, FileChip, Meter, ActionForm, ask, toast, day, time, Talk } from './ui';
import { JobCard, JobForm } from './Jobs';
import { img } from '../utils/img';

const STATUS = ['planning', 'active', 'live', 'on hold', 'done', 'archived'];
const src = (u: string) => u.startsWith('/assets/') ? u : img(u);

function ProjectForm({ p, onClose }: { p?: any; onClose: (id?: number) => void }) {
  const { d, admin, load } = usePortal();
  const [rows, setRows] = useState<any[]>(p?.members?.length ? p.members.map((m: any, i: number) => ({ ...m, key: i })) : []);
  const [busy, setBusy] = useState(false);
  const people = d.team;
  const edit = (key: number, f: string, v: any) => setRows(rows.map(r => r.key === key ? { ...r, [f]: v } : r));
  async function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); const fd = new FormData(e.currentTarget), v: any = Object.fromEntries(fd); setBusy(true);
    try {
      const file = fd.get('file') as File; delete v.file;
      if (file?.size && admin) v.image = await uploadImage(file);
      const r = await call('/api/project/save', { ...v, id: p?.id, members: rows.filter(x => x.uid) });
      await load(); toast('Project saved'); onClose(r.id);
    } catch (x: any) { toast(x.message, true); }
    setBusy(false);
  }
  return <Modal title={p ? 'Edit project' : 'New project'} onClose={() => onClose()}>
    <form onSubmit={save}><fieldset className="plain" disabled={busy}>
      <label>Name<input name="name" defaultValue={p?.name} required /></label>
      <label>What it is and what success looks like<textarea name="summary" rows={3} defaultValue={p?.summary} /></label>
      <div className="grid2">
        <label>Category<input name="kind" defaultValue={p?.kind} list="kinds" placeholder="Software, marketing, research…" /></label>
        <datalist id="kinds">{['Software', 'Mobile app', 'Website', 'Marketing campaign', 'Research', 'Articles', 'Paperwork', 'Design', 'Networking', 'IoT and robotics'].map(x => <option key={x} value={x} />)}</datalist>
        <label>Status<select name="status" defaultValue={p?.status || 'planning'}>{STATUS.map(x => <option key={x}>{x}</option>)}</select></label>
        <label>Priority<select name="priority" defaultValue={p?.priority || 'normal'}><option>normal</option><option>high</option><option>urgent</option></select></label>
        <label>Department<select name="dept" defaultValue={p?.dept}><option value="">None</option>{d.departments.map((x: any) => <option key={x.name}>{x.name}</option>)}</select></label>
        <label>Project lead<select name="lead_uid" defaultValue={p?.lead_uid || ''}><option value="">Not chosen</option>{people.map((u: any) => <option key={u.id} value={u.id}>{u.name}</option>)}</select></label>
        <label>Start<input type="date" name="start" defaultValue={p?.start} /></label>
        <label>Deadline<input type="date" name="due" defaultValue={p?.due} /></label>
      </div>
      <fieldset className="members"><legend>People involved and what each will do</legend>
        {rows.map(r => <div key={r.key} className="member-row">
          <select aria-label="Person" value={r.uid || ''} onChange={e => edit(r.key, 'uid', +e.target.value)}><option value="">Person</option>{people.map((u: any) => <option key={u.id} value={u.id}>{u.name}</option>)}</select>
          <input aria-label="Role" list="roles" placeholder="Role (coding, research…)" value={r.role} onChange={e => edit(r.key, 'role', e.target.value)} />
          <input aria-label="Task" placeholder="What they will do" value={r.task} onChange={e => edit(r.key, 'task', e.target.value)} />
          <button type="button" className="icon" aria-label="Remove" onClick={() => setRows(rows.filter(x => x.key !== r.key))}><Trash2 size={14} /></button>
        </div>)}
        <datalist id="roles">{d.lists.roles.map((x: string) => <option key={x} value={x} />)}</datalist>
        <button type="button" className="ghost" onClick={() => setRows([...rows, { key: Date.now(), uid: 0, role: '', task: '' }])}><Plus size={14} />Add person</button>
      </fieldset>
      <label>Links, one per line<textarea name="links" rows={2} defaultValue={p?.links} placeholder="https://…" /></label>
      {admin && <label>Cover image<input type="file" name="file" accept="image/png,image/jpeg,image/webp" /></label>}
      <label>Outcome: how it went, what was learned<textarea name="outcome" rows={3} defaultValue={p?.outcome} /></label>
      <div className="actions end"><button type="button" className="ghost" onClick={() => onClose()}>Cancel</button><button>Save project</button></div>
    </fieldset></form>
  </Modal>;
}

function ProjectDrawer({ p, onClose }: { p: any; onClose: () => void }) {
  const { d, me, admin, run, who, go } = usePortal();
  const [edit, setEdit] = useState(false);
  const [job, setJob] = useState(false);
  const run_ = admin || p.lead_uid === me.id;
  const jobs = d.jobs.filter((j: any) => j.project === p.name);
  const docs = d.docs.filter((x: any) => x.project === p.name);
  const events = d.events.filter((e: any) => e.project === p.name);
  const myRoles = p.members.filter((m: any) => m.uid === me.id);
  const remove = async () => {
    if (!await ask(`Delete project "${p.name}"?`, 'Its members, updates and documents are removed. Paid jobs are kept.', 'Delete project', true)) return;
    const deleteJobs = jobs.length ? await ask('Delete its unpaid jobs too?', 'Choose Cancel to keep the jobs without a project.', 'Delete the jobs too', true) : false;
    const hideOnSite = p.content_id ? await ask('Also hide it from the public website?', 'Choose Cancel to keep it on the website.', 'Hide it') : false;
    if (await run(() => call('/api/project/delete', { id: p.id, deleteJobs, hideOnSite }), 'Project deleted')) onClose();
  };
  return <Modal side title={p.name} onClose={onClose}>
    {p.image && <img className="cover" src={src(p.image)} alt="" />}
    <div className="row wrap"><Badge text={p.status} />{p.priority !== 'normal' && <Badge text={p.priority} />}{p.kind && <Badge text={p.kind} tone="blue" />}{!!p.content_id && <Badge text="on website" tone="purple" />}</div>
    {p.summary && <p className="pre">{p.summary}</p>}
    <dl className="facts"><div><dt>Lead</dt><dd>{who(p.lead_uid) || '—'}</dd></div><div><dt>Department</dt><dd>{p.dept || '—'}</dd></div><div><dt>Start</dt><dd>{day(p.start) || '—'}</dd></div><div><dt>Deadline</dt><dd>{day(p.due) || '—'}</dd></div></dl>
    <Meter value={p.done} max={p.total} label={p.total ? `${p.done} of ${p.total} jobs done` : 'No jobs yet'} />
    <LinkList text={p.links} />
    {!!p.content_id && <div className="row wrap muted"><span><Heart size={13} /> {p.likes} like{p.likes === 1 ? '' : 's'}</span><span><Star size={13} /> {p.votes ? `${p.stars} from ${p.votes} rating${p.votes === 1 ? '' : 's'}` : 'No ratings yet'}</span></div>}
    <div className="actions"><button type="button" className="ghost" onClick={() => go('command', p.id)}><Activity size={15} />Traffic and status</button></div>
    {run_ && <div className="actions"><button className="ghost" onClick={() => setEdit(true)}><Pencil size={15} />Edit project and people</button>{admin && <button className="ghost" onClick={() => setJob(true)}><Plus size={15} />Add job</button>}{admin && <button className="danger" onClick={remove}><Trash2 size={15} />Delete</button>}</div>}
    {myRoles.length > 0 && <div className="note"><b>Your part:</b> {myRoles.map((m: any) => [m.role, m.task].filter(Boolean).join(' – ')).join('; ')}</div>}

    <h3>Team ({p.people.length})</h3>
    {p.people.map((uid: number) => { const u = d.team.find((x: any) => x.id === uid), roles = p.members.filter((m: any) => m.uid === uid), theirs = jobs.filter((j: any) => j.uid === uid);
      return <div className="entry" key={uid}><div className="row"><Avatar u={u} size={32} /><div><b>{who(uid)}</b>{p.lead_uid === uid && <> <Badge text="project lead" tone="amber" /></>}<br /><span className="muted">{roles.map((m: any) => [m.role, m.task].filter(Boolean).join(': ')).join(' · ') || u?.title}</span></div></div>
        {theirs.length > 0 && <small className="muted">{theirs.filter((j: any) => ['approved', 'paid', 'paying'].includes(j.status)).length}/{theirs.length} jobs done</small>}</div>; })}
    {!p.people.length && <p className="muted">No one assigned yet.</p>}

    {!admin && d.open.some((j: any) => j.project === p.name) && <><h3>Open to claim</h3><div className="cards one">{d.open.filter((j: any) => j.project === p.name).map((j: any) => <JobCard key={j.id} j={j} />)}</div></>}
    {jobs.length > 0 && <><h3>{admin || me.lead ? 'Jobs' : 'Your jobs here'}</h3><div className="cards one">{jobs.map((j: any) => <JobCard key={j.id} j={j} />)}</div></>}
    {events.length > 0 && <><h3>Schedule</h3>{events.slice(0, 8).map((e: any) => <button type="button" className="line" key={e.id} onClick={() => go('schedule', e.start.slice(0, 10))}><span>{e.title}</span><small>{time(e.start)}</small></button>)}</>}

    {(docs.length > 0 || admin) && <><h3>Documents and code</h3>
      {docs.map((x: any) => <div className="entry" key={x.id}><div><b>{x.title}</b><LinkList text={x.url} /></div><div className="row">{x.file && <FileChip path={`/api/doc/${x.id}`} name={x.file} />}
        {admin && <><label className="inline-label"><input type="checkbox" checked={!!x.client} onChange={e => run(() => call('/api/client/share', { id: x.id, on: e.target.checked }))} />Client sees it</label><button className="icon" aria-label="Delete document" onClick={async () => { if (await ask('Delete this document?', x.title, 'Delete', true)) run(() => call('/api/doc/delete', { id: x.id })); }}><Trash2 size={14} /></button></>}</div></div>)}
      {admin && <ActionForm className="box" done="Added" onSubmit={(v, fd) => { const f = fd.get('file') as File; return call('/api/doc?' + new URLSearchParams({ project: p.name, title: v.title, url: v.url, ...(f?.size ? { name: f.name } : {}) }), f?.size ? undefined : {}, f?.size ? f : undefined); }}>
        <div className="grid2"><label>Title<input name="title" required /></label><label>Link<input name="url" type="url" placeholder="https://…" /></label></div><label>Or a file<input name="file" type="file" /></label><button>Add document</button></ActionForm>}</>}

    <h3>Updates and messages</h3>
    {p.outcome && <p className="pre box"><b>Outcome</b><br />{p.outcome}</p>}
    {(p.mine || me.lead && me.dept === p.dept)
      ? <Talk items={p.notes} people={d.team.filter((u: any) => u.role === 'admin' || p.people.includes(u.id))} empty="No updates yet. Post what was done, or message one person."
        onSend={(body, to) => call('/api/project/note', { id: p.id, body, to })}
        extra={n => (admin || n.uid === me.id) && <button className="link" onClick={() => run(() => call('/api/project/note/delete', { id: n.id }))}>delete</button>} />
      : <p className="muted">People on this project post updates here.</p>}
    {edit && <ProjectForm p={p} onClose={() => setEdit(false)} />}
    {job && <JobForm project={p.name} onClose={() => setJob(false)} />}
  </Modal>;
}

export function Projects() {
  const { d, admin, id, go } = usePortal();
  const [tab, setTab] = useState(admin ? 'all' : 'mine');
  const [find, setFind] = useState('');
  const [add, setAdd] = useState(false);
  const live = d.projects.filter((p: any) => p.status !== 'archived');
  const sets: Record<string, any[]> = { mine: live.filter((p: any) => p.mine), all: live, products: live.filter((p: any) => p.content_id), done: d.projects.filter((p: any) => ['done', 'archived'].includes(p.status)) };
  const list = sets[tab].filter((p: any) => `${p.name} ${p.kind} ${p.summary}`.toLowerCase().includes(find.toLowerCase()));
  const open = d.projects.find((p: any) => String(p.id) === id);
  return <>
    <Head title="Projects" sub="Everything Yobby is building and running.">{admin && <button onClick={() => setAdd(true)}><Plus size={16} />New project</button>}</Head>
    <div className="toolbar"><Tabs value={tab} onChange={setTab} items={[...(admin ? [] : [['mine', 'My projects', sets.mine.length] as [string, string, number]]), ['all', 'All', sets.all.length], ['products', 'Live products', sets.products.length], ['done', 'Done and archived']]} />
      <span className="search"><Search size={14} /><input placeholder="Search projects" aria-label="Search projects" value={find} onChange={e => setFind(e.target.value)} /></span></div>
    {list.length ? <div className="cards">{list.map((p: any) => <button type="button" className="card project" key={p.id} onClick={() => go('projects', p.id)}>
      <div className="thumb">{p.image ? <img src={src(p.image)} alt="" loading="lazy" onError={e => e.currentTarget.remove()} /> : <FolderKanban size={28} />}</div>
      <div className="row between"><b>{p.name}</b><Badge text={p.status} /></div>
      <p className="clamp muted">{p.summary || 'No description yet.'}</p>
      <Meter value={p.done} max={p.total} label={p.total ? `${p.done}/${p.total} jobs` : 'No jobs yet'} />
      <div className="row between"><span className="stack">{p.people.slice(0, 5).map((uid: number) => <Avatar key={uid} u={d.team.find((u: any) => u.id === uid)} size={24} />)}{p.people.length > 5 && <small>+{p.people.length - 5}</small>}</span>{p.due && <small className="muted"><CalendarDays size={12} /> {day(p.due)}</small>}</div>
    </button>)}</div> : <Empty text={tab === 'mine' ? 'You are not on a project yet. Look under All to see what is going on.' : 'No projects here.'} />}
    {open && <ProjectDrawer key={open.id} p={open} onClose={() => go('projects')} />}
    {add && <ProjectForm onClose={pid => { setAdd(false); if (pid) go('projects', pid); }} />}
  </>;
}
