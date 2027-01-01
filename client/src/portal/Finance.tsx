import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Wallet, Download, Printer, CheckCircle2 } from 'lucide-react';
import { API, call, csv, download } from './api';
import { usePortal, Head, Empty, Badge, Avatar, Tabs, Stat, Bars, ActionForm, ask, form, day, money, toast } from './ui';
import { img } from '../utils/img';
import { T } from '../utils/text';

const monthOf = (j: any) => (j.submitted || j.due).slice(0, 7);
const monthName = (m: string) => new Date(m + '-15').toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });

export function Payouts() {
  const { d, who, run, load, go } = usePortal();
  const [tab, setTab] = useState('due');
  const [month, setMonth] = useState('');
  const owed = d.jobs.filter((j: any) => j.status === 'approved' && j.pay > 0);
  const history = d.jobs.filter((j: any) => j.pay > 0 && ['paying', 'paid'].includes(j.status)).sort((a: any, b: any) => monthOf(b).localeCompare(monthOf(a)));
  const months = [...new Set([...owed, ...history].map(monthOf))].sort().reverse() as string[];
  const groups = Object.values(owed.filter((j: any) => !month || monthOf(j) === month).reduce((m: any, j: any) => { const k = j.uid + '|' + monthOf(j); (m[k] ||= { uid: j.uid, month: monthOf(j), total: 0, jobs: [] }).total += j.pay; m[k].jobs.push(j); return m; }, {})) as any[];
  const sum = (l: any[]) => l.reduce((n, j) => n + j.pay, 0);
  const thisMonth = d.today.slice(0, 7);
  const byMonth = months.slice(0, 6).reverse().map(m => [monthName(m), sum(history.filter((j: any) => monthOf(j) === m && j.status === 'paid'))] as [string, number]);
  const mpesa = async (p: any, phone: string) => { if (await ask('Send with M-Pesa?', `${money(p.total)} to ${who(p.uid)} on ${phone}, for ${p.jobs.length} job(s) in ${monthName(p.month)}.`, 'Send money')) run(() => call('/api/pay', { uid: p.uid, month: p.month }).finally(load), 'Payment sent to M-Pesa'); };
  const manual = async (p: any) => { const v = await form('Record a payment made outside the portal', [{ name: 'reference', label: 'Reference (M-Pesa code, bank reference)', required: true }], 'Record as paid', `${money(p.total)} to ${who(p.uid)} for ${monthName(p.month)}.`); if (v) run(() => call('/api/pay', { uid: p.uid, month: p.month, manual: true, reference: v.reference }), 'Recorded as paid'); };
  return <>
    <Head title="Payouts" sub="What is owed, what has been paid.">
      <button className="ghost" onClick={() => csv([['Month', 'Person', 'Job', 'Project', 'Amount', 'Status', 'Paid on', 'Reference'], ...[...owed, ...history].filter((j: any) => !month || monthOf(j) === month).map((j: any) => [monthOf(j), who(j.uid), j.title, j.project, j.pay, j.status, j.paid_at, j.payment])], `yobby-payouts-${month || 'all'}.csv`)}><Download size={15} />Export CSV</button>
    </Head>
    <div className="stats">
      <Stat icon={<Wallet size={18} />} label="Owed now" value={money(sum(owed))} tone={owed.length ? 'warn' : ''} />
      <Stat icon={<CheckCircle2 size={18} />} label="Paid this month's work" value={money(sum(history.filter((j: any) => j.status === 'paid' && monthOf(j) === thisMonth)))} />
      <Stat icon={<CheckCircle2 size={18} />} label="Paid in total" value={money(sum(history.filter((j: any) => j.status === 'paid')))} />
      <Stat icon={<Wallet size={18} />} label="Sent, awaiting M-Pesa" value={money(sum(history.filter((j: any) => j.status === 'paying')))} />
    </div>
    {!d.pay.ready && <div className="note warn">Automatic M-Pesa is not connected on the server yet. You can still record payments you make yourself. <button className="link" onClick={() => go('settings')}>See settings</button></div>}
    <div className="toolbar"><Tabs value={tab} onChange={setTab} items={[['due', 'To pay', groups.length], ['history', 'History'], ['chart', 'By month']]} />
      <select aria-label="Month" value={month} onChange={e => setMonth(e.target.value)}><option value="">All months</option>{months.map(m => <option key={m} value={m}>{monthName(m)}</option>)}</select></div>
    {tab === 'due' && (groups.length ? <div className="cards">{groups.map(p => { const u = d.users.find((x: any) => x.id === p.uid);
      return <div className="card" key={p.uid + p.month}><div className="row between"><span className="row"><Avatar u={u} /><span><b>{who(p.uid)}</b><br /><small className="muted">{monthName(p.month)}</small></span></span><b className="big">{money(p.total)}</b></div>
        {u?.payinfo ? <small className="muted">M-Pesa {u.payinfo}</small> : <Badge text="no M-Pesa number" tone="red" />}
        <details><summary>{p.jobs.length} job{p.jobs.length > 1 ? 's' : ''}</summary>{p.jobs.map((j: any) => <button type="button" className="line" key={j.id} onClick={() => go('jobs', j.id)}><span>{j.title}</span><small>{money(j.pay)}</small></button>)}</details>
        <div className="actions">{d.pay.ready && u?.payinfo && <button onClick={() => mpesa(p, u.payinfo)}>Pay with M-Pesa</button>}<button className="ghost" onClick={() => manual(p)}>Mark paid</button></div></div>; })}</div>
      : <Empty text="Nothing to pay. Approved jobs with a price appear here." />)}
    {tab === 'history' && <div className="card table"><table><thead><tr><th>Work month</th><th>Person</th><th>Job</th><th>Amount</th><th>Status</th><th>Reference</th></tr></thead><tbody>
      {history.filter((j: any) => !month || monthOf(j) === month).map((j: any) => <tr key={j.id} onClick={() => go('jobs', j.id)}><td>{monthOf(j)}</td><td>{who(j.uid)}</td><td>{j.title}</td><td>{money(j.pay)}</td><td><Badge text={j.status} /></td><td>{j.payment}{j.paid_at && <small> · {day(j.paid_at.slice(0, 10))}</small>}</td></tr>)}
    </tbody></table>{!history.length && <p className="muted">No payments yet.</p>}</div>}
    {tab === 'chart' && <div className="card"><h3>Paid per work month (KES)</h3><Bars data={byMonth} /></div>}
    <details className="card"><summary><b>Open job access rules</b></summary>
      <ActionForm key={d.settings.topRating + '-' + d.settings.earlyHours} reset={false} done="Saved" onSubmit={v => call('/api/settings', v)}>
        <div className="grid2"><label>Top performer rating<input name="topRating" type="number" defaultValue={d.settings.topRating} /></label>
          <label>Hours top performers see skill-matched open jobs first (0 = everyone at once)<input name="earlyHours" type="number" defaultValue={d.settings.earlyHours} /></label></div><button>Save</button>
      </ActionForm></details>
  </>;
}

/* ---------- staff cards ---------- */
const verifyUrl = (u: any) => `${new URL(API, location.origin).origin}/api/verify/${u.card}`;
const staffId = (u: any) => 'YT-' + String(u.id).padStart(4, '0');
const tone = (u: any) => u.worktype === 'Part time' ? '#0d9488' : u.worktype === 'Contract' ? '#b45309' : u.worktype === 'Intern' ? '#7c3aed' : '#2f6fe4';

const loadImg = (src: string) => new Promise<HTMLImageElement | null>(ok => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; });
// Draws one side at print size (85.6 x 54 mm at 300 dpi).
async function cardPng(u: any, side: 'front' | 'back') {
  const W = 1012, H = 638, c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d')!;
  const g = x.createLinearGradient(0, 0, W, H); g.addColorStop(0, '#081b4b'); g.addColorStop(1, side === 'front' ? tone(u) : '#12356b');
  x.fillStyle = g; x.fillRect(0, 0, W, H); x.fillStyle = tone(u); x.fillRect(0, H - 26, W, 26); x.fillStyle = '#fff';
  const text = (t: string, px: number, py: number, size: number, bold = false, max = W - px - 50) => { x.font = `${bold ? 700 : 400} ${size}px system-ui, sans-serif`; x.fillText(t, px, py, max); };
  text('YOBBY TECHNOLOGIES LTD', 48, 76, 34, true);
  if (side === 'front') {
    const photo = u.photo ? await loadImg(img(u.photo)) : null;
    if (photo) { const s = Math.min(photo.width, photo.height); x.drawImage(photo, (photo.width - s) / 2, (photo.height - s) / 2, s, s, 48, 130, 300, 300); }
    else { x.fillStyle = '#ffffff30'; x.fillRect(48, 130, 300, 300); x.fillStyle = '#fff'; text(u.name.slice(0, 1), 160, 320, 130, true); }
    text(u.name, 390, 190, 50, true); text(u.title || 'Staff', 390, 250, 34); text([u.dept, u.lead ? 'Team lead' : ''].filter(Boolean).join(' · '), 390, 300, 30); text(u.rank || '', 390, 346, 30);
    if (u.worktype) { x.fillStyle = '#ffffff33'; x.fillRect(390, 376, 260, 54); x.fillStyle = '#fff'; text(u.worktype.toUpperCase(), 410, 414, 30, true, 230); }
    text(`${staffId(u)}   ${u.skills.split(', ').filter(Boolean).slice(0, 3).join(' · ')}`, 48, 555, 30);
  } else {
    const qr = await loadImg(await QRCode.toDataURL(verifyUrl(u), { margin: 1, width: 320 }));
    if (qr) x.drawImage(qr, 48, 120, 320, 320);
    text('Scan to verify this card', 400, 170, 36, true);
    let line = '', y = 225; x.font = '400 27px system-ui, sans-serif';
    for (const w of T.card_terms.split(' ')) { if (x.measureText(line + w).width > 560) { x.fillText(line, 400, y); line = ''; y += 38; } line += w + ' '; }
    x.fillText(line, 400, y);
    text(`${T.phone} · ${T.email} · ${T.location}`, 48, 555, 27);
  }
  c.toBlob(b => b ? download(b, `${u.name.replace(/[^\w]+/g, '-')}-${side}.png`) : toast('Could not make the image', true));
}

export function Card({ u }: { u: any }) {
  const [qr, setQr] = useState('');
  useEffect(() => { if (u.card) QRCode.toDataURL(verifyUrl(u), { margin: 1, width: 240 }).then(setQr); }, [u.card]);
  return <div className="cardset"><div className="pair">
    <div className="idcard front" style={{ background: `linear-gradient(135deg,#081b4b,${tone(u)})` }}><small>YOBBY TECHNOLOGIES LTD</small>
      <div className="who">{u.photo ? <img src={img(u.photo)} alt="" /> : <span className="ph">{u.name.slice(0, 1)}</span>}
        <div><b>{u.name}</b><br />{u.title || 'Staff'}<br />{u.dept}{u.lead ? ' · Team lead' : ''}<br />{u.worktype && <i className="worktype">{u.worktype}</i>}</div></div>
      <small>{staffId(u)} · {u.skills.split(', ').filter(Boolean).slice(0, 3).join(' · ')}</small></div>
    <div className="idcard back">
      <div className="who">{qr && <img className="qr" src={qr} alt="Scan to verify this card" />}<div><b>Scan to verify</b><p>{T.card_terms}</p></div></div>
      <small>{T.phone} · {T.email} · {T.location}</small></div>
  </div><div className="actions noprint"><button className="ghost" onClick={() => cardPng(u, 'front')}><Download size={14} />Front</button><button className="ghost" onClick={() => cardPng(u, 'back')}><Download size={14} />Back</button><a className="btn ghost" href={verifyUrl(u)} target="_blank" rel="noreferrer">Test the scan page</a></div></div>;
}

export function Cards() {
  const { d, go } = usePortal();
  const workers = d.users.filter((u: any) => u.role === 'worker');
  const [pick, setPick] = useState('');
  const shown = workers.filter((u: any) => !pick || String(u.id) === pick);
  const missing = workers.filter((u: any) => !u.photo || !u.title || !u.worktype);
  return <>
    <Head title="Staff cards" sub="Print, or download each side as an image.">
      <select aria-label="Person" value={pick} onChange={e => setPick(e.target.value)}><option value="">Everyone</option>{workers.map((u: any) => <option key={u.id} value={u.id}>{u.name}</option>)}</select>
      <button onClick={() => window.print()}><Printer size={15} />Print</button></Head>
    {/localhost|127\.0\.0\.1/.test(API) && <div className="note warn">The API address is {API}, so phones cannot open the QR link. Set VITE_API_URL to your public API before printing.</div>}
    {missing.length > 0 && <div className="note noprint">Incomplete cards (photo, designation or work type): {missing.map((u: any) => <button key={u.id} className="link" onClick={() => go('people', u.id)}>{u.name}</button>)}</div>}
    <div className="idcards">{shown.map((u: any) => <Card key={u.id} u={u} />)}</div>
    {!workers.length && <Empty text="Add people first and their cards appear here." />}
  </>;
}
