// People, partners and client feedback shown on the public website.
import { useEffect, useState } from "react";
import { PARTNERS } from "../utils/data";
const API = import.meta.env.VITE_API_URL || "http://localhost:4000";

export const People = ({ list }: { list: any[] }) => <div className="grid">{list.map(m => <article key={m.id} className="card person-card">
  {m.image ? <img src={m.image} alt={m.name} loading="lazy" /> : <span className="initial" aria-hidden="true">{String(m.name).slice(0, 1)}</span>}
  <h3>{m.name}</h3>{m.founder && <span className="tag">Founder</span>}<p className="role">{m.role}</p>{m.bio && <p>{m.bio}</p>}
  {/^https?:\/\//.test(m.link || "") && <a href={m.link} target="_blank" rel="noreferrer">Profile →</a>}
</article>)}</div>;

export const Partners = () => <div className="grid partners">{PARTNERS.map(p => {
  const body = <>{p.image && <img src={p.image} alt="" loading="lazy" />}<h3>{p.name}</h3>{p.about && <p>{p.about}</p>}</>;
  return /^https?:\/\//.test(p.url || "") ? <a key={p.id} className="card" href={p.url} target="_blank" rel="noreferrer">{body}</a> : <div key={p.id} className="card">{body}</div>;
})}</div>;

export function FeedbackForm() {
  const [stars, setStars] = useState(0);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  async function send(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); const form = e.currentTarget;
    if (!stars) return setNote("Choose a star rating first.");
    setBusy(true); setNote("Sending…");
    const r = await fetch(API + "/api/feedback", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...Object.fromEntries(new FormData(form)), stars }) }).catch(() => null);
    setBusy(false);
    if (r?.ok) { form.reset(); setStars(0); setNote("Thank you. It appears here after we review it."); }
    else setNote((await r?.json().catch(() => null))?.error || "That did not send. Please try again later.");
  }
  return <form onSubmit={send} className="form">
    <div className="rate" role="radiogroup" aria-label="Your rating">{[1, 2, 3, 4, 5].map(n => <button type="button" role="radio" aria-checked={n === stars} aria-label={`${n} star${n > 1 ? "s" : ""}`} key={n} className={n <= stars ? "on" : ""} onClick={() => setStars(n)}>★</button>)}</div>
    <input name="name" placeholder="Your name" aria-label="Your name" required maxLength={60} />
    <input name="company" placeholder="Company or project (optional)" aria-label="Company or project" maxLength={60} />
    <textarea name="body" placeholder="Your testimonial (shown publicly with your name)" aria-label="Your testimonial" required maxLength={600} rows={4} />
    <button disabled={busy}>Send feedback</button><p role="status">{note}</p></form>;
}

export function Reviews() {
  const [list, setList] = useState<any[]>([]);
  const [open, setOpen] = useState(false);
  useEffect(() => { fetch(API + "/api/reviews").then(r => r.json()).then(setList).catch(() => {}); }, []);
  const avg = list.reduce((n, r) => n + r.stars, 0) / (list.length || 1);
  return <section className="reviews">
    <h2>What clients say</h2>
    {list.length > 0 ? <><p><span className="stars">★</span> {avg.toFixed(1)} out of 5 from {list.length} review{list.length > 1 ? "s" : ""}</p>
      <div className="grid">{list.map((r, k) => <figure key={k} className="card"><p className="stars" aria-label={`${r.stars} out of 5`}>{"★".repeat(r.stars)}</p><p>“{r.body}”</p><h3>{r.name}</h3>{r.company && <p>{r.company}</p>}</figure>)}</div></>
      : <p>Worked with us? Tell others how it went.</p>}
    {open ? <FeedbackForm /> : <button className="ghost" onClick={() => setOpen(true)}>Leave feedback</button>}
  </section>;
}
