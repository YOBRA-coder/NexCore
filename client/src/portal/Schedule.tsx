import { useState } from 'react';
import { ChevronLeft, ChevronRight, Plus, Download, Video, Trash2, Pencil, Briefcase, FolderKanban } from 'lucide-react';
import { call, download } from './api';
import { usePortal, Head, Badge, Modal, Tabs, Pick, ActionForm, ask } from './ui';
import { overdue } from './Jobs';

const pad = (n: number) => String(n).padStart(2, '0');
const key = (x: Date) => `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}`;
type Item = { date: string; kind: string; title: string; sub: string; event?: any; go?: [string, number]; late?: boolean };

function useItems(filter: string): Item[] {
  const { d, who, me } = usePortal();
  const mine = filter === 'mine';
  const out: Item[] = [];
  // one line per meeting, however many people are on it
  const grouped = new Map<string, any>();
  for (const e of d.events) {
    if (mine && e.uid && e.uid !== me.id) continue;
    const k = e.grp ? e.grp + e.start : 'e' + e.id;
    const g = grouped.get(k) || { ...e, names: [] }; g.names.push(e.uid ? who(e.uid) : 'Everyone'); grouped.set(k, g);
  }
  for (const e of grouped.values()) {
    let x = new Date(e.start.slice(0, 10) + 'T12:00'); const last = e.end.slice(0, 10);
    for (let i = 0; i < 31 && key(x) <= last; i++, x.setDate(x.getDate() + 1))
      out.push({ date: key(x), kind: e.kind, title: e.title, sub: `${e.start.slice(11)}–${e.end.slice(11)} · ${e.names.join(', ')}${e.project ? ' · ' + e.project : ''}`, event: e });
  }
  for (const j of d.jobs) if (j.uid && !(mine && j.uid !== me.id))
    out.push({ date: j.due, kind: 'job due', title: j.title, sub: `${who(j.uid)} · ${j.status}`, go: ['jobs', j.id], late: overdue(j, d.today) });
  for (const p of d.projects) if (p.due && p.status !== 'archived' && !(mine && !p.mine))
    out.push({ date: p.due, kind: 'project deadline', title: p.name, sub: p.status, go: ['projects', p.id], late: p.due < d.today && !['done', 'live'].includes(p.status) });
  return out.sort((a, b) => (a.date + a.sub).localeCompare(b.date + b.sub));
}

function EventForm({ date, event, onClose }: { date: string; event?: any; onClose: () => void }) {
  const { d, admin } = usePortal();
  const [kind, setKind] = useState<string>(event?.kind || (admin ? 'meeting' : 'unavailable'));
  const workers = d.users.filter((u: any) => u.role === 'worker');
  return <Modal title={event ? 'Edit entry' : admin ? 'Add to the schedule' : 'When are you unavailable?'} onClose={onClose}>
    <ActionForm reset={false} done="Saved" onSubmit={async (v, fd) => {
      if (event) await call('/api/events/update', { ...v, id: event.id, series: fd.has('series') });
      else await call('/api/events', { ...v, uids: fd.getAll('uids') });
      onClose();
    }}>
      {admin && !event && <label>Type<select name="kind" value={kind} onChange={e => setKind(e.target.value)}><option value="meeting">Meeting</option><option value="shift">Shift (roster)</option><option value="activity">Activity (trip, training, lunch)</option><option value="deadline">Milestone or deadline</option></select></label>}
      <label>{admin ? 'Title' : 'Reason (optional)'}<input name="title" defaultValue={event?.title} required={admin} /></label>
      <div className="grid2"><label>Starts<input name="start" type="datetime-local" required defaultValue={event?.start || date + 'T09:00'} /></label><label>Ends<input name="end" type="datetime-local" required defaultValue={event?.end || date + 'T10:00'} /></label></div>
      {admin && <>
        {!event && <><Pick name="uids" label={kind === 'shift' ? 'Who is on this shift (choose one or more)' : 'Who (leave empty for everyone)'} options={workers.map((u: any) => ({ id: u.id, label: u.name }))} />
          <label>Repeat weekly for (weeks)<input name="weeks" type="number" min="1" max="12" defaultValue="1" /></label></>}
        <div className="grid2"><label>Project<select name="project" defaultValue={event?.project}><option value="">None</option>{d.projects.map((p: any) => <option key={p.id}>{p.name}</option>)}</select></label>
          <label>Meeting link<input name="url" type="url" placeholder="https://meet…" defaultValue={event?.url} /></label></div>
        <label>Notes or agenda<textarea name="notes" rows={3} defaultValue={event?.notes} /></label>
        {event?.grp && <label className="inline-label"><input type="checkbox" name="series" /> Apply the title, link and notes to the whole group</label>}
      </>}
      <div className="actions end"><button type="button" className="ghost" onClick={onClose}>Cancel</button><button>Save</button></div>
    </ActionForm>
  </Modal>;
}

const ics = (e: any) => {
  const utc = (t: string) => new Date(t + '+03:00').toISOString().replace(/[-:]|\.\d{3}/g, '');
  download(new Blob([['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Yobby//Portal//EN', 'BEGIN:VEVENT', `UID:event-${e.id}@yobbytech.com`, `DTSTAMP:${utc(e.start)}`, `DTSTART:${utc(e.start)}`, `DTEND:${utc(e.end)}`, `SUMMARY:${e.title.replace(/[\\;,]/g, ' ')}`,
    'BEGIN:VALARM', 'TRIGGER:-PT30M', 'ACTION:DISPLAY', 'DESCRIPTION:Reminder', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n')], { type: 'text/calendar' }), 'yobby-event.ics');
};

export function Schedule() {
  const { d, me, admin, run, go, id } = usePortal();
  const start = /^\d{4}-\d{2}-\d{2}$/.test(id) ? id : d.today;
  const [sel, setSel] = useState<string>(start);
  const [month, setMonth] = useState(() => new Date(start.slice(0, 7) + '-01T12:00'));
  const [filter, setFilter] = useState(admin ? 'all' : 'mine');
  const [view, setView] = useState('month');
  const [add, setAdd] = useState<any>(null);
  const items = useItems(filter);
  const first = new Date(month); first.setDate(1 - (first.getDay() + 6) % 7);
  const cells = Array.from({ length: 42 }, (_, i) => { const x = new Date(first); x.setDate(x.getDate() + i); return x; });
  const move = (n: number) => { const x = new Date(month); x.setMonth(x.getMonth() + n); setMonth(x); };
  const removeEvent = async (e: any) => {
    if (!await ask('Remove from the schedule?', e.title, 'Remove', true)) return;
    const series = e.grp && admin ? await ask('Remove the whole group?', 'Other people and weeks created together with it. Choose Cancel to remove only this one.', 'Remove all', true) : false;
    run(() => call('/api/events/delete', { id: e.id, series }), 'Removed');
  };
  const row = (x: Item, i: number) => <div className={'agenda ' + x.kind.split(' ')[0]} key={i}>
    <div><div className="row wrap"><Badge text={x.kind} tone={x.late ? 'red' : x.kind === 'job due' ? 'amber' : x.kind === 'project deadline' ? 'purple' : x.kind === 'unavailable' ? 'grey' : 'blue'} /><b>{x.title}</b>{x.late && <Badge text="overdue" />}</div>
      <small className="muted">{x.sub}</small>{x.event?.notes && <p className="pre">{x.event.notes}</p>}</div>
    <div className="row wrap">
      {x.go && <button className="ghost" onClick={() => go(x.go![0], x.go![1])}>{x.go[0] === 'jobs' ? <Briefcase size={14} /> : <FolderKanban size={14} />}Open</button>}
      {x.event?.url && <a className="btn" href={x.event.url} target="_blank" rel="noreferrer"><Video size={14} />Join</a>}
      {x.event && <button className="icon" aria-label="Add to my calendar" title="Add to my calendar" onClick={() => ics(x.event)}><Download size={14} /></button>}
      {x.event && admin && <button className="icon" aria-label="Edit" onClick={() => setAdd(x.event)}><Pencil size={14} /></button>}
      {x.event && (admin || x.event.kind === 'unavailable' && x.event.uid === me.id) && <button className="icon" aria-label="Remove" onClick={() => removeEvent(x.event)}><Trash2 size={14} /></button>}
    </div>
  </div>;
  const upcoming = items.filter(x => x.date >= d.today || x.late && !x.event);
  const dates = [...new Set(upcoming.map(x => x.date))].slice(0, 40);
  return <>
    <Head title="Schedule" sub="Meetings, shifts, job deadlines and project milestones in one place. Times are Nairobi time."><button onClick={() => setAdd(true)}><Plus size={16} />{admin ? 'Add' : 'I am unavailable'}</button></Head>
    <div className="toolbar"><Tabs value={view} onChange={setView} items={[['month', 'Calendar'], ['plan', 'Plan (what is coming)']]} />
      <Tabs value={filter} onChange={setFilter} items={[['mine', 'Mine'], ['all', admin ? 'Everyone' : 'Everything I can see']]} /></div>
    {view === 'month' ? <div className="calendar-wrap">
      <div className="card">
        <div className="row between"><button className="icon" aria-label="Previous month" onClick={() => move(-1)}><ChevronLeft size={16} /></button><h3>{month.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })}</h3>
          <span className="row"><button className="ghost" onClick={() => { setMonth(new Date(d.today.slice(0, 7) + '-01T12:00')); setSel(d.today); }}>Today</button><button className="icon" aria-label="Next month" onClick={() => move(1)}><ChevronRight size={16} /></button></span></div>
        <div className="calendar">{['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(x => <b key={x}>{x}</b>)}
          {cells.map(c => { const k = key(c), list = items.filter(x => x.date === k); return <button type="button" key={k} onClick={() => setSel(k)} aria-pressed={k === sel} aria-label={`${k}, ${list.length} entries`}
            className={[c.getMonth() !== month.getMonth() ? 'out' : '', k === d.today ? 'today' : ''].join(' ')}>
            <span>{c.getDate()}</span>{list.slice(0, 3).map((x, i) => <i key={i} className={x.late ? 'late' : x.kind.split(' ')[0]}>{x.title}</i>)}{list.length > 3 && <small>+{list.length - 3}</small>}</button>; })}</div>
      </div>
      <div className="card"><div className="row between"><h3>{new Date(sel + 'T12:00').toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}</h3></div>
        {items.filter(x => x.date === sel).map(row)}{!items.some(x => x.date === sel) && <p className="muted">Nothing planned.</p>}</div>
    </div> : <div>{dates.map(date => <div className="card" key={date}><h3>{new Date(date + 'T12:00').toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}{date === d.today && <> <Badge text="today" tone="blue" /></>}</h3>{upcoming.filter(x => x.date === date).map(row)}</div>)}
      {!dates.length && <p className="muted">Nothing coming up.</p>}</div>}
    {add && <EventForm date={sel} event={add === true ? undefined : add} onClose={() => setAdd(null)} />}
  </>;
}
