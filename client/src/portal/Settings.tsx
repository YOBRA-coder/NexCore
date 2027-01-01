import { useEffect, useState } from 'react';
import { startRegistration } from '@simplewebauthn/browser';
import { Moon, Sun, Monitor, Bell, KeyRound, Fingerprint, Plus, Trash2, FileSignature, Printer } from 'lucide-react';
import { call } from './api';
import { usePortal, Head, Badge, Tabs, ActionForm, ask, toast, day } from './ui';

export const getTheme = () => localStorage.getItem('yp-theme') || (localStorage.getItem('yp-light') === '1' ? 'light' : 'dark');
export const setTheme = (t: string) => { localStorage.setItem('yp-theme', t); window.dispatchEvent(new Event('yp-theme')); };

// Browsers only allow the permission prompt after a tap; once allowed, this runs by itself at every sign-in.
export async function enablePush(askPermission: boolean) {
  if (!('Notification' in window) || !navigator.serviceWorker || !('PushManager' in window)) throw new Error('This browser does not support notifications. On iPhone, add the portal to your Home Screen first.');
  if (askPermission && await Notification.requestPermission() !== 'granted') throw new Error('Notifications are blocked. Allow them in the browser’s site settings.');
  if (Notification.permission !== 'granted') return false;
  const { key } = await call('/api/push/key', undefined, undefined, true);
  if (!key) return false;
  await navigator.serviceWorker.register('/sw.js');
  const reg = await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  const bytes = Uint8Array.from(atob(key.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
  // a subscription made with an older server key no longer works
  if (sub && new Uint8Array(sub.options.applicationServerKey!).join() !== bytes.join()) { await sub.unsubscribe(); sub = null; }
  sub ||= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes });
  await call('/api/push', sub.toJSON(), undefined, true);
  return true;
}

function ListEditor({ name, title, help }: { name: string; title: string; help: string }) {
  const { d, run } = usePortal();
  const list: string[] = d.lists[name];
  const save = (value: string[]) => run(() => call('/api/lists', { name, value }), 'Saved');
  return <div className="card"><h3>{title}</h3><p className="muted">{help}</p>
    <div className="tags">{list.map((x, i) => <span key={x}>{name === 'ranks' && <small>{i + 1}</small>}{x}<button type="button" aria-label={`Remove ${x}`} onClick={async () => { if (await ask(`Remove "${x}"?`, 'Records that already use it keep it.', 'Remove', true)) save(list.filter(y => y !== x)); }}>×</button></span>)}</div>
    <ActionForm className="inline" onSubmit={v => call('/api/lists', { name, value: [...list, v.item] })}><input name="item" required placeholder="Add new" aria-label={`Add to ${title}`} /><button aria-label="Add"><Plus size={14} /></button></ActionForm></div>;
}

function JobTypes() {
  const { d, run } = usePortal();
  const list = d.lists.jobTypes;
  const [pick, setPick] = useState(0);
  const t = list[pick];
  const save = (value: any[], done = 'Saved') => run(() => call('/api/lists', { name: 'jobTypes', value }), done);
  return <div className="card"><h3>Job types and their guidance</h3><p className="muted">Choosing a type on a new job fills in these steps.</p>
    <div className="tabs">{list.map((x: any, i: number) => <button type="button" key={x.name} aria-selected={i === pick} onClick={() => setPick(i)}>{x.name}</button>)}</div>
    {t && <ActionForm key={t.name} reset={false} done="Saved" onSubmit={v => call('/api/lists', { name: 'jobTypes', value: list.map((x: any, i: number) => i === pick ? { ...x, ...v } : x) })}>
      <label>Name<input name="name" defaultValue={t.name} required /></label><label>Guidance and steps<textarea name="guide" rows={6} defaultValue={t.guide} /></label>
      <div className="actions"><button>Save type</button><button type="button" className="danger" onClick={async () => { if (await ask(`Remove ${t.name}?`, undefined, 'Remove', true)) { setPick(0); save(list.filter((_: any, i: number) => i !== pick), 'Removed'); } }}><Trash2 size={14} />Remove</button></div></ActionForm>}
    <ActionForm className="inline" onSubmit={async v => { await call('/api/lists', { name: 'jobTypes', value: [...list, { name: v.item, title: '', guide: '' }] }); setPick(list.length); }}><input name="item" required placeholder="New type, e.g. Video editing" aria-label="New job type" /><button aria-label="Add"><Plus size={14} /></button></ActionForm></div>;
}

const STARTER = `YOBBY TECHNOLOGIES LTD: WORK AND CONFIDENTIALITY TERMS (starter draft, edit and have it reviewed before use)

1. Confidentiality. Keep client, project, company and personal information private, during and after your engagement.
2. Ownership. Work you produce for Yobby or its clients belongs to Yobby unless agreed otherwise in writing.
3. Conduct. Be honest and respectful. Do not share accounts or passwords.
4. Quality and deadlines. Confirm jobs, report problems early and submit on time.
5. Pay. Approved work is paid at the price shown on the job.
6. Data and security. Use company systems only for company work and report any loss or incident at once.
7. Ending. Either side may end the engagement. Return your staff card and any company property.`;

function Agreement() {
  const { d, run } = usePortal();
  const [terms, setTerms] = useState<any>(null);
  const load = () => call('/api/agreement', undefined, undefined, true).then(setTerms);
  useEffect(() => { load().catch(() => setTerms({})); }, []);
  if (!terms) return <p className="muted">Loading…</p>;
  return <>
    <div className="card"><h3><FileSignature size={16} /> Work agreement {terms.id ? <Badge text={'version ' + terms.id} tone="green" /> : <Badge text="not published" tone="red" />}</h3>
      <p className="muted">Everyone must read it to the end and sign with their name when joining. Publishing a new version asks all staff to sign again before they can carry on.</p>
      <form key={terms.id || 'new'} onSubmit={async e => { e.preventDefault(); const body = String(new FormData(e.currentTarget).get('body')); if (!await ask('Publish this version?', 'All staff will have to sign it before using the portal.', 'Publish')) return; if (await run(() => call('/api/agreement', { body }), 'Published')) load(); }}>
        <label>Text<textarea name="body" rows={12} required defaultValue={terms.body || ''} /></label>
        <div className="actions"><button>Publish new version</button>{!terms.body && <button type="button" className="ghost" onClick={() => setTerms({ body: STARTER })}>Start from a draft</button>}</div></form></div>
    <div className="card table"><h3>Signatures</h3><table><thead><tr><th>Person</th><th>Signed as</th><th>Version</th><th>When</th></tr></thead><tbody>
      {d.signatures.map((s: any) => <tr key={s.id}><td>{s.name}</td><td className="sign">{s.signature}</td><td>{s.version}</td><td>{day(s.at)}</td></tr>)}</tbody></table>
      {!d.signatures.length && <p className="muted">No one has signed yet.</p>}
      {d.users.filter((u: any) => u.role === 'worker' && terms.id && u.agreed !== terms.id).length > 0 && <p className="note warn">Still to sign: {d.users.filter((u: any) => u.role === 'worker' && u.agreed !== terms.id).map((u: any) => u.name).join(', ')}</p>}
      <button className="ghost" onClick={() => window.print()}><Printer size={14} />Print</button></div>
  </>;
}

export function Settings() {
  const { d, admin, run, id } = usePortal();
  const [tab, setTab] = useState(id || 'general');
  const [theme, setT] = useState(getTheme());
  const [push, setPush] = useState('Notification' in window ? Notification.permission : 'unsupported');
  const pick = (t: string) => { setTheme(t); setT(t); };
  const h = d.health;
  return <>
    <Head title="Settings" />
    {admin && <Tabs value={tab} onChange={setTab} items={[['general', 'My preferences'], ['lists', 'Lists and job types'], ['agreement', 'Agreement'], ['payments', 'Payments'], ['system', 'System']]} />}
    {tab === 'general' && <div className="cards wide">
      <div className="card"><h3>Appearance</h3><div className="seg">{([['light', 'Light', <Sun size={15} />], ['dark', 'Dark', <Moon size={15} />], ['system', 'Match device', <Monitor size={15} />]] as const).map(([k, l, i]) => <button type="button" key={k} aria-pressed={theme === k} onClick={() => pick(k)}>{i}{l}</button>)}</div></div>
      <div className="card"><h3><Bell size={16} /> Notifications</h3><p className="muted">{push === 'granted' ? 'On for this device. They are set up again automatically each time you sign in.' : push === 'denied' ? 'Blocked by this browser. Allow notifications in its site settings, then reload.' : 'Get new jobs, reviews, meetings and reminders on this device.'}</p>
        {push !== 'granted' && push !== 'denied' && <button onClick={async () => { await run(async () => { await enablePush(true); }, 'Notifications are on'); setPush(Notification.permission); }}>Turn on</button>}</div>
      <div className="card"><h3><KeyRound size={16} /> Change password</h3>
        <ActionForm done="Password changed. Other devices were signed out." onSubmit={v => v.password === v.again ? call('/api/password', v) : Promise.reject(new Error('The two new passwords do not match'))}>
          <label>Current password<input type="password" name="current" autoComplete="current-password" required /></label>
          <label>New password (8+ characters)<input type="password" name="password" autoComplete="new-password" minLength={8} required /></label>
          <label>New password again<input type="password" name="again" autoComplete="new-password" minLength={8} required /></label><button>Change password</button></ActionForm></div>
      <div className="card"><h3><Fingerprint size={16} /> Fingerprint or face sign-in</h3><p className="muted">A passkey on this device means no password next time.</p>
        <div className="actions"><button onClick={() => run(async () => { await call('/api/passkey/register', await startRegistration({ optionsJSON: await call('/api/passkey/register-options', {}) })); }, 'Passkey saved')}>Add this device</button>
          <button className="ghost" onClick={async () => { if (await ask('Remove all your passkeys?', undefined, 'Remove', true)) run(() => call('/api/passkey/remove', {}), 'Passkeys removed'); }}>Remove my passkeys</button></div></div>
      {!admin && d.signatures[0] && <div className="card"><h3>Your agreement</h3><p className="muted">Signed version {d.signatures[0].version} as <span className="sign">{d.signatures[0].signature}</span> on {day(d.signatures[0].at)}.</p></div>}
    </div>}
    {tab === 'lists' && admin && <div className="cards wide">
      <JobTypes />
      <ListEditor name="ranks" title="Ranks (lowest first)" help="Used for the hierarchy on the Team page." />
      <ListEditor name="roles" title="Project roles" help="Suggestions when you add people to a project." />
      <ListEditor name="worktypes" title="Work types" help="Full time, part time and so on, shown on cards." />
      <div className="card"><h3>Departments and skills</h3><p className="muted">Add departments under Departments. Add skills under Website → Skills.</p></div>
    </div>}
    {tab === 'agreement' && admin && <Agreement />}
    {tab === 'payments' && admin && <div className="cards wide">
      <div className="card"><h3>M-Pesa payout account</h3>{d.pay.ready ? <Badge text={d.pay.sandbox ? 'connected (sandbox)' : 'connected (live)'} tone="green" /> : <Badge text="keys not set on server" tone="red" />}
        <ActionForm key={d.pay.shortcode + d.pay.command} reset={false} done="Saved" onSubmit={v => call('/api/pay-settings', v)}>
          <label>Paybill / B2C shortcode<input name="shortcode" defaultValue={d.pay.shortcode} inputMode="numeric" /></label>
          <label>API initiator name<input name="initiator" defaultValue={d.pay.initiator} /></label>
          <label>Payment type<select name="command" defaultValue={d.pay.command}><option>BusinessPayment</option><option>SalaryPayment</option></select></label>
          <p className="muted">Keys and the security credential stay in the server’s environment, never in the browser.</p><button>Save</button></ActionForm></div>
      {d.pay.sandbox && <div className="card"><h3>Test a payment (sandbox)</h3><ActionForm onSubmit={async v => { const r = await call('/api/pay-test', v); toast(r.message); }}><label>Sandbox test number<input name="phone" type="tel" required /></label><button>Send KES 10 test</button></ActionForm></div>}
    </div>}
    {tab === 'system' && admin && <div className="card"><h3>System status</h3>
      {[['Push notifications', h.push, `Keys are made automatically. ${h.devices} device(s) subscribed.`], ['Email', h.email, h.email ? 'Invites, resets and reminders are emailed.' : 'Set RESEND_API_KEY and MAIL_FROM on the server to email invites and password resets.'], ['Work agreement', h.agreement, h.agreement ? 'Published.' : 'Publish one under Agreement so new people must sign.'], ['Admin password', !h.defaultPassword, h.defaultPassword ? 'You are still using the password written in the source code. Change it now under My preferences.' : 'Changed from the default.'], ['M-Pesa', d.pay.ready, d.pay.ready ? 'Keys found.' : 'Set the MPESA_ keys and PUBLIC_API_URL on the server.']].map(([n, ok, t]) => <div className="entry" key={n as string}><div><b>{n as string}</b><br /><span className="muted">{t as string}</span></div><Badge text={ok ? 'ready' : 'needs attention'} tone={ok ? 'green' : 'amber'} /></div>)}
      <p className="muted">Invite and reset links point to {h.portal}</p></div>}
  </>;
}
