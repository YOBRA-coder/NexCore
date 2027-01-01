import { useState } from 'react';
import { Download, RefreshCw, Trash2, Send, CheckCheck, Briefcase, Clock, Timer, TrendingUp } from 'lucide-react';
import { call, csv } from './api';
import { usePortal, Head, Empty, Badge, Tabs, Stat, Bars, FileChip, ActionForm, ask, time } from './ui';
import { overdue, FINISHED } from './Jobs';

const ACTIONS: Record<string, string> = { login: 'signed in', jobs: 'posted a job', 'job/update': 'edited a job', 'job/delete': 'deleted a job', step: 'moved a job', claim: 'claimed a job', post: 'sent a message or file', invite: 'sent an invite', 'person/save': 'edited a person', 'person/delete': 'deleted a person', deactivate: 'deactivated', 'project/save': 'saved a project', 'project/delete': 'deleted a project', 'project/note': 'posted a project update', events: 'added to the schedule', 'events/delete': 'removed from the schedule', 'events/update': 'edited the schedule', content: 'edited website content', 'content/delete': 'deleted website content', pay: 'made a payment', price: 'set a price', 'reset-link': 'sent a password reset', password: 'changed password', agree: 'signed the agreement', agreement: 'published the agreement', 'review/approve': 'approved or hid feedback', 'lead/job': 'assigned a team job', 'lead/approve': 'approved as lead', 'test/assign': 'gave an entry test', test: 'marked a test' };
const what = (a: string) => ACTIONS[a.slice(1)] || a.slice(1).replace(/[/-]/g, ' ');

export function Reports() {
  const { d, me, admin, run, load, who, go } = usePortal();
  const [tab, setTab] = useState(admin ? 'overview' : 'reports');
  const [kind, setKind] = useState('');
  const [person, setPerson] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [find, setFind] = useState('');
  const [loading, setLoading] = useState(false);
  const inRange = (at: string) => (!from || at.slice(0, 10) >= from) && (!to || at.slice(0, 10) <= to);
  const reports = d.posts.filter((p: any) => !p.job && (!kind || p.kind === kind) && (!person || String(p.uid) === person) && inRange(p.at));
  const jobs = d.jobs.filter((j: any) => !j.test && (!person || String(j.uid) === person) && (!from && !to || inRange(j.due)));
  const done = jobs.filter((j: any) => ['approved', 'paying', 'paid'].includes(j.status));
  const onTime = done.filter((j: any) => j.submitted && j.submitted <= j.due).length;
  const count = (list: any[], f: (x: any) => string) => Object.entries(list.reduce((m: any, x: any) => { const k = f(x); m[k] = (m[k] || 0) + 1; return m; }, {})).sort((a: any, b: any) => b[1] - a[1]) as [string, number][];
  const deptOf = (uid: number) => d.team.find((u: any) => u.id === uid)?.dept || 'No department';
  const audit = d.audit.filter((x: any) => inRange(x.at) && `${x.name} ${what(x.action)} ${x.target}`.toLowerCase().includes(find.toLowerCase()));
  const reload = async () => { setLoading(true); await load(); setLoading(false); };
  const exportIt = () => tab === 'audit' ? csv([['Time (UTC)', 'Who', 'Action', 'On'], ...audit.map((x: any) => [x.at, x.name, what(x.action), x.target])], 'yobby-audit.csv')
    : tab === 'reports' ? csv([['Date', 'Who', 'Type', 'Status', 'Message'], ...reports.map((p: any) => [p.at, who(p.uid), p.kind, p.status, p.body])], 'yobby-reports.csv')
      : csv([['Job', 'Project', 'Person', 'Status', 'Due', 'Submitted', 'Score', 'Pay'], ...jobs.map((j: any) => [j.title, j.project, who(j.uid), j.status, j.due, j.submitted, j.score, j.pay])], 'yobby-jobs.csv');
  return <>
    <Head title="Reports" sub={admin ? 'Performance, team reports and the system audit log.' : 'Send a report and see your own.'}>
      <button className="ghost" onClick={reload} disabled={loading}><RefreshCw size={15} className={loading ? 'spin' : ''} />{loading ? 'Loading…' : 'Reload'}</button>
      <button className="ghost" onClick={exportIt}><Download size={15} />Export CSV</button></Head>
    {admin && <Tabs value={tab} onChange={setTab} items={[['overview', 'Performance'], ['reports', 'Team reports', d.posts.filter((p: any) => !p.job && p.status !== 'reviewed' && p.uid !== me.id).length], ['audit', 'Audit log']]} />}
    <div className="filters">
      {admin && tab !== 'audit' && <select aria-label="Person" value={person} onChange={e => setPerson(e.target.value)}><option value="">Everyone</option>{d.users.filter((u: any) => u.role === 'worker').map((u: any) => <option key={u.id} value={u.id}>{u.name}</option>)}</select>}
      {tab === 'reports' && <select aria-label="Type" value={kind} onChange={e => setKind(e.target.value)}><option value="">All types</option>{['report', 'incident', 'idea', 'change'].map(k => <option key={k}>{k}</option>)}</select>}
      {tab === 'audit' && <input placeholder="Search who, action or record" aria-label="Search audit log" value={find} onChange={e => setFind(e.target.value)} />}
      <label className="inline-label">From<input type="date" value={from} onChange={e => setFrom(e.target.value)} /></label><label className="inline-label">To<input type="date" value={to} onChange={e => setTo(e.target.value)} /></label>
    </div>
    {tab === 'overview' && admin && <>
      <div className="stats"><Stat icon={<Briefcase size={18} />} label="Jobs" value={jobs.length} /><Stat icon={<TrendingUp size={18} />} label="Completed" value={jobs.length ? Math.round(done.length / jobs.length * 100) + '%' : '—'} />
        <Stat icon={<Timer size={18} />} label="Submitted on time" value={done.length ? Math.round(onTime / done.length * 100) + '%' : '—'} /><Stat icon={<Clock size={18} />} label="Overdue now" value={jobs.filter((j: any) => j.uid && overdue(j, d.today)).length} /></div>
      <div className="cards wide">
        <div className="card"><h3>Jobs by status</h3><Bars data={count(jobs, j => j.uid ? j.status : 'open')} /></div>
        <div className="card"><h3>Finished jobs per person</h3><Bars data={count(done, j => who(j.uid) || 'Unknown').slice(0, 10)} /></div>
        <div className="card"><h3>Open work by department</h3><Bars data={count(jobs.filter((j: any) => j.uid && !FINISHED.includes(j.status)), j => deptOf(j.uid))} /></div>
        <div className="card"><h3>Jobs by type</h3><Bars data={count(jobs, j => j.type || 'Not set')} /></div>
      </div>
      <div className="card table"><h3>Scorecard</h3><table><thead><tr><th>Person</th><th>Rating</th><th>Jobs done</th><th>Overdue</th><th>Change requests</th></tr></thead><tbody>
        {d.users.filter((u: any) => u.role === 'worker' && (!person || String(u.id) === person)).map((u: any) => { const t = jobs.filter((j: any) => j.uid === u.id); return <tr key={u.id} onClick={() => go('people', u.id)}><td>{u.name}</td><td>{u.rating ?? 'new'}</td><td>{t.filter((j: any) => ['approved', 'paying', 'paid'].includes(j.status)).length} / {t.length}</td><td>{t.filter((j: any) => overdue(j, d.today)).length}</td><td>{t.reduce((n: number, j: any) => n + (j.revisions || 0), 0)}</td></tr>; })}
      </tbody></table></div>
    </>}
    {tab === 'reports' && <>
      {!admin && <ActionForm className="card" done="Report sent" onSubmit={async (v, fd) => { const f = fd.get('file') as File; await call('/api/post?' + new URLSearchParams({ kind: v.kind, body: v.body, ...(f?.size ? { name: f.name } : {}) }), f?.size ? undefined : {}, f?.size ? f : undefined); }}>
        <label>Type<select name="kind"><option value="report">Daily report</option><option value="incident">Incident</option><option value="idea">Idea</option><option value="change">Change request / unavailable</option></select></label>
        <label>Message<textarea name="body" rows={3} required /></label><label>Attachment (optional)<input type="file" name="file" /></label><button><Send size={14} />Send</button></ActionForm>}
      {reports.length ? reports.slice(0, 200).map((p: any) => <div className="card" key={p.id}><div className="row between wrap"><span className="row wrap"><b>{who(p.uid) || 'Admin'}</b><Badge text={p.kind} tone={p.kind === 'incident' ? 'red' : p.kind === 'idea' ? 'purple' : 'blue'} /><small className="muted">{time(p.at)}</small></span><Badge text={p.status === 'reviewed' ? 'reviewed' : 'new'} tone={p.status === 'reviewed' ? 'green' : 'amber'} /></div>
        <p className="pre">{p.body}</p>{p.file && <FileChip path={`/api/file/${p.id}`} name={p.file} />}
        {admin && <div className="actions"><button className="ghost" onClick={() => run(() => call('/api/report/status', { id: p.id, status: p.status === 'reviewed' ? 'new' : 'reviewed' }))}><CheckCheck size={14} />{p.status === 'reviewed' ? 'Mark new' : 'Mark reviewed'}</button><button className="icon" aria-label="Delete" onClick={async () => { if (await ask('Delete this report?', p.body, 'Delete', true)) run(() => call('/api/post/delete', { id: p.id })); }}><Trash2 size={14} /></button></div>}</div>) : <Empty text="No reports match." />}
    </>}
    {tab === 'audit' && admin && <div className="card table"><table><thead><tr><th>When</th><th>Who</th><th>Did</th><th>On</th></tr></thead><tbody>
      {audit.slice(0, 500).map((x: any) => <tr key={x.id}><td>{time(x.at)}</td><td>{x.name || 'Deleted user'}</td><td>{what(x.action)}</td><td>{x.target}</td></tr>)}</tbody></table>
      <small className="muted">{audit.length} entries (the latest 1,000 are loaded).</small></div>}
  </>;
}
