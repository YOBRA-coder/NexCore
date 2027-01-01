import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import './portal.css';
import { startAuthentication } from '@simplewebauthn/browser';
import { LayoutDashboard, Briefcase, FolderKanban, CalendarDays, Users, Building2, UserCog, FileUser, MessagesSquare, Wallet, IdCard, BarChart3, Globe, Settings as Cog, User, LogOut, RefreshCw, Menu, X, Bell, Fingerprint, Eye, EyeOff, Activity } from 'lucide-react';
import { call, token as saved } from './api';
import { PortalContext, Feedback, Avatar, Badge, toast } from './ui';
import type { Portal as Ctx } from './ui';
import { Overview, Me } from './Home';
import { Jobs, JobDrawer, overdue } from './Jobs';
import { People, Applications } from './People';
import { Projects } from './Projects';
import { Command } from './Command';
import { Schedule } from './Schedule';
import { Team, Departments } from './Team';
import { Payouts, Cards } from './Finance';
import { Clients, ClientHome } from './Inbox';
import { Reports } from './Reports';
import { Website } from './Website';
import { Settings, getTheme, enablePush } from './Settings';

const route = () => { const m = location.hash.match(/^#\/([\w-]+)(?:\/(.*))?$/); return { view: m?.[1] || 'home', id: m?.[2] || '' }; };
const signOut = () => { navigator.serviceWorker?.ready.then(r => r.pushManager.getSubscription()).then(x => x?.unsubscribe()).catch(() => {}); sessionStorage.removeItem('yt'); sessionStorage.removeItem('yrole'); };

function useTheme() {
  const dark = () => { const t = getTheme(); return t === 'system' ? matchMedia('(prefers-color-scheme: dark)').matches : t === 'dark'; };
  const [on, setOn] = useState(dark);
  useEffect(() => { const f = () => setOn(dark()), m = matchMedia('(prefers-color-scheme: dark)'); window.addEventListener('yp-theme', f); m.addEventListener('change', f); return () => { window.removeEventListener('yp-theme', f); m.removeEventListener('change', f); }; }, []);
  return on ? 'yp' : 'yp light';
}

/* ---------- sign in, join, reset ---------- */
function SignIn({ onToken, message }: { onToken: (t: string) => void; message: string }) {
  const hash = location.hash;
  const invite = /^#(client-)?invite=/.test(hash) ? hash.split('=')[1] : '', reset = hash.startsWith('#reset=') ? hash.split('=')[1] : '';
  const client = hash.startsWith('#client-invite=');
  const [forgot, setForgot] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(message);
  const [note, setNote] = useState('');
  const [show, setShow] = useState(false);
  const [terms, setTerms] = useState<any>({});
  const [read, setRead] = useState(false);
  useEffect(() => { if (invite && !client) call('/api/agreement').then(setTerms).catch(e => setError(e.message)); }, []);
  const done = (t: string) => { sessionStorage.setItem('yt', t); history.replaceState(null, '', location.pathname); onToken(t); };
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); const v: any = Object.fromEntries(new FormData(e.currentTarget)); setBusy(true); setError(''); setNote('');
    try {
      if (forgot) { const r = await call('/api/forgot', v); setNote(r.email ? 'If that email has an account, a reset link is on its way.' : 'Email is not set up on the server. Ask your admin to send you a reset link.'); }
      else if (reset) done((await call('/api/reset', { token: reset, password: v.password })).token);
      else if (invite) done((await call('/api/accept', { ...v, invite, version: terms.id, agree: client || !!v.agree })).token);
      else done((await call('/api/login', v)).token);
    } catch (x: any) { setError(x.message); }
    setBusy(false);
  }
  const passkey = async () => { try { done((await call('/api/passkey/login', await startAuthentication({ optionsJSON: await call('/api/passkey/login-options', {}) }))).token); } catch (x: any) { setError(x.message); } };
  const needsTerms = !!invite && !client && !!terms.body;
  return <div className="auth">
    <div className="auth-art"><img src="/yobby.png" alt="" /><h2>Yobby Portal</h2><p>Projects, people and work in one place.</p></div>
    <form className="auth-box" onSubmit={submit}>
      <h1>{forgot ? 'Forgot password' : reset ? 'Set a new password' : invite ? 'Join Yobby' : 'Sign in'}</h1>
      {error && <p className="note warn" role="alert">{error}</p>}{note && <p className="note" role="status">{note}</p>}
      {!invite && !reset && <label>Email<input name="email" type="email" autoComplete="username" required /></label>}
      {!forgot && <label>{invite || reset ? 'Create a password (8+ characters)' : 'Password'}<span className="pass"><input name="password" type={show ? 'text' : 'password'} minLength={invite || reset ? 8 : undefined} autoComplete={invite || reset ? 'new-password' : 'current-password'} required /><button type="button" className="icon" aria-label={show ? 'Hide password' : 'Show password'} onClick={() => setShow(!show)}>{show ? <EyeOff size={15} /> : <Eye size={15} />}</button></span></label>}
      {needsTerms && <><p>Read the work agreement to the end, then sign.</p>
        <div className="terms" tabIndex={0} ref={el => { if (el && el.scrollHeight <= el.clientHeight + 4) setRead(true); }} onScroll={e => { const t = e.currentTarget; if (t.scrollTop + t.clientHeight >= t.scrollHeight - 12) setRead(true); }}>{terms.body}</div>
        <label>Sign with your full name<input name="signature" required minLength={3} disabled={!read} placeholder={read ? 'Your full name' : 'Scroll to the end first'} /></label>
        <label className="inline-label"><input type="checkbox" name="agree" required disabled={!read} />I have read and accept this agreement</label></>}
      {invite && !client && !terms.body && <input type="hidden" name="agree" value="1" />}
      <button disabled={busy}>{busy ? 'Please wait…' : forgot ? 'Send reset link' : reset ? 'Save and sign in' : invite ? (client ? 'Create account' : 'Sign and join') : 'Sign in'}</button>
      {!invite && !reset && <><button type="button" className="link" onClick={() => { setForgot(!forgot); setError(''); setNote(''); }}>{forgot ? 'Back to sign in' : 'Forgot your password?'}</button>
        {!forgot && <button type="button" className="ghost" onClick={passkey}><Fingerprint size={16} />Sign in with fingerprint or face</button>}</>}
      <a href="/" className="muted">← Back to yobbytech.com</a>
    </form>
  </div>;
}

/* ---------- a new agreement version has to be signed before anything else ---------- */
function SignAgreement({ onDone }: { onDone: () => void }) {
  const [terms, setTerms] = useState<any>(null);
  const [read, setRead] = useState(false);
  useEffect(() => { call('/api/agreement').then(setTerms).catch(e => toast(e.message, true)); }, []);
  if (!terms) return <p>Loading the agreement…</p>;
  return <form className="card narrow" onSubmit={async e => { e.preventDefault(); try { await call('/api/agree', { version: terms.id, signature: new FormData(e.currentTarget).get('signature') }); onDone(); } catch (x: any) { toast(x.message, true); } }}>
    <h1>Work agreement</h1><p className="muted">Please read to the end and sign to continue.</p>
    <div className="terms" tabIndex={0} ref={el => { if (el && el.scrollHeight <= el.clientHeight + 4) setRead(true); }} onScroll={e => { const t = e.currentTarget; if (t.scrollTop + t.clientHeight >= t.scrollHeight - 12) setRead(true); }}>{terms.body}</div>
    <label>Sign with your full name<input name="signature" required minLength={3} disabled={!read} placeholder={read ? 'Your full name' : 'Scroll to the end first'} /></label>
    <label className="inline-label"><input type="checkbox" required disabled={!read} />I have read and accept this agreement</label>
    <button disabled={!read}>Sign and continue</button></form>;
}

export function Portal() {
  const theme = useTheme();
  const linked = /^#((client-)?invite|reset)=/.test(location.hash);
  const [token, setToken] = useState(linked ? '' : saved());
  const [d, setD] = useState<any>(null);
  const [error, setError] = useState('');
  const [at, setAt] = useState(0);
  const [now, setNow] = useState(Date.now());
  const [loading, setLoading] = useState(false);
  const [menu, setMenu] = useState(false);
  const [nav, setNav] = useState(route);
  const [askPush, setAskPush] = useState(false);
  const signature = useRef('');

  const load = useCallback(async (quiet = false) => {
    if (!saved()) return;
    if (!quiet) setLoading(true);
    try {
      const x = await call('/api/data', undefined, undefined, quiet);
      sessionStorage.setItem('yrole', x.client ? 'client' : x.me.role);
      const s = JSON.stringify(x);
      if (s !== signature.current) { signature.current = s; setD(x); }   // redraw only when something changed
      setAt(Date.now()); setError('');
    } catch (e: any) { setError(e.message); }
    setLoading(false);
  }, []);

  useEffect(() => { navigator.serviceWorker?.register('/sw.js').catch(() => {}); }, []);
  useEffect(() => {
    const out = () => { signOut(); signature.current = ''; setToken(''); setD(null); setError('Your session ended. Please sign in again.'); };
    const moved = () => { setNav(route()); setMenu(false); };
    window.addEventListener('yp-signed-out', out); window.addEventListener('hashchange', moved);
    return () => { window.removeEventListener('yp-signed-out', out); window.removeEventListener('hashchange', moved); };
  }, []);
  useEffect(() => {
    if (!token) return;
    load();
    const tick = () => { if (document.visibilityState === 'visible') load(true); };
    const t = setInterval(tick, 30000), c = setInterval(() => setNow(Date.now()), 10000);
    document.addEventListener('visibilitychange', tick); window.addEventListener('online', tick);
    enablePush(false).catch(() => {});
    if ('Notification' in window && Notification.permission === 'default' && !localStorage.getItem('yp-push-later')) setAskPush(true);
    return () => { clearInterval(t); clearInterval(c); document.removeEventListener('visibilitychange', tick); window.removeEventListener('online', tick); };
  }, [token, load]);
  useEffect(() => { window.scrollTo(0, 0); }, [nav.view]);

  const go = useCallback((view: string, id: string | number = '') => { location.hash = `#/${view}${id !== '' ? '/' + id : ''}`; }, []);
  const ctx = useMemo<Ctx | null>(() => !d || d.client ? null : {
    d, load: () => load(), admin: d.me.role === 'admin', me: d.me, go, view: nav.view, id: nav.id,
    who: (id: number) => d.names[id],
    run: async (fn, done) => { try { await fn(); await load(true); if (done) toast(done); return true; } catch (e: any) { toast(e.message, true); await load(true); return false; } },
  }, [d, nav, go, load]);

  const leave = () => { signOut(); signature.current = ''; setToken(''); setD(null); setError(''); history.replaceState(null, '', location.pathname); };
  if (!token) return <main className={theme}><SignIn message={error} onToken={t => { setError(''); setToken(t); }} /><Feedback /></main>;
  if (!d) return <main className={theme}><div className="shell-load" aria-busy="true">{error ? <div className="card narrow"><p className="note warn">{error}</p><div className="actions"><button onClick={() => load()}>Try again</button><button className="ghost" onClick={leave}>Sign out</button></div></div>
    : <><aside className="skeleton" /><div><div className="skeleton line-s" /><div className="skeleton block-s" /><div className="skeleton block-s" /><p>Loading your workspace…</p></div></>}</div><Feedback /></main>;

  const ago = Math.max(0, Math.round((now - at) / 1000));
  const updated = <button type="button" className="ghost refresh" onClick={() => load()} title="Reload"><RefreshCw size={14} className={loading ? 'spin' : ''} /><span>{loading ? 'Loading…' : error ? 'Offline. Retry' : ago < 15 ? 'Up to date' : `Updated ${ago < 60 ? ago + 's' : Math.round(ago / 60) + ' min'} ago`}</span></button>;
  if (d.client) return <main className={theme}><div className="client"><header className="topbar"><b>Hi, {d.me.name}</b><span className="row">{updated}<button className="ghost" onClick={leave}><LogOut size={15} />Sign out</button></span></header><ClientHome d={d} reload={() => load()} /></div><Feedback /></main>;

  const me = d.me, admin = me.role === 'admin';
  const mustSign = me.role === 'worker' && d.agreementVersion && me.agreed !== d.agreementVersion;
  const mine = d.jobs.filter((j: any) => j.uid === me.id);
  const count = {
    jobs: admin ? d.jobs.filter((j: any) => j.status === 'submitted').length : mine.filter((j: any) => j.status === 'assigned' || overdue(j, d.today)).length + d.open.length,
    schedule: new Set(d.events.filter((e: any) => e.start.slice(0, 10) === d.today && (admin || !e.uid || e.uid === me.id)).map((e: any) => e.grp || e.id)).size,
    team: d.board.filter((x: any) => x.kind === 'ticket' && !x.parent && x.status === 'open' && x.uid !== me.id).length,
    departments: me.lead ? d.jobs.filter((j: any) => j.status === 'submitted' && j.uid !== me.id && !j.lead_ok).length : 0,
    people: admin ? d.applications.length : 0,
    clients: admin ? d.enquiries.filter((e: any) => !e.done).length + d.reviews.filter((r: any) => !r.approved).length : 0,
    payouts: admin ? new Set(d.jobs.filter((j: any) => j.status === 'approved' && j.pay > 0).map((j: any) => j.uid)).size : 0,
    reports: admin ? d.posts.filter((p: any) => !p.job && p.status !== 'reviewed' && p.uid !== me.id).length : 0,
  } as Record<string, number>;
  type Item = [string, string, typeof Users];
  const groups: [string, Item[]][] = [
    ['Work', [['home', 'Overview', LayoutDashboard], ['jobs', 'Jobs', Briefcase], ['projects', 'Projects', FolderKanban], ['command', 'Command Center', Activity], ['schedule', 'Schedule', CalendarDays]]],
    ['People', [...(admin ? [['people', 'People', UserCog] as Item] : []), ...(!admin && d.applications ? [['applications', 'Applications', FileUser] as Item] : []), ['team', 'Team', Users], ['departments', admin ? 'Departments' : 'My department', Building2]]],
    ...(admin ? [['Business', [['clients', 'Clients and feedback', MessagesSquare], ['payouts', 'Payouts', Wallet], ['cards', 'Staff cards', IdCard], ['website', 'Website', Globe]]] as [string, Item[]]] : []),
    ['Account', [['reports', 'Reports', BarChart3], ...(admin ? [] : [['me', 'My profile', User] as Item]), ['settings', 'Settings', Cog]]],
  ];
  const allowed = groups.flatMap(g => g[1].map(x => x[0]));
  const view = allowed.includes(nav.view) ? nav.view : 'home';
  const Page = ({ home: Overview, jobs: Jobs, projects: Projects, command: Command, schedule: Schedule, people: People, applications: Applications, team: Team, departments: Departments, clients: Clients, payouts: Payouts, cards: Cards, website: Website, reports: Reports, me: Me, settings: Settings } as Record<string, () => any>)[view];
  const Badges = ({ k }: { k: string }) => count[k] ? <em aria-label={`${count[k]} waiting`}>{count[k] > 99 ? '99+' : count[k]}</em> : null;
  const bottom: Item[] = [['home', 'Home', LayoutDashboard], ['jobs', 'Jobs', Briefcase], ['projects', 'Projects', FolderKanban], ['schedule', 'Schedule', CalendarDays]];
  const total = allowed.filter(k => !bottom.some(b => b[0] === k)).reduce((n, k) => n + (count[k] || 0), 0);

  return <main className={theme}>
    <PortalContext.Provider value={ctx!}>
      <div className="shell">
        <aside className={menu ? 'open' : ''}>
          <div className="brand"><img src="/yobby.png" alt="" /><b>Yobby</b><button type="button" className="icon only-mobile" aria-label="Close menu" onClick={() => setMenu(false)}><X size={18} /></button></div>
          <nav aria-label="Portal">{groups.map(([g, items]) => <div key={g}><small>{g}</small>{items.map(([k, label, Icon]) => <a key={k} href={`#/${k}`} aria-current={view === k ? 'page' : undefined}><Icon size={17} /><span>{label}</span><Badges k={k} /></a>)}</div>)}</nav>
          <div className="who-am-i"><Avatar u={me} size={36} /><div><b>{me.name}</b><small>{admin ? 'Administrator' : me.lead ? `${me.dept} lead` : me.title || 'Team member'}</small></div><button type="button" className="icon" aria-label="Sign out" title="Sign out" onClick={leave}><LogOut size={16} /></button></div>
        </aside>
        {menu && <div className="scrim" onClick={() => setMenu(false)} />}
        <div className="content">
          <header className="topbar"><button type="button" className="icon only-mobile" aria-label="Open menu" onClick={() => setMenu(true)}><Menu size={20} /></button>
            <span className="row wrap">{!admin && <>{me.lead ? <Badge text="Team lead" tone="amber" /> : <Badge text="Team member" />}</>}</span>
            <span className="row">{updated}<a className="btn ghost site" href="/"><Globe size={14} /><span>Website</span></a></span></header>
          {askPush && <div className="note push"><Bell size={16} /><span>Turn on notifications to hear about jobs, reviews and meetings.</span><button onClick={async () => { try { await enablePush(true); toast('Notifications are on'); } catch (e: any) { toast(e.message, true); } setAskPush(false); }}>Turn on</button><button className="ghost" onClick={() => { localStorage.setItem('yp-push-later', '1'); setAskPush(false); }}>Not now</button></div>}
          {error && <div className="note warn" role="alert">{error}. Showing the last loaded information.</div>}
          {mustSign ? <SignAgreement onDone={() => load()} /> : <div className="page" key={view}><Page /></div>}
          {!mustSign && nav.view === 'jobs' && nav.id && <JobDrawer key={nav.id} id={+nav.id} onClose={() => go('jobs')} />}
        </div>
        <nav className="bottom" aria-label="Quick links">{bottom.map(([k, label, Icon]) => <a key={k} href={`#/${k}`} aria-current={view === k ? 'page' : undefined}><Icon size={19} /><span>{label}</span><Badges k={k} /></a>)}<button type="button" onClick={() => setMenu(true)}><Menu size={19} /><span>More</span>{total > 0 && <em>{total}</em>}</button></nav>
      </div>
    </PortalContext.Provider>
    <Feedback />
  </main>;
}
