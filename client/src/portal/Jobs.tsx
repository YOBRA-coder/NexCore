import { useState } from 'react';
import { Plus, CalendarDays, User, Trash2, Pencil, Check, RotateCcw, Send, MapPin, List, Columns3, Search, Wallet, Globe, Users } from 'lucide-react';
import { call } from './api';
import { SKILLS } from '../utils/data';
import { usePortal, Head, Empty, Badge, Avatar, Modal, Tabs, Pick, LinkList, FileChip, ActionForm, ask, form, toast, day, time, money, Talk } from './ui';

export const FINISHED = ['approved', 'paying', 'paid', 'failed'];
export const overdue = (j: any, today: string) => j.due < today && ![...FINISHED, 'submitted'].includes(j.status);
const STAGES = ['assigned', 'received', 'started', 'submitted', 'approved', 'paid'];
const STEP: Record<string, [string, string]> = { assigned: ['received', 'Confirm I received it'], received: ['started', 'Start work'] };

export async function attach(job: number | null, kind: string, body: string, files: File[]) {
  for (const f of files.filter(x => x.size))
    await call('/api/post?' + new URLSearchParams({ kind, body: `${body}: ${f.name}`, name: f.name, ...(job ? { job: String(job) } : {}) }), undefined, f);
}
export const filesOf = (fd: FormData) => fd.getAll('files') as File[];

/* ---------- card in a list ---------- */
export function places(j: any) {
  if ((j.slots || 1) < 2) return '';
  const left = j.slots - (j.taken || 0);
  return left > 0 ? `${left} of ${j.slots} places free` : `all ${j.slots} places taken`;
}
export function JobCard({ j }: { j: any }) {
  const { go, d, who } = usePortal();
  const u = d.team.find((x: any) => x.id === j.uid);
  return <button type="button" className="card job" onClick={() => go('jobs', j.id)}>
    <div className="row between"><b>{j.title}</b><Badge text={!j.uid ? (j.full ? 'full' : 'open') : j.status} /></div>
    <div className="meta">
      {!j.uid && places(j) && <span><Users size={13} />{places(j)}</span>}
      {j.project && <span>{j.project}</span>}
      <span><CalendarDays size={13} />Due {day(j.due)}</span>
      {j.posted && <span>Posted {day(j.posted)}</span>}
      {j.pay > 0 && <span><Wallet size={13} />{money(j.pay)}</span>}
    </div>
    <div className="row between">
      <span className="row">{j.uid ? <><Avatar u={u} size={22} />{who(j.uid)}</> : <><Globe size={14} />{j.see !== undefined ? `${j.see} worker${j.see === 1 ? '' : 's'} can see it` : 'Open to claim'}</>}</span>
      <span className="row">{j.priority !== 'normal' && j.priority && <Badge text={j.priority} />}{overdue(j, d.today) && <Badge text="overdue" />}{j.test === 1 && <Badge text="entry test" tone="purple" />}{j.lead_ok === 1 && j.status === 'submitted' && <Badge text="lead approved" tone="green" />}</span>
    </div>
  </button>;
}

/* ---------- who may take an open job, and how many ---------- */
function OpenFields({ claim, setClaim, job }: { claim: string; setClaim: (v: string) => void; job?: any }) {
  const { d } = usePortal();
  return <>
    <div className="grid2">
      <label>How many people can take it<input name="slots" type="number" min="1" max="50" defaultValue={job?.slots || 1} /></label>
      <label>Who can see and claim it<select name="claim" value={claim} onChange={e => setClaim(e.target.value)}><option value="anyone">Every worker</option><option value="skills">Only workers with a matching skill</option></select></label>
      <label>Open until (optional)<input name="expires" type="date" min={job ? undefined : d.today} defaultValue={job?.expires} /></label>
      <label>Minimum rating (0 = anyone)<input name="minRating" type="number" min="0" max="100" defaultValue={job?.min_rating || 0} /></label>
    </div>
    {claim === 'skills' && <Pick name="needs" label="Skills needed (none ticked: match the words in the job)" options={SKILLS} value={String(job?.needs || '').split(', ').filter(Boolean)} />}
  </>;
}

function ShareForm({ j, taken, onClose }: { j: any; taken: number; onClose: () => void }) {
  const { run } = usePortal();
  const [claim, setClaim] = useState('anyone');
  return <Modal title="Add more people" onClose={onClose}>
    <form onSubmit={async e => {
      e.preventDefault(); const fd = new FormData(e.currentTarget);
      if (await run(() => call('/api/job/share', { id: j.id, people: fd.get('people'), claim, needs: fd.getAll('needs') }), 'Opened to more people')) onClose();
    }}>
      <p className="muted">{taken ? `${taken} on it now. ` : ''}Each new person gets their own copy, submits their own result and is rated and paid separately.</p>
      <label>Total people on this job<input name="people" type="number" required min={taken + 1} max="50" defaultValue={Math.max(j.slots || 1, taken + 1)} /></label>
      <label>Who can claim the free places<select value={claim} onChange={e => setClaim(e.target.value)}><option value="anyone">Every worker</option><option value="skills">Only workers with a matching skill</option></select></label>
      {claim === 'skills' && <Pick name="needs" label="Skills needed" options={SKILLS} />}
      <div className="actions end"><button type="button" className="ghost" onClick={onClose}>Cancel</button><button>Open places</button></div>
    </form>
  </Modal>;
}

/* ---------- new or edit job ---------- */
export function JobForm({ job, onClose, project = '' }: { job?: any; onClose: () => void; project?: string }) {
  const { d, load } = usePortal();
  const workers = d.users.filter((u: any) => u.role === 'worker' && !u.testing);
  const types = d.lists.jobTypes;
  const [type, setType] = useState<string>(job?.type || '');
  const [details, setDetails] = useState<string>(job?.details || '');
  const [who, setWho] = useState('open');
  const [proj, setProj] = useState<string>(job?.project ?? project);
  const [busy, setBusy] = useState(false);
  const [claim, setClaim] = useState(job && !job.anyone ? 'skills' : 'anyone');
  const guides = types.map((t: any) => t.guide);
  const pickType = (name: string) => {
    setType(name);
    const t = types.find((x: any) => x.name === name);
    // only replace text the person has not written themselves
    if (t && (!details.trim() || guides.includes(details))) setDetails(t.guide);
  };
  async function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); const fd = new FormData(e.currentTarget), v: any = Object.fromEntries(fd);
    delete v.files; delete v.uids; v.anyone = v.claim === 'skills' ? 0 : 1; delete v.claim;
    if (v.project === '__new') v.project = String(v.newProject || '').trim();
    delete v.newProject;
    if ((job && !job.uid) || (!job && who === 'open')) v.needs = v.anyone ? [] : fd.getAll('needs');
    const uids = fd.getAll('uids');
    if (!job && who === 'people' && !uids.length) return toast('Choose at least one person, or post it as open', true);
    setBusy(true);
    try {
      if (job) { await call('/api/job/update', { id: job.id, ...v }); await attach(job.id, 'brief', 'Attachment', filesOf(fd)); }
      else {
        const r = await call('/api/jobs', { ...v, uids: who === 'people' ? uids : [] });
        for (const id of r.ids) await attach(id, 'brief', 'Attachment', filesOf(fd));
      }
      await load(); toast(job ? 'Job updated' : 'Job posted'); onClose();
    } catch (x: any) { toast(x.message, true); }
    setBusy(false);
  }
  return <Modal title={job ? 'Edit job' : 'New job'} onClose={onClose}>
    <form onSubmit={save}><fieldset className="plain" disabled={busy}>
      <div className="grid2">
        <label>Type of work<select name="type" value={type} onChange={e => pickType(e.target.value)}><option value="">Choose a type</option>{types.map((t: any) => <option key={t.name}>{t.name}</option>)}</select></label>
        <label>Project<select name="project" value={proj} onChange={e => setProj(e.target.value)}><option value="">No project</option>{d.projects.filter((p: any) => p.status !== 'archived').map((p: any) => <option key={p.id}>{p.name}</option>)}<option value="__new">+ New project…</option></select></label>
      </div>
      {proj === '__new' && <label>New project name<input name="newProject" required /></label>}
      <label>Title<input name="title" defaultValue={job?.title} required placeholder="What needs to be done" /></label>
      <label>Guidance and steps<textarea name="details" rows={6} value={details} onChange={e => setDetails(e.target.value)} placeholder="Choose a type to fill in a checklist, or write your own" /></label>
      <label>Links, one per line (repository, app, brief, design)<textarea name="link" rows={2} defaultValue={job?.link} placeholder="https://…" /></label>
      {!job && <>
        <Tabs value={who} onChange={setWho} items={[['open', 'Open job: people claim it'], ['people', 'Assign to people']]} />
        {who === 'people' ? <><Pick name="uids" label="Who does it (each person gets their own copy)" options={workers.map((u: any) => ({ id: u.id, label: u.name + (u.title ? ` · ${u.title}` : '') }))} />
          {!workers.length && <p className="muted">No workers yet. Invite people first, or post it as open.</p>}</>
          : <OpenFields claim={claim} setClaim={setClaim} />}
      </>}
      {job && !job.uid && <OpenFields claim={claim} setClaim={setClaim} job={job} />}
      {job && job.uid && <input type="hidden" name="claim" value={job.anyone ? 'anyone' : 'skills'} />}
      <div className="grid2">
        <label>Start<input name="start" type="date" defaultValue={job?.start || d.today} /></label>
        <label>Due<input name="due" type="date" required defaultValue={job?.due} /></label>
        <label>Pay per person (KES)<input name="pay" type="number" min="0" defaultValue={job?.pay ?? ''} disabled={!!job?.paid || job?.status === 'paying' || job?.test === 1} /></label>
        <label>Priority<select name="priority" defaultValue={job?.priority || 'normal'}><option>normal</option><option>high</option><option>urgent</option></select></label>
      </div>
      <label>Attach files (any format)<input name="files" type="file" multiple /></label>
      <div className="actions end"><button type="button" className="ghost" onClick={onClose}>Cancel</button><button>{job ? 'Save changes' : 'Post job'}</button></div>
    </fieldset></form>
  </Modal>;
}

/* ---------- one job ---------- */
export function JobDrawer({ id, onClose }: { id: number; onClose: () => void }) {
  const { d, me, admin, load, run, who, go } = usePortal();
  const [share, setShare] = useState(false);
  const [edit, setEdit] = useState(false);
  const j = d.open.find((x: any) => x.id === id) || d.jobs.find((x: any) => x.id === id);
  if (!j) return <Modal side title="Job" onClose={onClose}><Empty text="This job is not available to you any more." /></Modal>;
  const mine = j.uid === me.id;
  const lead = !admin && !mine && !!me.lead && !j.test && d.team.find((u: any) => u.id === j.uid)?.dept === me.dept;
  const posts = d.posts.filter((p: any) => p.job === j.id).slice().reverse();
  const files = posts.filter((p: any) => p.file || p.kind === 'submission');
  const talk = posts.filter((p: any) => p.kind !== 'submission' && p.kind !== 'brief');
  const log = d.log.filter((x: any) => x.job === j.id);
  const group = d.jobs.filter((x: any) => x.uid && x.grp && x.grp === j.grp);
  const taken = j.uid ? Math.max(1, group.length) : j.taken || 0;
  const project = d.projects.find((p: any) => p.name === j.project);
  const approve = async () => {
    const v = await form('Approve this work', [{ name: 'score', label: 'Rating out of 100 (leave empty to rate it automatically)', type: 'number' }], 'Approve');
    if (v) run(() => call('/api/step', { id: j.id, to: 'approved', score: v.score }), 'Approved');
  };
  const at = STAGES.indexOf(j.status === 'paying' ? 'approved' : j.status);
  const step = (to: string, done?: string) => run(() => call('/api/step', { id: j.id, to }), done);
  const askChanges = async () => {
    const v = await form('Ask for changes', [{ name: 'why', label: 'What should change?', type: 'textarea', required: true }], 'Send back');
    if (v) run(async () => { await call('/api/post?' + new URLSearchParams({ kind: 'comment', job: String(j.id), body: 'Changes needed: ' + v.why }), {}); await call('/api/step', { id: j.id, to: 'changes' }); }, 'Sent back');
  };
  const pay = async () => { if (await ask('Pay with M-Pesa?', `Send ${money(j.pay)} to ${who(j.uid)} on ${d.users.find((u: any) => u.id === j.uid)?.payinfo || 'no number saved'}.`, 'Send money')) run(() => call('/api/pay', { id: j.id }).finally(load), 'Payment sent to M-Pesa'); };
  return <Modal side title={j.title} onClose={onClose}>
    <div className="row wrap">
      <Badge text={!j.uid ? (j.full ? 'full' : 'open') : j.status} />{j.priority && j.priority !== 'normal' && <Badge text={j.priority} />}{overdue(j, d.today) && <Badge text="overdue" />}
      {j.type && <Badge text={j.type} tone="blue" />}{j.test === 1 && <Badge text="entry test" tone="purple" />}
    </div>
    {j.uid && <ol className="flow" aria-label={'Status: ' + j.status}>{STAGES.map((x, i) => <li key={x} className={i <= at ? 'on' : ''}>{x}</li>)}</ol>}
    <dl className="facts">
      <div><dt>Project</dt><dd>{j.project || '—'}</dd></div>
      <div><dt>Person</dt><dd>{who(j.uid) || (taken ? `${taken} claimed` : 'Not claimed')}</dd></div>
      {!j.uid && places(j) && <div><dt>Places</dt><dd>{places(j)}</dd></div>}
      {j.needs && <div><dt>Skills needed</dt><dd>{j.needs}</dd></div>}
      <div><dt>Posted</dt><dd>{day(j.posted) || '—'}</dd></div>
      <div><dt>Start → due</dt><dd>{day(j.start)} → {day(j.due)}</dd></div>
      {j.expires && <div><dt>Open until</dt><dd>{day(j.expires)}{j.expires < d.today ? ' (expired)' : ''}</dd></div>}
      <div><dt>Pay</dt><dd>{j.needs_price ? 'Waiting for a price' : money(j.pay)}</dd></div>
      {j.score != null && <div><dt>Score</dt><dd>{Math.round(j.score)} / 100</dd></div>}
      {j.revisions > 0 && <div><dt>Change requests</dt><dd>{j.revisions}</dd></div>}
    </dl>
    {admin && !j.uid && !j.full && <div className="note">{j.see} worker{j.see === 1 ? '' : 's'} can claim this job.{Object.entries(j.why || {}).map(([why, names]: any) => <div key={why}>Hidden from {names.join(', ')}: {why}.</div>)}</div>}
    {j.details && <p className="pre box">{j.details}</p>}
    <LinkList text={j.link} />
    {project && <button type="button" className="line" onClick={() => go('projects', project.id)}><span><b>{project.name}</b><small className="muted"> {project.summary ? project.summary.slice(0, 90) : 'Project'}</small></span><small>View project</small></button>}
    {j.payment && <p className="muted">{j.payment}</p>}

    <div className="actions">
      {!admin && !j.uid && <button onClick={() => run(() => call('/api/claim', { id: j.id }), 'Job claimed. Confirm that you received it.')}>Claim this job</button>}
      {mine && STEP[j.status] && <button onClick={() => step(STEP[j.status][0])}><Check size={15} />{STEP[j.status][1]}</button>}
      {admin && j.test === 1 && !['paid', 'failed'].includes(j.status) && <>{j.status === 'submitted' && <button onClick={() => run(() => call('/api/test', { id: j.id, pass: true }), 'Passed. They can now take jobs.')}>Pass the test</button>}
        <button className="danger" onClick={async () => { if (await ask('Fail this test?', 'A second fail suspends the account.', 'Fail test', true)) run(() => call('/api/test', { id: j.id, pass: false }), 'Marked as not passed'); }}>Fail</button></>}
      {admin && !j.test && j.status === 'submitted' && <><button onClick={approve}><Check size={15} />{j.lead_ok ? 'Final approval' : 'Approve'}</button><button className="ghost" onClick={askChanges}><RotateCcw size={15} />Ask for changes</button></>}
      {lead && j.status === 'submitted' && (j.lead_ok ? <span className="note">You approved this. Waiting for the admin.</span> : <><button onClick={() => run(() => call('/api/lead/approve', { id: j.id }), 'Sent to admin for final approval')}>Approve and send to admin</button><button className="ghost" onClick={askChanges}>Ask for changes</button></>)}
      {admin && j.status === 'approved' && j.pay > 0 && <><button onClick={pay}>Pay with M-Pesa</button><button className="ghost" onClick={async () => { if (await ask('Record as paid?', 'Use this when you paid outside the portal.')) step('paid', 'Recorded as paid'); }}>Mark paid</button></>}
      {admin && j.status === 'paying' && <><button onClick={async () => { if (await ask('Confirm payment', 'Does the M-Pesa statement show this payment?')) step('paid'); }}>Confirm paid</button><button className="ghost" onClick={async () => { if (await ask('Reset payment?', 'Only do this if the statement shows NO payment.', 'Reset', true)) step('reset'); }}>Reset</button></>}
      {admin && j.needs_price === 1 && <button onClick={async () => { const v = await form('Set the price', [{ name: 'pay', label: 'Pay (KES)', type: 'number', required: true }]); if (v) run(() => call('/api/price', { id: j.id, pay: v.pay }), 'Price set'); }}>Set price</button>}
    </div>

    {mine && j.status === 'started' && <ActionForm className="box" done="Submitted for review" onSubmit={async (v, fd) => {
      await attach(j.id, 'submission', v.body || 'Work', filesOf(fd));
      if (!filesOf(fd).some(f => f.size)) await call('/api/post?' + new URLSearchParams({ kind: 'submission', job: String(j.id), body: v.body }), {});
      await call('/api/step', { id: j.id, to: 'submitted' });
    }}>
      <h3>Submit your work</h3>
      <label>What you did (and any links)<textarea name="body" rows={3} required /></label>
      <label>Files<input name="files" type="file" multiple /></label>
      <div className="actions"><button><Send size={15} />Submit for review</button>
        <button type="button" className="ghost" onClick={() => navigator.geolocation.getCurrentPosition(
          p => run(() => call('/api/post?' + new URLSearchParams({ kind: 'comment', job: String(j.id), body: `My location: https://maps.google.com/?q=${p.coords.latitude},${p.coords.longitude}` }), {}), 'Location shared'),
          () => toast('Location was not shared', true))}><MapPin size={15} />Share location once</button></div>
    </ActionForm>}

    {files.length > 0 && <><h3>{j.uid ? 'Files and submissions' : 'Files to preview'}</h3>{files.map((p: any) => <div className="entry" key={p.id}>
      <div><b>{who(p.uid) || 'Admin'}</b> <Badge text={p.kind} tone={p.kind === 'submission' ? 'amber' : 'grey'} /> <small className="muted">{time(p.at)}</small><p>{p.body}</p><LinkList text={p.body} /></div>
      <div className="row wrap">{p.file && <FileChip path={`/api/file/${p.id}`} name={p.file} />}{admin && <button className="icon" aria-label="Delete" onClick={async () => { if (await ask('Delete this upload?', undefined, 'Delete', true)) run(() => call('/api/post/delete', { id: p.id })); }}><Trash2 size={14} /></button>}</div>
    </div>)}</>}

    {(admin || !!me.lead) && group.length > 1 && <><h3>Everyone on this job ({group.length})</h3>{group.map((x: any) => <button type="button" className="line" key={x.id} aria-current={x.id === j.id} onClick={() => go('jobs', x.id)}>
      <span>{who(x.uid)}{x.id === j.id ? ' (showing)' : ''}</span><span className="row"><small>{x.score != null ? `${Math.round(x.score)} / 100` : 'not rated'}</small><Badge text={x.status} /></span></button>)}</>}

    {!j.test && <><h3>{j.uid ? 'Messages' : 'Questions and announcements'}</h3>
      <Talk items={talk} group={admin && j.uid ? group.length : 0} empty={!j.uid && !admin ? 'Ask a question before claiming. Only the admin sees it.' : undefined}
        people={[...d.team.filter((u: any) => u.role === 'admin' || u.id === j.uid || (u.lead && u.dept === d.team.find((x: any) => x.id === j.uid)?.dept) || talk.some((m: any) => m.uid === u.id))].filter((u: any) => admin || j.uid || u.role === 'admin')}
        onSend={(body, to) => call('/api/post?' + new URLSearchParams({ kind: 'comment', body, job: String(j.id), ...(to === 'all' ? { all: '1' } : to ? { to } : {}) }), {})}
        extra={m => m.file && <FileChip path={`/api/file/${m.id}`} name={m.file} />} /></>}

    {log.length > 0 && <><h3>History</h3><ul className="timeline">{log.map((x: any) => <li key={x.id}><b>{who(x.uid) || 'Admin'}</b> {x.what}<small>{time(x.at)}</small></li>)}</ul></>}

    {admin && <div className="actions danger-zone">
      <button className="ghost" onClick={() => setEdit(true)}><Pencil size={15} />Edit job</button>
      {!j.test && <button className="ghost" onClick={() => setShare(true)}><Users size={15} />Add more people</button>}
      {['assigned', 'received', 'started'].includes(j.status) && j.uid && !j.test && <label className="inline-label"><User size={14} />Move to<select value="" onChange={e => { const uid = e.target.value; if (uid) run(() => call('/api/reassign', { id: j.id, uid }), 'Moved'); }}><option value="">choose</option>{d.users.filter((u: any) => u.role === 'worker' && u.id !== j.uid && !u.testing).map((u: any) => <option key={u.id} value={u.id}>{u.name}</option>)}</select></label>}
      {!j.paid && j.status !== 'paying' && <button className="danger" onClick={async () => { if (await ask('Delete this job?', !j.uid && taken ? 'Only the open places are removed. People who claimed it keep their own copy.' : 'Its files and messages are removed too.', 'Delete job', true)) { if (await run(() => call('/api/job/delete', { id: j.id }), 'Job deleted')) onClose(); } }}><Trash2 size={15} />Delete</button>}
    </div>}
    {edit && <JobForm job={j} onClose={() => setEdit(false)} />}
    {share && <ShareForm j={j} taken={taken} onClose={() => setShare(false)} />}
  </Modal>;
}

/* ---------- the page ---------- */
export function Jobs() {
  const { d, me, admin, run } = usePortal();
  const lead = !admin && !!me.lead;
  const [scope, setScope] = useState(admin ? 'all' : 'mine');
  const [tab, setTab] = useState('active');
  const [layout, setLayout] = useState(() => localStorage.getItem('yp-jobs-view') || 'list');
  const [find, setFind] = useState('');
  const [add, setAdd] = useState(false);
  const base = scope === 'mine' ? d.jobs.filter((j: any) => j.uid === me.id) : scope === 'team' ? d.jobs.filter((j: any) => j.uid !== me.id && j.uid) : d.jobs;
  const text = (j: any) => `${j.title} ${j.project} ${j.type} ${d.names[j.uid] || ''}`.toLowerCase().includes(find.toLowerCase());
  const sets: Record<string, any[]> = {
    active: base.filter((j: any) => j.uid && !FINISHED.includes(j.status)),
    review: base.filter((j: any) => j.status === 'submitted'),
    overdue: base.filter((j: any) => j.uid && overdue(j, d.today)),
    open: admin ? d.open.filter((j: any) => !j.full) : d.open,
    done: base.filter((j: any) => FINISHED.includes(j.status)),
  };
  const list = (sets[tab] || []).filter(text);
  const view = (v: string) => { localStorage.setItem('yp-jobs-view', v); setLayout(v); };
  return <>
    <Head title="Jobs" sub={admin ? 'Post work, follow progress and approve it.' : 'Your work, and open jobs you can claim.'}>
      {(admin) && <button onClick={() => setAdd(true)}><Plus size={16} />New job</button>}
    </Head>
    {me.testing === 1 && <div className="note warn"><b>You are on your entry test.</b> Finish it by the deadline; other jobs open once you pass.
      {me.fails === 1 && (me.retry ? ' Second attempt requested.' : <button onClick={() => run(() => call('/api/retry', {}), 'Request sent')}>Request second and final attempt</button>)}</div>}
    {lead && <Tabs value={scope} onChange={setScope} items={[['mine', 'My jobs'], ['team', 'My department', base && d.jobs.filter((j: any) => j.uid !== me.id && j.status === 'submitted' && !j.lead_ok).length]]} />}
    <div className="toolbar">
      <Tabs value={tab} onChange={setTab} items={[['active', 'Active', sets.active.length], ['review', 'In review', sets.review.length], ['overdue', 'Overdue', sets.overdue.length], ['open', 'Open to claim', sets.open.length], ['done', 'Finished']]} />
      <div className="row">
        <span className="search"><Search size={14} /><input value={find} onChange={e => setFind(e.target.value)} placeholder="Search jobs" aria-label="Search jobs" /></span>
        <button className="icon" aria-pressed={layout === 'list'} aria-label="List view" onClick={() => view('list')}><List size={16} /></button>
        <button className="icon" aria-pressed={layout === 'board'} aria-label="Board view" onClick={() => view('board')}><Columns3 size={16} /></button>
      </div>
    </div>
    {!admin && tab === 'active' && d.open.length > 0 && <><h3>Open to claim ({d.open.length})</h3><div className="cards">{d.open.map((j: any) => <JobCard key={j.id} j={j} />)}</div><h3>My work</h3></>}
    {layout === 'board' ? <div className="board">{['assigned', 'received', 'started', 'submitted', 'approved', 'paid'].map(s => {
      const col = base.filter((j: any) => j.uid && (j.status === s || s === 'approved' && j.status === 'paying')).filter(text);
      return <div key={s}><h3>{s}<em>{col.length}</em></h3>{col.map((j: any) => <JobCard key={j.id} j={j} />)}</div>;
    })}</div>
      : list.length ? <div className="cards">{list.map((j: any) => <JobCard key={j.id} j={j} />)}</div> : <Empty text={tab === 'open' ? 'No open jobs right now.' : 'Nothing here.'}>{admin && tab !== 'done' && <button onClick={() => setAdd(true)}>Post a job</button>}</Empty>}
    {add && <JobForm onClose={() => setAdd(false)} />}
  </>;
}
