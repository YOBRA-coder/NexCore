import { useState } from 'react';
import { UserPlus, KeyRound, Trash2, Ban, Send, ClipboardCheck, Search, Download, Crown, FileText } from 'lucide-react';
import { call, csv, fetchBlob, uploadImage } from './api';
import { usePortal, Head, Empty, Badge, Avatar, Modal, Tabs, Pick, ActionForm, ask, form, showLink, toast, day, money, FileChip } from './ui';
import { SKILLS } from '../utils/data';

const skillsOf = (s?: string) => String(s || '').split(', ').filter(Boolean);
export const STAFF = (u: any) => !['admin', 'applicant', 'rejected', 'client'].includes(u.role);
const opt = (list: string[], now = '') => ['', ...list, ...(now && !list.includes(now) ? [now] : [])].map(x => <option key={x} value={x}>{x || 'Not set'}</option>);

function Fields({ u }: { u?: any }) {
  const { d } = usePortal();
  return <>
    <div className="grid2">
      <label>Designation<input name="title" defaultValue={u?.title} placeholder="e.g. Frontend developer" list="titles" /></label>
      <datalist id="titles">{[...new Set(d.team.map((x: any) => x.title).filter(Boolean))].map((t: any) => <option key={t} value={t} />)}</datalist>
      <label>Rank<select name="rank" defaultValue={u?.rank}>{opt(d.lists.ranks, u?.rank)}</select></label>
      <label>Work type<select name="worktype" defaultValue={u?.worktype}>{opt(d.lists.worktypes, u?.worktype)}</select></label>
      <label>Department<select name="dept" defaultValue={u?.dept}>{opt(d.departments.map((x: any) => x.name), u?.dept)}</select></label>
    </div>
    <Pick name="skills" label="Skills" options={SKILLS} value={skillsOf(u?.skills)} />
  </>;
}
const values = (fd: FormData) => ({ ...Object.fromEntries(fd), skills: fd.getAll('skills').join(', ') }) as any;

export async function sendReset(run: any, u: any) {
  if (!await ask('Send a password reset?', `${u.name} gets a link to set a new password. It works for 48 hours.`, 'Send link')) return;
  let r: any;
  if (await run(async () => { r = await call('/api/reset-link', { id: u.id }); })) showLink('Password reset link', r.link, r.emailed);
}

function PersonDrawer({ u, onClose }: { u: any; onClose: () => void }) {
  const { d, run, load, go } = usePortal();
  const jobs = d.jobs.filter((j: any) => j.uid === u.id);
  const signed = d.signatures.find((s: any) => s.uid === u.id);
  const invite = async (test = false) => {
    let r: any;
    if (await run(async () => { r = await call('/api/invite', { id: u.id, test }); })) showLink(r.test ? 'Invite sent with an entry test' : 'Invite link', r.link, r.emailed);
  };
  return <Modal side title={u.name} onClose={onClose}>
    <div className="row wrap">
      <label className="photo-pick" title="Change photo"><Avatar u={u} size={72} /><small>Change photo</small>
        <input type="file" accept="image/png,image/jpeg,image/webp" onChange={e => { const f = e.target.files?.[0]; if (f) run(async () => { await call('/api/person/save', { id: u.id, photo: await uploadImage(f) }); }, 'Photo saved'); }} /></label>
      <div><div className="row wrap"><Badge text={u.role} tone={u.role === 'worker' ? 'green' : 'grey'} />{!!u.lead && <Badge text="team lead" tone="amber" />}{!!u.testing && <Badge text={`on test · ${u.fails} failed${u.retry ? ' · asks for retry' : ''}`} tone="purple" />}</div>
        <p className="muted">{u.email}<br />Rating {u.rating ?? 'new'} · {u.points} challenge points · Paid {money(u.paid)} · Owed {money(u.owed)}</p>
        <p className="muted">{u.address}{u.payinfo && ` · M-Pesa ${u.payinfo}`}</p>
        <p className="muted">{signed ? `Signed agreement v${signed.version} as "${signed.signature}" on ${day(signed.at)}` : u.agreed ? `Accepted agreement v${u.agreed}` : 'Has not signed the work agreement'}</p></div>
    </div>
    <ActionForm reset={false} done="Saved" onSubmit={(_, fd) => call('/api/person/save', { id: u.id, ...values(fd), lead: fd.has('lead'), hr: fd.has('hr'), public: fd.has('public') })}>
      <div className="grid2"><label>Name<input name="name" defaultValue={u.name} required /></label><label>Email<input name="email" type="email" defaultValue={u.email} required /></label></div>
      <Fields u={u} />
      <div className="checks">
        <label><input type="checkbox" name="lead" defaultChecked={!!u.lead} /> Team lead of the department (assigns and reviews work)</label>
        <label><input type="checkbox" name="hr" defaultChecked={!!u.hr} /> Handles job applications (HR)</label>
        <label><input type="checkbox" name="public" defaultChecked={!!u.public} /> Show on the public website team page</label>
      </div>
      <div className="actions"><button>Save changes</button></div>
    </ActionForm>
    <h3>Account</h3>
    <div className="actions">
      {u.role === 'worker' && <button className="ghost" onClick={() => sendReset(run, u)}><KeyRound size={15} />Reset password</button>}
      <button className="ghost" onClick={() => invite()}><Send size={15} />{u.role === 'worker' ? 'Re-send invite' : 'Reactivate and invite'}</button>
      {u.role === 'worker' && <button className="ghost" onClick={async () => { if (await ask('Give an entry test?', 'A test is written to match their skills. Other jobs stay closed to them until they pass.', 'Create test')) run(async () => { const r = await call('/api/test/assign', { uid: u.id }); toast(`Test "${r.title}" assigned, due ${day(r.due)}`); }); }}><ClipboardCheck size={15} />Give entry test</button>}
      {u.role === 'worker' && <button className="danger" onClick={async () => { if (await ask(`Deactivate ${u.name}?`, 'This blocks their sign-in and removes their upcoming shifts. Records stay.', 'Deactivate', true)) run(() => call('/api/deactivate', { id: u.id }), 'Deactivated'); }}><Ban size={15} />Deactivate</button>}
      <button className="danger" onClick={async () => { if (await ask(`Delete ${u.name} for good?`, 'Only possible when they have no jobs or payment records.', 'Delete', true)) { if (await run(() => call('/api/person/delete', { id: u.id }), 'Deleted')) onClose(); } }}><Trash2 size={15} />Delete</button>
    </div>
    <h3>Jobs ({jobs.length})</h3>
    {jobs.slice(-8).reverse().map((j: any) => <button type="button" className="line" key={j.id} onClick={() => { onClose(); load(); go('jobs', j.id); }}><span>{j.title}</span><Badge text={j.status} /></button>)}
  </Modal>;
}

function AddPerson({ onClose }: { onClose: () => void }) {
  const { load } = usePortal();
  const [busy, setBusy] = useState(false);
  return <Modal title="Add a person" onClose={onClose}>
    <form onSubmit={async e => {
      e.preventDefault(); const fd = new FormData(e.currentTarget), v = values(fd); setBusy(true);
      try {
        const { id } = await call('/api/user', { name: v.name, email: v.email });
        await call('/api/person/save', { id, title: v.title, rank: v.rank, worktype: v.worktype, dept: v.dept, skills: v.skills });
        const r = await call('/api/invite', { id, test: fd.has('test') });
        await load(); onClose(); showLink(r.test ? 'Invite sent with an entry test' : 'Invite link', r.link, r.emailed);
      } catch (x: any) { toast(x.message, true); await load(); }
      setBusy(false);
    }}><fieldset className="plain" disabled={busy}>
      <div className="grid2"><label>Name<input name="name" required /></label><label>Email<input name="email" type="email" required /></label></div>
      <Fields />
      <div className="checks"><label><input type="checkbox" name="test" /> Must pass an entry test first (written automatically from their skills)</label></div>
      <div className="actions end"><button type="button" className="ghost" onClick={onClose}>Cancel</button><button>Add and invite</button></div>
    </fieldset></form>
  </Modal>;
}

/* ---------- applications ---------- */
function ApplicationFile({ id, n, url }: { id: number; n: number; url: string }) {
  const [view, setView] = useState<{ src: string; type: string } | null>(null);
  const [error, setError] = useState('');
  const close = () => { if (view) URL.revokeObjectURL(view.src); setView(null); setError(''); };
  return <>
    <button type="button" className="chip" onClick={async () => {
      try { const b = await fetchBlob(`/api/application/${id}/file?n=${n}`); if (!['application/pdf', 'image/png', 'image/jpeg'].includes(b.type)) { setError('This file type (for example Word) cannot be previewed. Open the original to download it.'); return; } setView({ src: URL.createObjectURL(b), type: b.type }); }
      catch (e: any) { setError(e.message); }
    }}><FileText size={14} />Cloudinary copy{n ? ' ' + (n + 1) : ''}</button>
    {(view || error) && <Modal title="Application file" onClose={close}>
      <div className="actions"><a className="btn ghost" href={url} target="_blank" rel="noreferrer">Open original</a></div>
      {error ? <p className="note warn">{error}</p> : view!.type === 'application/pdf' ? <iframe className="preview" src={view!.src} title="CV" /> : <img className="preview" src={view!.src} alt="CV" />}
    </Modal>}
  </>;
}

export function Applications() {
  const { d, admin, run, load } = usePortal();
  if (!d.applications?.length) return <Empty text="No applications are waiting." />;
  return <>{d.applications.map((u: any) => {
    const urls: string[] = u.note.match(/https?:\/\/\S+/g) || [];
    const save = async (el: HTMLFormElement, rec: string) => {
      const fd = new FormData(el);
      run(() => call('/api/hr/review', { id: u.id, rec, note: fd.get('note'), title: fd.get('title'), skills: fd.getAll('skills').join(', ') }), 'Review saved');
    };
    return <details key={u.id} className="card">
      <summary><span className="row"><Avatar u={u} size={32} /><b>{u.name}</b></span><Badge text={u.rec ? 'HR ' + u.rec : 'waiting for HR'} tone={u.rec === 'recommended' ? 'green' : u.rec ? 'red' : 'amber'} /></summary>
      <p><a href={`mailto:${u.email}`}>{u.email}</a></p>
      <p className="pre">{u.note.replace(/https?:\/\/\S+/g, '').trim()}</p>
      <div className="row wrap">{u.files?.map((f: any) => <FileChip key={f.id} path={`/api/application/file/${f.id}`} name={f.name} />)}{urls.map((url, n) => <ApplicationFile key={url} id={u.id} n={n} url={url} />)}</div>
      {!u.files?.length && !urls.length && <p className="muted">No CV attached.</p>}
      <form onSubmit={e => e.preventDefault()}>
        <label>Designation<input name="title" defaultValue={u.title} /></label>
        <Pick name="skills" label="Skills" options={SKILLS} value={skillsOf(u.skills)} />
        <label>HR notes<textarea name="note" defaultValue={u.hr_note} rows={3} /></label>
        <div className="actions">
          <button type="button" className="ghost" onClick={e => save(e.currentTarget.form!, 'recommended')}>Recommend</button>
          <button type="button" className="ghost" onClick={e => save(e.currentTarget.form!, 'declined')}>Advise against</button>
          {admin && <button type="button" onClick={async e => {
            // read the form now, so a designation typed here is not lost
            const fd = new FormData(e.currentTarget.form!);
            const v = await form('Approve and invite ' + u.name, [{ name: 'test', label: 'Entry test first?', options: ['No test', 'Yes, give a test'] }], 'Invite');
            if (!v) return;
            let r: any;
            if (await run(async () => { r = await call('/api/invite', { id: u.id, title: fd.get('title'), skills: fd.getAll('skills').join(', '), test: v.test.startsWith('Yes') }); })) { await load(); showLink('Invite link', r.link, r.emailed); }
          }}>Approve and invite</button>}
          {admin && <button type="button" className="danger" onClick={async () => { if (await ask(`Reject ${u.name}?`, undefined, 'Reject', true)) run(() => call('/api/hr/reject', { id: u.id })); }}>Reject</button>}
          {admin && <button type="button" className="icon" aria-label="Delete application" onClick={async () => { if (await ask('Delete this application?', undefined, 'Delete', true)) run(() => call('/api/application/delete', { id: u.id })); }}><Trash2 size={15} /></button>}
        </div>
      </form>
    </details>;
  })}</>;
}

export function People() {
  const { d, id, go } = usePortal();
  const [tab, setTab] = useState(id === 'applications' ? 'applications' : 'staff');
  const [find, setFind] = useState('');
  const [add, setAdd] = useState(false);
  const staff = d.users.filter(STAFF).filter((u: any) => `${u.name} ${u.email} ${u.title} ${u.skills} ${u.dept} ${u.rank}`.toLowerCase().includes(find.toLowerCase()));
  const shown = staff.filter((u: any) => tab === 'inactive' ? u.role !== 'worker' : u.role === 'worker');
  const open = d.users.find((u: any) => String(u.id) === id);
  return <>
    <Head title="People" sub="Staff, leads and applications.">
      <button className="ghost" onClick={() => csv([['Name', 'Email', 'Designation', 'Rank', 'Type', 'Department', 'Lead', 'Skills', 'Status', 'Rating', 'Paid', 'Owed'], ...d.users.filter(STAFF).map((u: any) => [u.name, u.email, u.title, u.rank, u.worktype, u.dept, u.lead ? 'Yes' : '', u.skills, u.role, u.rating, u.paid, u.owed])], 'yobby-people.csv')}><Download size={15} />Export</button>
      <button onClick={() => setAdd(true)}><UserPlus size={16} />Add person</button>
    </Head>
    <div className="toolbar">
      <Tabs value={tab} onChange={setTab} items={[['staff', 'Staff', d.users.filter((u: any) => u.role === 'worker').length], ['applications', 'Applications', d.applications?.length], ['inactive', 'Inactive']]} />
      {tab !== 'applications' && <span className="search"><Search size={14} /><input placeholder="Search name, skill, department" aria-label="Search people" value={find} onChange={e => setFind(e.target.value)} /></span>}
    </div>
    {tab === 'applications' ? <Applications /> : shown.length ? <div className="cards">{shown.map((u: any) => <button type="button" className="card person" key={u.id} onClick={() => go('people', u.id)}>
      <div className="row"><Avatar u={u} size={48} /><div><b>{u.name}</b> {!!u.lead && <Crown size={14} className="gold" aria-label="Team lead" />}<br /><span>{u.title || <i className="muted">No designation yet</i>}</span></div></div>
      <div className="meta"><span>{u.dept || 'No department'}</span>{u.rank && <span>{u.rank}</span>}{u.worktype && <span>{u.worktype}</span>}<span>Rating {u.rating ?? 'new'}</span></div>
      <div className="tags">{skillsOf(u.skills).length ? skillsOf(u.skills).map(s => <span key={s}>{s}</span>) : <i className="muted">No skills selected</i>}</div>
      {(!!u.testing || u.role !== 'worker') && <div className="row">{u.role !== 'worker' && <Badge text={u.role} />}{!!u.testing && <Badge text="on entry test" tone="purple" />}</div>}
    </button>)}</div> : <Empty text="No one here yet." />}
    {open && STAFF(open) && <PersonDrawer key={open.id} u={open} onClose={() => go('people')} />}
    {add && <AddPerson onClose={() => setAdd(false)} />}
  </>;
}
