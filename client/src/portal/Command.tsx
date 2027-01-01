// Command centre: live figures for every project. Nothing here is typed in by hand or made up.
import { useCallback, useEffect, useState } from 'react';
import { FolderKanban, Globe, Eye, Users, Heart, Activity, RefreshCw, Copy, ExternalLink } from 'lucide-react';
import { call, API } from './api';
import { usePortal, Head, Empty, Badge, Modal, Stat, Meter, Bars, LinkList, toast, day, time } from './ui';

const health = (p: any): [string, string] => !p.monitor_url ? ['not monitored', 'grey'] : !p.last ? ['checking', 'grey'] : p.last.ok ? ['online', 'green'] : ['down', 'red'];
const copy = (text: string) => navigator.clipboard.writeText(text).then(() => toast('Copied'), () => toast('Select the text and copy it', true));
const Code = ({ text }: { text: string }) => <div className="code"><pre>{text}</pre><button type="button" className="ghost" onClick={() => copy(text)}><Copy size={13} />Copy</button></div>;

function Traffic({ series }: { series: any[] }) {
  const max = Math.max(1, ...series.map(x => x.views));
  return <div className="spark" role="img" aria-label={`Page views over 14 days: ${series.map(x => x.views).join(', ')}`}>
    {series.map(x => <span key={x.day} title={`${day(x.day)}: ${x.views} views, ${x.visitors} visitors`}><i style={{ height: Math.max(2, x.views / max * 100) + '%' }} /></span>)}</div>;
}

function Detail({ p, reload, onClose }: { p: any; reload: () => Promise<void>; onClose: () => void }) {
  const { admin, run, go } = usePortal();
  const [url, setUrl] = useState(p.monitor_url || String(p.links || '').split(/\s+/).find((x: string) => /^https?:/.test(x)) || '');
  const [state, tone] = health(p);
  const snippet = `<script src="${API}/api/track.js" data-key="${p.key}" async></script>`;
  const push = `curl -X POST ${API}/api/metrics \\\n  -H "Content-Type: application/json" \\\n  -d '{"secret":"${p.secret}","metrics":{"users":120,"active_today":14}}'`;
  return <Modal side title={p.name} onClose={onClose}>
    <div className="row wrap"><Badge text={state} tone={tone} /><Badge text={p.status} /></div>
    <dl className="facts">
      <div><dt>Uptime, 24 hours</dt><dd>{p.day1 == null ? '—' : p.day1 + '%'}</dd></div>
      <div><dt>Uptime, 30 days</dt><dd>{p.day30 == null ? '—' : p.day30 + '%'}</dd></div>
      <div><dt>Last check</dt><dd>{p.last ? `${p.last.code || 'no answer'} in ${p.last.ms} ms, ${time(new Date(p.last.at).toISOString())}` : '—'}</dd></div>
      <div><dt>Visitors, 7 / 30 days</dt><dd>{p.week.visitors} / {p.month.visitors}</dd></div>
      <div><dt>Page views, 7 / 30 days</dt><dd>{p.week.views} / {p.month.views}</dd></div>
      <div><dt>Website likes and rating</dt><dd>{p.likes} likes · {p.votes ? `${p.rating}/5 (${p.votes})` : 'not rated'}</dd></div>
    </dl>
    <Meter value={p.done || 0} max={p.total} label={p.total ? `${p.done || 0} of ${p.total} jobs done · ${p.openJobs} open · ${p.overdue} overdue` : 'No jobs yet'} />
    <h3>Traffic, last 14 days</h3>
    {p.month.views ? <><Traffic series={p.series} /><h3>Most visited pages</h3><Bars data={p.pages.map((x: any) => [x.path, x.views])} /></> : <p className="muted">No visits recorded yet.</p>}
    <h3>Figures from the app</h3>
    {p.metrics.length ? <dl className="facts">{p.metrics.map((m: any) => <div key={m.name}><dt>{m.name.replace(/_/g, ' ')}</dt><dd>{m.value.toLocaleString()}<br /><small className="muted">{time(m.at)}</small></dd></div>)}</dl> : <p className="muted">The app has not sent any, such as its number of users.</p>}
    <LinkList text={p.links} />
    <div className="actions"><button className="ghost" onClick={() => go('projects', p.id)}><FolderKanban size={15} />Open project</button>{p.monitor_url && <a className="btn ghost" href={p.monitor_url} target="_blank" rel="noreferrer"><ExternalLink size={15} />Visit</a>}</div>

    {admin && <><h3>Connect this project</h3>
      <form className="box" onSubmit={async e => { e.preventDefault(); if (await run(() => call('/api/command/setup', { id: p.id, url }), url ? 'Monitoring on' : 'Monitoring off')) reload(); }}>
        <label>1. Status and uptime: the live address, checked every 5 minutes<input type="url" value={url} placeholder="https://app.yobbytech.com" onChange={e => setUrl(e.target.value)} /></label>
        <div className="actions"><button>Save address</button>{p.monitor_url && <button type="button" className="ghost" onClick={async () => { if (await run(() => call('/api/command/check', { id: p.id }), 'Checked')) reload(); }}><RefreshCw size={14} />Check now</button>}</div>
      </form>
      <p>2. Traffic: paste this before <code>&lt;/head&gt;</code> on the project's website.</p><Code text={snippet} />
      <p>3. Users and other figures: have the project's <b>server</b> send them, for example once an hour. Keep this secret out of web pages and mobile apps.</p><Code text={push} /></>}
  </Modal>;
}

export function Command() {
  const { id, go, admin } = usePortal();
  const [data, setData] = useState<any[] | null>(null);
  const [error, setError] = useState('');
  const load = useCallback(() => call('/api/command', undefined, undefined, true).then(r => { setData(r.projects); setError(''); }, e => setError(e.message)), []);
  useEffect(() => { load(); const t = setInterval(load, 60_000); return () => clearInterval(t); }, [load]);
  const sum = (f: (p: any) => number) => (data || []).reduce((n, p) => n + f(p), 0);
  const order = (p: any) => (health(p)[0] === 'down' ? 0 : p.monitor_url ? 1 : p.month.views ? 2 : 3);
  const open = data?.find(p => String(p.id) === id);
  return <>
    <Head title="Command Center" sub={admin ? 'Status, traffic, users and progress for every project.' : 'The projects you work on.'}><button className="ghost" onClick={() => load()}><RefreshCw size={14} />Refresh</button></Head>
    {error && <p className="note warn">{error}</p>}
    {!data ? <p className="muted">Loading figures…</p> : !data.length ? <Empty text="No projects to show yet." /> : <>
      <div className="stats">
        <Stat icon={<FolderKanban size={18} />} label="Projects" value={data.length} />
        <Stat icon={<Globe size={18} />} label="Online / monitored" value={`${data.filter(p => health(p)[0] === 'online').length} / ${data.filter(p => p.monitor_url).length}`} tone={data.some(p => health(p)[0] === 'down') ? 'red' : ''} />
        <Stat icon={<Users size={18} />} label="Visitors, 7 days" value={sum(p => p.week.visitors).toLocaleString()} />
        <Stat icon={<Eye size={18} />} label="Page views, 7 days" value={sum(p => p.week.views).toLocaleString()} />
        <Stat icon={<Activity size={18} />} label="Open jobs" value={sum(p => p.openJobs)} />
        <Stat icon={<Heart size={18} />} label="Likes" value={sum(p => p.likes)} />
      </div>
      <div className="cards">{[...data].sort((a, b) => order(a) - order(b)).map(p => { const [state, tone] = health(p);
        return <button type="button" className="card" key={p.id} onClick={() => go('command', p.id)}>
          <div className="row between"><b>{p.name}</b><Badge text={state} tone={tone} /></div>
          {p.month.views ? <Traffic series={p.series} /> : <p className="muted">No traffic recorded.</p>}
          <div className="meta"><span><Users size={13} />{p.week.visitors} this week</span><span><Eye size={13} />{p.week.views} views</span>{p.day30 != null && <span><Activity size={13} />{p.day30}% up</span>}
            {p.metrics.slice(0, 2).map((m: any) => <span key={m.name}>{m.value.toLocaleString()} {m.name.replace(/_/g, ' ')}</span>)}</div>
          <Meter value={p.done || 0} max={p.total} label={p.total ? `${p.done || 0}/${p.total} jobs` : 'No jobs yet'} />
        </button>; })}</div>
    </>}
    {open && <Detail key={open.id} p={open} reload={load} onClose={() => go('command')} />}
  </>;
}
