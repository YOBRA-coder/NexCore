import { useEffect, useState } from 'react';
import './portal.css';
import { Applications } from './Applications';
import { Card } from './Card';
import { PersonEditor } from './People';
import { PROJECTS } from '../utils/data';
import { SKILLS } from '../utils/data';
import { ClientHome, ClientsAdmin } from './Clients';
import { Department } from './Department';
import { ContentManager } from './ContentManager';
import { Team } from './TeamBoard';
import { startAuthentication, startRegistration } from '@simplewebauthn/browser';
const API = import.meta.env.VITE_API_URL || 'http://localhost:4000';
const DEPTS = ['Software', 'IT and networking', 'Telecoms', 'Robotics and IoT', 'Design', 'Marketing', 'Testing', 'Management'];
const TEMPLATES: Record<string, [string, string]> = {
  Other: ['', ''],
  Programming: ['Build a feature', '1. Read the brief.\n2. Build and test it.\n3. Upload the code or a link, with notes on how to run it.'],
  Testing: ['Test an app', '1. Create an account and sign in.\n2. Try each main screen on phone and desktop.\n3. Upload a report: steps, what happened, screenshots.'],
  Marketing: ['Campaign plan', '1. Name the audience and goal.\n2. Draft five posts with images.\n3. Upload the plan and posting dates.'],
  Design: ['Design task', '1. Review the brand.\n2. Share two directions.\n3. Upload source and exported files.'],
  Research: ['Research note', '1. State the question.\n2. Compare the options with sources.\n3. Upload a short recommendation.'],
  Documentation: ['Write documentation', '1. List who will read it.\n2. Write setup and usage steps.\n3. Upload the document.'],
};
const stages = ['assigned', 'received', 'started', 'submitted', 'approved', 'paid'];
const field = { display: 'block', width: '100%', padding: 10, margin: '6px 0' };
const next: Record<string, string> = { assigned: 'received', received: 'started', started: 'submitted' };

export function Portal() {
  const [token, setToken] = useState(sessionStorage.getItem('yt') || '');
  const [d, setD] = useState<any>(null);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(0);
  const [light, setLight] = useState(() => localStorage.getItem('yp-light') === '1');
  const [kindFilter, setKind] = useState('');
  const [tab, setTab] = useState(() => sessionStorage.getItem('yp-tab') || 'Jobs');
  useEffect(() => { sessionStorage.setItem('yp-tab', tab); }, [tab]);
  const [terms, setTerms] = useState<any>({});
  useEffect(() => { navigator.serviceWorker?.register('/sw.js'); }, []);
  useEffect(() => { fetch(API + '/api/agreement').then(r => r.json()).then(setTerms).catch(() => {}); }, []);
  const invite = location.hash.split('invite=')[1];
  const forClient = location.hash.startsWith('#client-invite=');

  async function call(url: string, body?: any, file?: File) {
    if (body || file) setBusy(n => n + 1);
    const r = await fetch(API + url, {
      method: body || file ? 'POST' : 'GET',
      headers: { Authorization: 'Bearer ' + (sessionStorage.getItem('yt') || ''), ...(file ? { 'Content-Type': 'application/octet-stream' } : body ? { 'Content-Type': 'application/json' } : {}) },
      body: file || (body && JSON.stringify(body)),
    }).finally(() => { if (body || file) setBusy(n => n - 1); });
    const j = await r.json();
    if (!r.ok) { setMsg(j.error); throw new Error(j.error); }
    return j;
  }
  const load = () => call('/api/data').then(x => { sessionStorage.setItem('yrole', x.client ? 'client' : x.me.role); setD(x); }).catch(() => {});
  useEffect(() => { if (!token) return; load(); const t = setInterval(load, 30000); return () => clearInterval(t); }, [token]);

  const submit = (fn: (v: any) => Promise<any>) => async (e: any) => {
    e.preventDefault(); const f = e.currentTarget; const fd = new FormData(f);
    try { setMsg(''); await fn({ ...Object.fromEntries(fd), ...(fd.has('skills') ? { skills: fd.getAll('skills').join(', ') } : {}) }); f.reset(); await load(); } catch (x: any) { setMsg(x.message); }
  };
  const input = (name: string, label: string, type = 'text', req = true) => <label>{label}<input style={field} name={name} type={type} required={req} /></label>;

  const passkeyLogin = async () => {
    try {
      const r = await call('/api/passkey/login', await startAuthentication({ optionsJSON: await call('/api/passkey/login-options', {}) }));
      sessionStorage.setItem('yt', r.token); setMsg(''); setToken(r.token);
    } catch (x: any) { setMsg(x.message); }
  };
  const passkeyAdd = async () => {
    try {
      await call('/api/passkey/register', await startRegistration({ optionsJSON: await call('/api/passkey/register-options', {}) }));
      setMsg('Passkey saved. You can use it next time you sign in.');
    } catch (x: any) { setMsg(x.message); }
  };
  const picker = (chosen = '') => <fieldset style={{ border: 0, padding: 0 }}><legend>Skills</legend>{SKILLS.map(x => <label key={x} style={{ display: 'inline-block', marginRight: 12 }}><input type="checkbox" name="skills" value={x} defaultChecked={chosen.split(', ').includes(x)} /> {x}</label>)}</fieldset>;
  if (!token) return (
    <main className={light ? "yp light" : "yp"} style={{ paddingInline: 'max(16px, calc(50% - 174px))' }}>
      <h1>Yobby Portal</h1><p role="alert">{msg}</p>
      <form onSubmit={submit(async v => { const r = await call(invite ? '/api/accept' : '/api/login', { ...v, invite, version: terms.id, ...(forClient ? { agree: true } : {}) }); sessionStorage.setItem('yt', r.token); history.replaceState(null, '', location.pathname); setToken(r.token); })}>
        {!invite && input('email', 'Email', 'email')}
        {input('password', invite ? 'Create a password (8+ characters)' : 'Password', 'password')}
        {invite && !forClient && terms.body && <p style={{ whiteSpace: 'pre-wrap', maxHeight: 240, overflow: 'auto' }}>{terms.body}</p>}
        {invite && !forClient && <label><input type="checkbox" name="agree" required /> I accept the Yobby Technologies work and confidentiality agreement</label>}
        <button style={field}>{invite ? 'Join' : 'Sign in'}</button>
      </form>
      {!invite && <button onClick={passkeyLogin}>Sign in with fingerprint or face</button>}
    </main>
  );
  if (!d) return <main className={light ? "yp light" : "yp"}>{msg || 'Loading…'}</main>;
  const open = async (p: any, type = 'file') => {
    const r = await fetch(`${API}/api/${type}/${p.id}`, { headers: { Authorization: 'Bearer ' + token } });
    const a = document.createElement('a'); a.href = URL.createObjectURL(await r.blob()); a.download = p.file; a.click();
  };
  if (d.client) return (
    <main className={light ? "yp light" : "yp"}>{busy > 0 && <div className="busy" role="progressbar" aria-label="Working" />}
      <header><h1>Hi, {d.me.name}</h1><button onClick={() => { sessionStorage.clear(); setToken(''); setD(null); }}>Sign out</button></header>
      <p role="alert">{msg}</p><ClientHome d={d} call={call} load={load} open={open} /></main>
  );
  if (d.me.role === 'worker' && terms.body && d.me.agreed !== terms.id) return (
    <main className={light ? 'yp light' : 'yp'}><h1>Work agreement</h1><p role="alert">{msg}</p>
      <div className="box" style={{ whiteSpace: 'pre-wrap' }}>{terms.body}</div>
      <form onSubmit={async e => { e.preventDefault(); try { await call('/api/agree', { version: terms.id }); await load(); } catch { /* shown above */ } }}>
        <label><input type="checkbox" required /> I have read and accept this agreement</label><br /><button>Accept and continue</button></form>
      <button onClick={() => { sessionStorage.clear(); setToken(''); setD(null); }}>Sign out</button></main>
  );
  const admin = d.me.role === 'admin';
  const today = new Date().toLocaleDateString('en-CA');
  const who = (id: number) => d.users.find((u: any) => u.id === id)?.name;
  const step = (id: number, to: string) => call('/api/step', { id, to }).then(load);
  const attach = async (job: number, kind: string, body: string, files: File[]) => {
    const list = files.filter(x => x.size);
    for (const file of list.length ? list : kind === 'submission' ? [undefined] : [])
      await call('/api/post?' + new URLSearchParams({ kind, body: file ? `${body}: ${file.name}` : body, job: String(job), ...(file ? { name: file.name } : {}) }), file ? undefined : {}, file);
  };
  const send = (job?: number) => submit(async v => {
    if (job) return attach(job, 'submission', v.body, [...document.querySelectorAll<HTMLInputElement>(`#sub${job} input[type=file]`)].flatMap(i => [...i.files!]));
    const file = undefined as File | undefined;
    const p = new URLSearchParams({ kind: job ? 'submission' : v.kind, body: v.body, ...(job ? { job: String(job) } : {}), ...(file ? { name: file.name } : {}) });
    await call('/api/post?' + p, file ? undefined : {}, file);
  });
  const ics = (e: any) => {
    const utc = (t: string) => new Date(t + '+03:00').toISOString().replace(/[-:]|\.\d{3}/g, '');
    const text = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Yobby//Portal//EN', 'BEGIN:VEVENT', `UID:event-${e.id}@yobbytech.com`, `DTSTAMP:${utc(e.start)}`, `DTSTART:${utc(e.start)}`, `DTEND:${utc(e.end)}`, `SUMMARY:${e.title.replace(/[\\;,]/g, ' ')}`,
      'BEGIN:VALARM', 'TRIGGER:-PT30M', 'ACTION:DISPLAY', 'DESCRIPTION:Reminder', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'text/calendar' })); a.download = 'yobby-event.ics'; a.click();
  };
  const notify = async () => {
    try {
      const { key } = await call('/api/push/key');
      if (!key) return setMsg('Push is not set up on the server yet.');
      if (await Notification.requestPermission() !== 'granted') return setMsg('Notifications are blocked in this browser.');
      const reg = await navigator.serviceWorker.ready;
      await call('/api/push', await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key }));
      setMsg('Notifications are on for this device.');
    } catch (x: any) { setMsg(x.message); }
  };
  const groups: [string, (j: any) => boolean][] = [
    ['Overdue', j => j.due < today && !['submitted', 'approved', 'paying', 'paid', 'failed'].includes(j.status)],
    ['Today', j => j.start <= today && j.due >= today],
    ['Upcoming', j => j.start > today],
    ['Earlier', j => j.due < today && ['submitted', 'approved', 'paying', 'paid', 'failed'].includes(j.status)],
  ];
  return (
    <main className={light ? "yp light" : "yp"}>
      <header>
      <h1>{admin ? 'Yobby Admin' : `Hi, ${d.me.name}`}</h1>
      <button onClick={() => { navigator.serviceWorker?.ready.then(r => r.pushManager.getSubscription()).then(x => x?.unsubscribe()); sessionStorage.clear(); setToken(''); setD(null); }}>Sign out</button></header>
      <button onClick={() => { localStorage.setItem('yp-light', light ? '0' : '1'); setLight(!light); }}>{light ? 'Dark mode' : 'Light mode'}</button> <button onClick={notify}>Turn on notifications</button> <button onClick={passkeyAdd}>Add a passkey on this device</button> <button onClick={() => confirm('Remove all your passkeys?') && call('/api/passkey/remove', {}).then(() => setMsg('Passkeys removed.'))}>Remove my passkeys</button>
      <nav className="tabs">{['Jobs', ...(admin ? ['People', 'Clients', 'Payouts', 'Cards', 'Website', 'Settings'] : ['Me']), ...(d.team ? ['Department'] : []), ...(d.applications ? ['Applications'] : []), 'Projects', 'Schedule', 'Team', 'Reports'].map(t => <button key={t} aria-current={tab === t ? 'page' : undefined} onClick={() => setTab(t)}>{t}</button>)}</nav>
      <p role="alert">{msg}</p>
      <div className="stats">{(admin ? [['Workers', d.users.filter((u: any) => u.role === 'worker').length], ['Active jobs', d.jobs.filter((j: any) => !['approved', 'paid', 'failed'].includes(j.status)).length], ['To review', d.jobs.filter((j: any) => j.status === 'submitted').length], ['Owed (KES)', d.users.reduce((n: number, u: any) => n + (u.owed || 0), 0)]]
        : [['Rating', d.me.rating ?? 'New'], ['Wallet balance (KES)', d.me.owed || 0], ['Paid to date (KES)', d.me.paid || 0]]).map(([k, v]) => <div key={k}>{k}<b>{v}</b></div>)}</div>
      <div hidden={tab !== 'Jobs'}>
      {!d.jobs.length && <p>{admin ? 'No jobs yet. Invite someone under People, then assign one here.' : 'No jobs assigned yet.'}</p>}
      {!admin && d.me.testing === 1 && <div className="box"><b>You are on your entry test.</b><p>Complete the test job by its deadline. Other jobs open once you pass.</p>
        {d.me.fails === 1 && (d.me.retry ? <p>Second attempt requested.</p> : <button onClick={() => call('/api/retry', {}).then(load)}>Request second and final attempt</button>)}</div>}
      {d.open.map((j: any) => <div key={j.id} className="box"><b>Recommended: {j.title}</b> · {j.project} · due {j.due} · KES {j.pay}<p>{j.details}</p><button onClick={() => call('/api/claim', { id: j.id }).then(load).catch(load)}>Claim job</button></div>)}
      {groups.map(([name, match]) => { const list = d.jobs.filter(match); return list.length > 0 && <section key={name}><h2>{name}</h2>
        {list.map((j: any) => <div key={j.id} className="box">
          <details><summary><b>{j.title}</b> · {j.project} · {j.status}{j.due < today && !['approved', 'paid', 'failed'].includes(j.status) ? ' · overdue' : ''}</summary>{j.start} to {j.due} · KES {j.pay}{admin && ` · ${who(j.uid) || 'open, unclaimed'}`}<ol className="flow" aria-label={`Status: ${j.status}`}>{stages.map((x, i) => <li key={x} className={i <= stages.indexOf(j.status === 'paying' ? 'approved' : j.status) ? 'on' : ''}>{x}</li>)}</ol><p>{j.details}</p>
          {!admin && next[j.status] && <button onClick={() => step(j.id, next[j.status])}>{{ assigned: 'Confirm received', received: 'Start work', started: 'Submit for review' }[j.status as 'assigned']}</button>}
          {j.test === 1 && <p><b>Entry test</b>{j.status === 'failed' ? ': not passed' : j.status === 'paid' ? ': passed' : ''}</p>}
          {admin && j.test === 1 && !['paid', 'failed'].includes(j.status) && <>{j.status === 'submitted' && <button onClick={() => call('/api/test', { id: j.id, pass: true }).then(load).catch(() => {})}>Pass</button>}<button onClick={() => confirm('Fail this test? A second fail suspends the account.') && call('/api/test', { id: j.id, pass: false }).then(load).catch(() => {})}>Fail</button></>}
          {admin && j.status === 'submitted' && j.lead_ok === 1 && <p><b>Team lead approved. Your final approval is needed.</b></p>}
          {admin && !j.test && j.status === 'submitted' && <><button onClick={() => step(j.id, 'approved')}>Approve</button> <button onClick={() => step(j.id, 'changes')}>Ask for changes</button></>}
          {admin && j.status === 'approved' && <><button onClick={() => confirm(`Send KES ${j.pay} to ${who(j.uid)} on ${d.users.find((u: any) => u.id === j.uid)?.payinfo || 'no number'}?`) && call('/api/pay', { id: j.id }).finally(load).catch(() => {})}>Pay with M-Pesa</button> <button onClick={() => confirm('Record as paid outside this system?') && step(j.id, 'paid')}>Mark paid</button></>}
          {admin && j.status === 'paying' && <><button onClick={() => confirm('Does the M-Pesa statement show this payment?') && step(j.id, 'paid')}>Confirm paid</button> <button onClick={() => confirm('Only if the statement shows NO payment. Reset?') && step(j.id, 'reset')}>Reset</button></>}
          {j.payment && <p>{j.payment}</p>}
          {j.needs_price === 1 && <p><b>Waiting for a price.</b> {admin && <button onClick={() => { const pay = prompt('Pay (KES)'); if (pay) call('/api/price', { id: j.id, pay }).then(load).catch(() => {}); }}>Set price</button>}</p>}
          {d.posts.filter((p: any) => p.job === j.id).slice().reverse().map((p: any) => <p key={p.id}>{who(p.uid) || 'Admin'}: {p.body.startsWith('My location: https://maps.google.com/?q=') ? <a href={p.body.slice(13)} target="_blank" rel="noreferrer">Location check-in</a> : p.body} {p.file && <button onClick={() => open(p)}>Download</button>}</p>)}
          <form onSubmit={submit(v => call('/api/post?' + new URLSearchParams({ kind: 'comment', body: v.body, job: String(j.id) }), {}))}>{input('body', 'Ask or reply')}<button>Send message</button></form>
          {j.link && <p><a href={j.link} target="_blank" rel="noreferrer">Open job link</a></p>}{j.posted && <p>Posted {j.posted}{j.type && ` · ${j.type}`}</p>}
          {admin && <details><summary>Edit or delete job</summary><form key={j.title + j.due} onSubmit={async (e: any) => { e.preventDefault(); try { await call('/api/job/update', { id: j.id, ...Object.fromEntries(new FormData(e.currentTarget)) }); await load(); setMsg('Job updated.'); } catch { /* shown above */ } }}>
            {[['title', 'Title', j.title], ['details', 'Details', j.details], ['link', 'Link', j.link], ['due', 'Due', j.due]].map(([n, l, v]) => <label key={n}>{l}<input style={field} name={n} type={n === 'due' ? 'date' : 'text'} defaultValue={v} /></label>)}<button>Save changes</button></form>
            <button onClick={() => confirm('Delete this job and its messages?') && call('/api/job/delete', { id: j.id }).then(load).catch(() => {})}>Delete job</button></details>}
          {admin && ['assigned', 'received', 'started'].includes(j.status) && <label>Move to <select value="" onChange={e => call('/api/reassign', { id: j.id, uid: e.target.value }).then(load).catch(() => {})}><option value="">choose worker</option>{d.users.filter((u: any) => u.role === 'worker' && u.id !== j.uid).map((u: any) => <option key={u.id} value={u.id}>{u.name}</option>)}</select></label>}
          {!admin && j.status === 'started' && <button onClick={() => navigator.geolocation.getCurrentPosition(
            p => call('/api/post?' + new URLSearchParams({ kind: 'comment', job: String(j.id), body: `My location: https://maps.google.com/?q=${p.coords.latitude},${p.coords.longitude}` }), {}).then(load),
            () => setMsg('Location was not shared.'))}>Share my location once</button>}
          {!admin && j.status === 'started' && <form id={`sub${j.id}`} onSubmit={send(j.id)}>{input('body', 'Notes')}<input name="file" type="file" multiple /> <button>Upload</button></form>}
        </details>
        </div>)}</section>; })}
      </div>
      {admin ? <>
        <div hidden={tab !== 'Jobs'}><h2>New job</h2>
        <form onSubmit={async (e: any) => { e.preventDefault(); const f = e.currentTarget; const data = new FormData(f); const files = data.getAll('files') as File[]; data.delete('files');
          try { setMsg('Saving…'); const { id } = await call('/api/jobs', Object.fromEntries(data)); await attach(id, 'brief', 'Attachment', files); f.reset(); await load(); setMsg('Job saved.'); } catch (x: any) { setMsg(x.message); } }}>
          <label>Kind of work<select style={field} name="type" onChange={e => { const f = e.target.form!, t = TEMPLATES[e.target.value]; if (t) { const set = (n: string, v: string) => { const el = f.elements.namedItem(n) as HTMLInputElement; if (!el.value) el.value = v; }; set('title', t[0]); set('details', t[1]); } }}>{Object.keys(TEMPLATES).map(k => <option key={k}>{k}</option>)}</select></label>
          <label>Worker<select style={field} name="uid"><option value="">Open: recommend by skill</option>{d.users.filter((u: any) => u.role === 'worker').map((u: any) => <option key={u.id} value={u.id}>{u.name} ({u.skills})</option>)}</select></label>
          <label>Project (pick one or type a new name)<input style={field} name="project" list="projects" /><datalist id="projects">{[...new Set([...d.projects.map((p: any) => p.name), ...PROJECTS.map(p => p.name)])].map((n: any) => <option key={n} value={n} />)}</datalist></label>{input('title', 'Job title')}<label>Details and steps<textarea style={field} name="details" rows={4} /></label>{input('link', 'Link (app, repository, brief)', 'url', false)}<label><input type="checkbox" name="anyone" /> Open job: anyone may claim it, whatever their skills</label><label>Start<input style={field} name="start" type="date" defaultValue={today} /></label>{input('due', 'Due', 'date')}{input('pay', 'Pay (KES)', 'number')}{input('minRating', 'Minimum rating (open jobs only, 0 to 100)', 'number', false)}
          <label>Attachments (any format)<input style={field} name="files" type="file" multiple /></label>
          <button>Assign job</button>
        </form>
        </div><div hidden={tab !== 'Website'}><h2>Work agreement</h2>
        <form key={terms.id} onSubmit={submit(async v => { await call('/api/agreement', v); setTerms(await call('/api/agreement')); })}>
          <label>Text people accept when they join<textarea style={field} name="body" rows={8} required defaultValue={terms.body} /></label><button>Publish new version</button>
        </form>
        <h2>Social media links</h2>
        <form onSubmit={submit(v => call('/api/social', v))}>
          <label>Platform<select style={field} name="name">{['Facebook', 'X', 'Instagram', 'LinkedIn', 'YouTube', 'TikTok', 'WhatsApp', 'GitHub'].map(n => <option key={n}>{n}</option>)}</select></label>
          {input('url', 'Page address (leave empty to remove)', 'url', false)}<button>Save link</button>
        </form>
        <ContentManager call={call} />
        </div><div hidden={tab !== 'People'}><h2>People</h2>
        <form onSubmit={async (e: any) => { e.preventDefault(); const f = e.currentTarget, fd = new FormData(f), v: any = { ...Object.fromEntries(fd), skills: fd.getAll('skills').join(', ') };
          try { setMsg(''); const { id } = await call('/api/user', v); const r = await call('/api/invite', { ...v, id, test: !!v.test }); f.reset(); await load(); prompt(r.emailed ? 'Invite emailed. Link:' : 'Copy this link to them:', r.link); } catch (x: any) { setMsg(x.message); } }}>
          <b>Add a person (no application needed)</b>{input('name', 'Name')}{input('email', 'Email', 'email')}{input('title', 'Designation')}{picker()}
          <label><input type="checkbox" name="test" /> Must pass an entry test first</label><br /><button>Add and invite</button>
        </form>
        {d.users.filter((u: any) => !['admin', 'applicant', 'rejected'].includes(u.role) && u.title !== 'Client').map((u: any) => <div key={u.id} className="box">
          <b>{u.name}</b> · {u.email} · {u.role} · rating {u.rating ?? 'new'} · {u.points} challenge points · {u.agreed ? `accepted agreement v${u.agreed} on ${u.agreed_at}` : 'no agreement on record'}<p>{u.note.split(/(https?:\/\/\S+)/).map((x: string, i: number) => i % 2 ? <a key={i} href={x} target="_blank" rel="noreferrer">Open application file</a> : x)}</p>{u.role === 'worker' && <p><select aria-label="Department" value={u.dept} onChange={e => call('/api/dept', { id: u.id, dept: e.target.value, lead: u.lead }).then(load)}><option value="">No department</option>{DEPTS.map(x => <option key={x}>{x}</option>)}</select>
            <label> <input type="checkbox" checked={!!u.lead} onChange={e => call('/api/dept', { id: u.id, dept: u.dept, lead: e.target.checked }).then(load)} /> Team lead</label> <label><input type="checkbox" checked={!!u.hr} onChange={e => call('/api/hr/flag', { id: u.id, hr: e.target.checked }).then(load)} /> HR (handles applications)</label></p>}<p>{u.address} {u.payinfo && `· M-Pesa ${u.payinfo}`} {u.testing ? `· on test, ${u.fails} failed${u.retry ? ', asks for a second attempt' : ''}` : ''}</p>
          {u.role === 'worker' ? <PersonEditor u={u} call={call} load={load} picker={picker} /> : <form onSubmit={submit(async v => { const r = await call('/api/invite', { ...v, id: u.id, skills: [v.skills].flat().join(', ') }); prompt(r.emailed ? 'Invite emailed. Link:' : 'Email not sent. Copy this link to them:', r.link); })}>
            {input('title', 'Designation')}{picker()}<label><input type="checkbox" name="test" defaultChecked={u.role === 'applicant'} /> Must pass an entry test first</label><button>{u.role === 'applicant' ? 'Select and invite' : u.role === 'inactive' ? 'Reactivate and invite' : 'Update and re-invite'}</button>
          </form>}
          {u.role === 'worker' && <button onClick={() => confirm(`Deactivate ${u.name}? This blocks their access and removes their upcoming shifts.`) && call('/api/deactivate', { id: u.id }).then(load).catch(() => {})}>Deactivate</button>}
        </div>)}
      </div></> : <div hidden={tab !== 'Me'}><div>{d.me.lead ? <p><b>You lead the {d.me.dept || 'team'} department.</b> Use the Department tab to assign and review work.</p> : null}
        <div className="cards"><Card u={d.me} /></div><button onClick={() => window.print()}>Print card</button></div></div>}
      {!admin && tab === 'Me' && <div className="box"><b>Earnings by month</b>{Object.entries(d.jobs.filter((j: any) => ['approved', 'paying', 'paid'].includes(j.status)).reduce((m: any, j: any) => { const k = (j.submitted || j.due).slice(0, 7); m[k] = (m[k] || 0) + j.pay; return m; }, {})).map(([m, n]) => <p key={m}>{m}: KES {n as number}</p>)}</div>}
      {!admin && tab === 'Me' && <form key={d.me.skills + d.me.address} onSubmit={async (e: any) => { e.preventDefault(); const f = new FormData(e.currentTarget);
        try { await call('/api/profile', { address: f.get('address'), skills: f.getAll('skills') }); await load(); setMsg('Profile saved.'); } catch { /* shown above */ } }}>
        <label>Location and address<input style={field} name="address" defaultValue={d.me.address} /></label>
        <p>Your skills</p>{SKILLS.map(x => <label key={x} style={{ display: 'inline-block', marginRight: 14 }}><input type="checkbox" name="skills" value={x} defaultChecked={d.me.skills.split(', ').includes(x)} /> {x}</label>)}
        <br /><button>Save profile</button>
      </form>}
      {!admin && tab === 'Me' && <form onSubmit={submit(v => call('/api/me', v))}>
        <p>M-Pesa number: {d.me.payinfo || 'not set'}</p>{input('phone', 'New number', 'tel')}<button>Save number</button>
      </form>}
      {admin && tab === 'Payouts' && <div>
        <h2>Monthly payouts</h2>
        {Object.values(d.jobs.filter((j: any) => j.status === 'approved' && j.pay > 0).reduce((m: any, j: any) => { const month = (j.submitted || j.due).slice(0, 7), k = j.uid + month; m[k] ||= { uid: j.uid, month, total: 0, count: 0 }; m[k].total += j.pay; m[k].count++; return m; }, {})).map((p: any) => <div key={p.uid + p.month} className="box">
          <b>{who(p.uid)}</b> · {p.month} · {p.count} jobs · KES {p.total} · {d.users.find((u: any) => u.id === p.uid)?.payinfo || 'no M-Pesa number'}<br />
          {[false, true].map(manual => <button key={String(manual)} onClick={() => confirm(`${manual ? 'Record as paid outside the portal' : 'Send by M-Pesa'}: KES ${p.total} to ${who(p.uid)}?`) && call('/api/pay', { uid: p.uid, month: p.month, manual }).finally(load).catch(() => {})}>{manual ? 'Mark paid' : 'Pay with M-Pesa'}</button>)}
        </div>)}
        {!d.jobs.some((j: any) => j.status === 'approved' && j.pay > 0) && <p>Nothing to pay. Approved jobs appear here.</p>}
        <h2>Payment history</h2>
        {d.jobs.filter((j: any) => j.pay > 0 && ['paying', 'paid'].includes(j.status)).map((j: any) => <p key={j.id}>{(j.submitted || j.due).slice(0, 10)} · {who(j.uid)} · {j.title} · KES {j.pay} · {j.status} {j.payment}</p>)}
        <h2>Job access settings</h2>
        <form key={d.settings.topRating + '-' + d.settings.earlyHours} onSubmit={submit(v => call('/api/settings', v))}>
          <label>Top performer rating<input style={field} name="topRating" type="number" defaultValue={d.settings.topRating} /></label>
          <label>Hours top performers see open jobs first<input style={field} name="earlyHours" type="number" defaultValue={d.settings.earlyHours} /></label><button>Save</button>
        </form>
      </div>}
      {d.team && tab === 'Department' && <div><Department d={d} call={call} load={load} open={open} /></div>}
      {admin && tab === 'Clients' && <div><ClientsAdmin d={d} call={call} load={load} /></div>}
      {admin && tab === 'Cards' && <div><h2>Staff cards</h2><button onClick={() => window.print()}>Print all cards</button>
        <div className="cards">{d.users.filter((u: any) => u.role === 'worker').map((u: any) => <Card key={u.id} u={u} />)}</div>
        {!d.users.some((u: any) => u.role === 'worker') && <p>Add people first and their cards appear here.</p>}</div>}
      {admin && tab === 'Settings' && <div><h2>Website</h2>
        <div className="box">{[['promo_show', 'Show the offer banner'], ['animations', 'Website animations'], ['reviews_show', 'Show client reviews']].map(([id, label]) => <label key={id} style={{ display: 'block' }}><input type="checkbox" defaultChecked onChange={e => call('/api/content', { kind: 'text', item: { id, title: id, value: e.target.checked ? 'yes' : 'no' } }).then(() => setMsg('Saved. Reload the website.'))} ref={el => { if (el && !el.dataset.set) { el.dataset.set = '1'; call('/api/content').then(rows => { el.checked = rows.find((r: any) => r.kind === 'text' && r.item.id === id)?.item.value !== 'no'; }); } }} /> {label}</label>)}</div>
        <label className="box" style={{ display: 'block' }}>Homepage transition<select style={field} defaultValue="" onChange={e => e.target.value && call('/api/content', { kind: 'text', item: { id: 'hero_style', title: 'hero_style', value: e.target.value } }).then(() => setMsg('Saved. Reload the website.'))}><option value="">Choose to change</option><option value="camo">Camouflage</option><option value="morph">Soft morph</option><option value="wipe">Light sweep</option></select></label>
        <h2>Test a payment (sandbox only)</h2>
        <form onSubmit={submit(async v => { const r = await call('/api/pay-test', v); alert(r.message); })}>{input('phone', 'Sandbox test number', 'tel')}<button>Send KES 10 test</button></form>
        <h2>M-Pesa payout account</h2>
        <form key={d.pay.shortcode + d.pay.command} onSubmit={submit(v => call('/api/pay-settings', v).then(() => setMsg('Saved.')))}>
          <label>Paybill / B2C shortcode<input style={field} name="shortcode" defaultValue={d.pay.shortcode} inputMode="numeric" /></label>
          <label>API initiator name<input style={field} name="initiator" defaultValue={d.pay.initiator} /></label>
          <label>Payment type<select style={field} name="command" defaultValue={d.pay.command}><option>BusinessPayment</option><option>SalaryPayment</option></select></label>
          <p>Keys and the security credential stay in the server’s environment, never in the browser. The shortcode must be enabled for B2C by Safaricom.</p><button>Save</button>
        </form></div>}
      {d.applications && tab === 'Applications' && <div><Applications d={d} call={call} load={load} picker={picker} admin={admin} /></div>}
      {admin && tab === 'Reports' && <details className="box"><summary><b>Audit log</b> (last 200 changes)</summary>{d.audit.map((x: any) => <p key={x.id}>{x.at} UTC · {x.name} · {x.action.slice(1)} {x.target && '#' + x.target}</p>)}</details>}
      <div hidden={tab !== 'Projects'}>
      <h2>Projects</h2>
      {d.projects.map((p: any) => <div key={p.name} className="box">
        <b>{p.name}</b> · {p.done} of {p.total} jobs done{admin && <p><button onClick={() => { const to = prompt('New project name', p.name); if (to) call('/api/project/change', { name: p.name, to }).then(load); }}>Rename</button><button onClick={() => confirm(`Remove project ${p.name}? Its jobs stay, without a project. Its documents are removed.`) && call('/api/project/change', { name: p.name }).then(load)}>Remove</button></p>}<progress style={field} value={p.done} max={p.total} />
        <details><summary>{admin ? 'All work on this project' : 'My part in this project'}</summary>{d.jobs.filter((j: any) => j.project === p.name).map((j: any) => <p key={j.id}>{j.title} · {j.status}{admin && ` · ${who(j.uid) || 'open'}`}{j.score ? ` · score ${j.score}` : ''}{j.revisions ? ` · ${j.revisions} change requests` : ''}</p>)}</details>
        {d.docs.filter((x: any) => x.project === p.name).map((x: any) => <p key={x.id}>{x.title} {x.url && <a href={x.url} target="_blank" rel="noreferrer">Open link</a>} {x.file && <button onClick={() => open(x, 'doc')}>Download</button>}</p>)}
      </div>)}
      {admin && <form onSubmit={submit(v => { const file = v.file?.size ? v.file as File : undefined;
        return call('/api/doc?' + new URLSearchParams({ project: v.project, title: v.title, url: v.url, ...(file ? { name: file.name } : {}) }), file ? undefined : {}, file); })}>
        <b>Add project document or code link</b>
        <label>Project<select style={field} name="project">{d.projects.map((p: any) => <option key={p.name}>{p.name}</option>)}</select></label>
        {input('title', 'Title')}{input('url', 'Link (repository, docs, test site)', 'url', false)}<input name="file" type="file" /> <button>Add</button>
      </form>}
      </div><div hidden={tab !== 'Schedule'}>
      <h2>Roster and events</h2>
      {d.events.map((e: any) => <p key={e.id}>{e.start.replace('T', ' ')} to {e.end.replace('T', ' ')} · {e.kind}: {e.title} · {e.uid ? who(e.uid) : 'Everyone'} {e.url && <a href={e.url} target="_blank" rel="noreferrer">Join meeting </a>}<button onClick={() => ics(e)}>Add to calendar</button>
        {(admin || e.kind === 'unavailable') && <button onClick={() => confirm('Remove this?') && call('/api/events/delete', { id: e.id }).then(load)}>Remove</button>}</p>)}
      <form onSubmit={submit(v => call('/api/events', v))}>
        {admin ? <>
          <label>Type<select style={field} name="kind"><option value="shift">Shift</option><option value="meeting">Meeting</option><option value="activity">Activity (trip, lunch, exercise…)</option></select></label>
          <label>Who<select style={field} name="uid"><option value="">Everyone</option>{d.users.filter((u: any) => u.role === 'worker').map((u: any) => <option key={u.id} value={u.id}>{u.name}</option>)}</select></label>
        </> : <b>Tell us when you are unavailable</b>}
        {input('title', admin ? 'Title' : 'Reason (optional)', 'text', false)}{admin && input('url', 'Meeting link (Meet, Zoom…)', 'url', false)}{admin && <label>Repeat weekly for (weeks)<input style={field} name="weeks" type="number" min="1" max="12" defaultValue="1" /></label>}{input('start', 'Start', 'datetime-local')}{input('end', 'End', 'datetime-local')}<button>Save</button>
      </form>
      </div><div hidden={tab !== 'Team'}><Team d={d} call={call} load={load} admin={admin} /></div><div hidden={tab !== 'Reports'}>
      <h2>Reports and submissions</h2>
      <form onSubmit={send()}>
        <label>Type<select style={field} name="kind"><option value="report">Daily report</option><option value="incident">Incident</option><option value="idea">Idea</option><option value="change">Change request / unavailable</option></select></label>
        {input('body', 'Message')}<button>Send</button>
      </form>
      <select aria-label="Filter by type" value={kindFilter} onChange={e => setKind(e.target.value)}><option value="">All types</option>{[...new Set(d.posts.map((p: any) => p.kind))].map((k: any) => <option key={k}>{k}</option>)}</select>
      <button onClick={() => { const cell = (x: any) => '"' + String(x ?? '').replace(/^[=+@-]/, "'$&").replace(/"/g, '""') + '"'; const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([[['Date', 'Who', 'Type', 'Message'], ...d.posts.filter((p: any) => !kindFilter || p.kind === kindFilter).map((p: any) => [p.at, who(p.uid), p.kind, p.body])].map(r => r.map(cell).join(',')).join('\n')], { type: 'text/csv' })); a.download = 'yobby-reports.csv'; a.click(); }}>Export CSV</button>
      {d.posts.filter((p: any) => !kindFilter || p.kind === kindFilter).map((p: any) => <p key={p.id}>{p.at.slice(0, 10)} · {who(p.uid)} · {p.kind}: {p.body} {p.file && <button onClick={() => open(p)}>Download</button>}</p>)}
      </div>
    </main>
  );
}
