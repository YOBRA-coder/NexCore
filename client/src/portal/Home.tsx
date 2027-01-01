// The first screen: what needs attention, and the reader's own profile.
import { useState } from 'react';
import { Briefcase, Users, ClipboardCheck, Wallet, Star, Inbox as InboxIcon, FileUser, Crown, AlertTriangle, CalendarDays, Bell } from 'lucide-react';
import { call, uploadImage } from './api';
import { usePortal, Head, Badge, Avatar, Stat, Bars, Meter, Pick, ActionForm, time, money, day } from './ui';
import { JobCard, overdue, FINISHED } from './Jobs';
import { Card } from './Finance';
import { DepartmentView } from './Team';
import { SKILLS } from '../utils/data';

export function Overview() {
  const { d, me, admin, go } = usePortal();
  const mine = d.jobs.filter((j: any) => j.uid === me.id);
  const review = d.jobs.filter((j: any) => j.status === 'submitted' && (admin || j.uid !== me.id && !j.lead_ok));
  const late = (admin ? d.jobs : mine).filter((j: any) => j.uid && overdue(j, d.today));
  const soon = d.events.filter((e: any) => e.end.slice(0, 10) >= d.today && (admin || !e.uid || e.uid === me.id)).filter((e: any, i: number, a: any[]) => !e.grp || a.findIndex(x => x.grp === e.grp && x.start === e.start) === i).slice(0, 5);
  const todo: [string, () => void][] = [];
  if (admin) {
    if (d.health.defaultPassword) todo.push(['Change the default admin password. It is written in the source code.', () => go('settings')]);
    if (!d.health.agreement) todo.push(['Publish a work agreement so new people must sign before starting.', () => go('settings', 'agreement')]);
    const unpriced = d.jobs.filter((j: any) => j.needs_price); if (unpriced.length) todo.push([`${unpriced.length} job(s) assigned by a lead need a price.`, () => go('jobs', unpriced[0].id)]);
    const hidden = d.open.filter((j: any) => !j.see && !j.full); if (hidden.length) todo.push([`${hidden.length} open job(s) that no worker can see.`, () => go('jobs', hidden[0].id)]);
    const retry = d.users.filter((u: any) => u.retry); if (retry.length) todo.push([`${retry[0].name} asks for a second test attempt.`, () => go('people', retry[0].id)]);
    if (!d.users.some((u: any) => u.role === 'worker')) todo.push(['Add your first team member.', () => go('people')]);
  } else {
    const fresh = mine.filter((j: any) => j.status === 'assigned'); if (fresh.length) todo.push([`${fresh.length} new job(s) waiting for you to confirm.`, () => go('jobs', fresh[0].id)]);
    if (!me.photo) todo.push(['Add a profile photo for your staff card.', () => go('me')]);
    if (!me.payinfo) todo.push(['Add your M-Pesa number so you can be paid.', () => go('me')]);
    if (!me.skills) todo.push(['Select your skills to get matched to jobs.', () => go('me')]);
  }
  const week = Array.from({ length: 7 }, (_, i) => { const x = new Date(d.today + 'T12:00'); x.setDate(x.getDate() + i); const k = x.toLocaleDateString('en-CA'); return [x.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric' }), d.jobs.filter((j: any) => j.uid && j.due === k && !FINISHED.includes(j.status)).length] as [string, number]; });
  const hour = new Date().getHours();
  return <>
    <Head title={`Good ${hour < 12 ? 'morning' : hour < 17 ? 'afternoon' : 'evening'}, ${me.name.split(' ')[0]}`} sub={new Date(d.today + 'T12:00').toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })} />
    <div className="stats">{admin ? <>
      <Stat icon={<Users size={18} />} label="Workers" value={d.users.filter((u: any) => u.role === 'worker').length} onClick={() => go('people')} />
      <Stat icon={<Briefcase size={18} />} label="Active jobs" value={d.jobs.filter((j: any) => j.uid && !FINISHED.includes(j.status)).length} onClick={() => go('jobs')} />
      <Stat icon={<ClipboardCheck size={18} />} label="To review" value={review.length} tone={review.length ? 'warn' : ''} onClick={() => go('jobs')} />
      <Stat icon={<AlertTriangle size={18} />} label="Overdue" value={late.length} tone={late.length ? 'bad' : ''} onClick={() => go('jobs')} />
      <Stat icon={<Wallet size={18} />} label="Owed" value={money(d.users.reduce((n: number, u: any) => n + (u.owed || 0), 0))} onClick={() => go('payouts')} />
      <Stat icon={<FileUser size={18} />} label="Applications" value={d.applications.length} onClick={() => go('people', 'applications')} />
      <Stat icon={<InboxIcon size={18} />} label="New enquiries" value={d.enquiries.filter((e: any) => !e.done).length} onClick={() => go('clients', 'enquiries')} />
      <Stat icon={<Star size={18} />} label="Feedback to approve" value={d.reviews.filter((r: any) => !r.approved).length} onClick={() => go('clients', 'feedback')} />
    </> : <>
      <Stat icon={<Briefcase size={18} />} label="My active jobs" value={mine.filter((j: any) => !FINISHED.includes(j.status)).length} onClick={() => go('jobs')} />
      <Stat icon={<Star size={18} />} label="Rating" value={me.rating ?? 'New'} />
      <Stat icon={<Wallet size={18} />} label="Wallet balance" value={money(me.owed)} onClick={() => go('me')} />
      <Stat icon={<Wallet size={18} />} label="Paid to date" value={money(me.paid)} />
      {!!me.lead && <Stat icon={<Crown size={18} />} label="Waiting for your review" value={review.length} tone={review.length ? 'warn' : ''} onClick={() => go('departments')} />}
    </>}</div>
    {todo.length > 0 && <div className="card"><h3><Bell size={16} /> Needs attention</h3>{todo.map(([t, f]) => <button type="button" className="line" key={t} onClick={f}><span>{t}</span><span aria-hidden="true">→</span></button>)}</div>}
    <div className="cards wide">
      <div className="card"><h3><ClipboardCheck size={16} /> {admin || me.lead ? 'Waiting for review' : 'Due next'}</h3>
        {(admin || me.lead ? review : mine.filter((j: any) => !FINISHED.includes(j.status))).slice(0, 4).map((j: any) => <JobCard key={j.id} j={j} />)}
        {!(admin || me.lead ? review : mine.filter((j: any) => !FINISHED.includes(j.status))).length && <p className="muted">All clear.</p>}</div>
      <div className="card"><h3><CalendarDays size={16} /> Coming up</h3>{soon.map((e: any) => <button type="button" className="line" key={e.id} onClick={() => go('schedule', e.start.slice(0, 10))}><span><b>{e.title}</b><br /><small className="muted">{time(e.start)}</small></span><Badge text={e.kind} tone="blue" /></button>)}{!soon.length && <p className="muted">No meetings or shifts planned.</p>}
        <h3>Job deadlines this week</h3><Bars data={week} /></div>
      {!admin && d.open.length > 0 && <div className="card"><h3>Open jobs for you</h3>{d.open.slice(0, 3).map((j: any) => <JobCard key={j.id} j={j} />)}</div>}
      <div className="card"><h3>Projects in progress</h3>{d.projects.filter((p: any) => (admin || p.mine) && ['active', 'planning'].includes(p.status)).slice(0, 5).map((p: any) => <button type="button" className="line block" key={p.id} onClick={() => go('projects', p.id)}><span><b>{p.name}</b>{p.due && <small className="muted"> · due {day(p.due)}</small>}</span><Meter value={p.done} max={p.total} /></button>)}
        {!d.projects.some((p: any) => (admin || p.mine) && ['active', 'planning'].includes(p.status)) && <p className="muted">No projects in progress.</p>}</div>
    </div>
  </>;
}

export function Me() {
  const { d, me, run, go } = usePortal();
  const [tab, setTab] = useState('profile');
  const earnings = Object.entries(d.jobs.filter((j: any) => j.uid === me.id && ['approved', 'paying', 'paid'].includes(j.status)).reduce((m: any, j: any) => { const k = (j.submitted || j.due).slice(0, 7); m[k] = (m[k] || 0) + j.pay; return m; }, {})).sort() as [string, number][];
  const projects = d.projects.filter((p: any) => p.people.includes(me.id));
  return <>
    <Head title="My profile"><button className="ghost" onClick={() => go('settings')}>Password and preferences</button></Head>
    <div className="card row wrap">
      <label className="photo-pick"><Avatar u={me} size={84} /><small>Change photo</small><input type="file" accept="image/png,image/jpeg,image/webp" onChange={e => { const f = e.target.files?.[0]; if (f) run(async () => { await uploadImage(f, '/api/me/photo'); }, 'Photo saved'); }} /></label>
      <div><h2>{me.name}</h2><p>{me.title || 'No designation yet (your admin sets it)'}</p>
        <div className="row wrap">{me.lead ? <Badge text={`Team lead · ${me.dept || 'team'}`} tone="amber" /> : <Badge text={me.dept ? `Member · ${me.dept}` : 'Not in a department'} />}{me.rank && <Badge text={me.rank} tone="blue" />}{me.worktype && <Badge text={me.worktype} tone="green" />}{!!me.hr && <Badge text="HR" tone="purple" />}</div></div>
    </div>
    <div className="tabs">{[['profile', 'Details'], ['card', 'Staff card'], ['work', 'Work and earnings'], ...(me.lead && me.dept ? [['team', 'My team']] : [])].map(([k, l]) => <button type="button" key={k} aria-selected={tab === k} onClick={() => setTab(k)}>{l}</button>)}</div>
    {tab === 'profile' && <div className="cards wide">
      <ActionForm key={me.skills + me.address + me.public} reset={false} done="Profile saved" className="card" onSubmit={(_, fd) => call('/api/me/profile', { address: fd.get('address'), skills: fd.getAll('skills'), public: fd.has('public') })}>
        <label>Location and address<input name="address" defaultValue={me.address} /></label>
        <Pick name="skills" label="Your skills" options={SKILLS} value={String(me.skills).split(', ').filter(Boolean)} />
        {me.lead ? <p className="muted">As a team lead you are shown on the public Team page, unless the admin turns that off.</p> : <label className="inline-label"><input type="checkbox" name="public" defaultChecked={!!me.public} />Show my name and photo on the public website</label>}
        <button>Save profile</button></ActionForm>
      <ActionForm className="card" done="Number saved" onSubmit={v => call('/api/me', v)}><h3>Payment number</h3><p>M-Pesa: <b>{me.payinfo || 'not set'}</b></p><label>New number<input name="phone" type="tel" required placeholder="07XXXXXXXX" /></label><button>Save number</button></ActionForm>
    </div>}
    {tab === 'card' && <div><Card u={me} /><div className="actions noprint"><button onClick={() => window.print()}>Print card</button></div></div>}
    {tab === 'work' && <div className="cards wide"><div className="card"><h3>Earnings by month (KES)</h3><Bars data={earnings} /></div>
      <div className="card"><h3>My projects</h3>{projects.map((p: any) => <button type="button" className="line" key={p.id} onClick={() => go('projects', p.id)}><span><b>{p.name}</b><br /><small className="muted">{p.members.filter((m: any) => m.uid === me.id).map((m: any) => m.role).filter(Boolean).join(', ')}</small></span><Badge text={p.status} /></button>)}{!projects.length && <p className="muted">No projects yet.</p>}</div></div>}
    {tab === 'team' && <DepartmentView name={me.dept} />}
  </>;
}
