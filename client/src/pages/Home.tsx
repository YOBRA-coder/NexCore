import { Link } from "react-router-dom";
import { PROJECTS, SERVICES, ARTICLES, STACK } from "../utils/data";
import { PromoBanner } from "../components/PromoBanner";
import { SEO } from "../components/SEO";
import "./site.css";
import { useEffect, useState } from "react";
import { T } from "../utils/text";

// Preview a style with ?hero=camo, ?hero=morph or ?hero=wipe. The saved choice is in Settings.
const SHADES = ["#081b4b", "#0f2f7a", "#1d55c4", "#2f6fe4", "#123a8f"];
function Offer() {
  const [next, setNext] = useState(0);
  const [shown, setShown] = useState(0);
  const [hold, setHold] = useState(false);
  const n = SERVICES.length || 1;
  const style = new URLSearchParams(location.search).get("hero") || T.hero_style || "camo";
  useEffect(() => { if (hold) return; const t = setInterval(() => setNext(x => x + 1), 4500); return () => clearInterval(t); }, [hold, next]);
  // the words swap halfway through, while the transition hides them
  useEffect(() => { const t = setTimeout(() => setShown(next), 620); return () => clearTimeout(t); }, [next]);
  const s: any = SERVICES[shown % n];
  if (!s) return null;
  return <div className="deck" onMouseEnter={() => setHold(true)} onMouseLeave={() => setHold(false)}>
    <Link to="/services" className={"stage " + style}>
      <div className="copy" key={style === "morph" ? next : "copy"}><b className="ico">{s.icon || "✦"}</b><small>What we offer</small><h3>{s.title}</h3><p>{s.subtitle}</p></div>
      {next > 0 && style === "camo" && <div className="tiles" key={next} aria-hidden="true">{Array.from({ length: 72 }, (_, k) => <i key={k} style={{ background: SHADES[(k * 7 + next) % 5], animationDelay: `${((k * 37 + next * 11) % 72) / 240}s`, animationDuration: "1s" }} />)}</div>}
      {next > 0 && style === "wipe" && <div className="sheet" key={next} aria-hidden="true" />}
    </Link>
    <div className="dots">{SERVICES.map((x, k) => <button key={x.title} aria-label={x.title} aria-current={k === next % n} onClick={() => setNext(k)} />)}</div>
  </div>;
}

const Shot = ({ src, label }: { src?: string; label: string }) => <div className="shot"><span>{label.slice(0, 1)}</span>{src && <img src={src} alt="" loading="lazy" onError={e => e.currentTarget.remove()} />}</div>;
const More = ({ to, title }: { to: string; title: string }) => <div className="head"><h2>{title}</h2><Link to={to}>View all →</Link></div>;

function Feedback() {
  const [note, setNote] = useState("");
  async function send(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); const form = e.currentTarget;
    const r = await fetch((import.meta.env.VITE_API_URL || "http://localhost:4000") + "/api/feedback", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(Object.fromEntries(new FormData(form))) }).catch(() => null);
    if (r?.ok) { form.reset(); setNote("Thank you. It appears after we review it."); } else setNote("That did not send. Please try again later.");
  }
  return <details className="card" style={{ marginTop: 24 }}><summary>Worked with us? Leave feedback</summary>
    <form onSubmit={send} className="form"><input name="name" placeholder="Your name" aria-label="Your name" required maxLength={60} />
      <select name="stars" aria-label="Rating">{[5, 4, 3, 2, 1].map(n => <option key={n} value={n}>{"★".repeat(n)}</option>)}</select>
      <textarea name="body" placeholder="Your feedback (shown publicly with your name)" aria-label="Your feedback" required maxLength={600} rows={4} />
      <button>Send feedback</button><p role="status">{note}</p></form></details>;
}

export function Home() {
  const [reviews, setReviews] = useState<any[]>([]);
  useEffect(() => { fetch((import.meta.env.VITE_API_URL || "http://localhost:4000") + "/api/reviews").then(r => r.json()).then(setReviews).catch(() => {}); }, []);
  return <>
    <SEO title="Yobby Technologies | Web Apps & Fintech Development" description="Yobby Technologies builds premium web applications, M-Pesa integration, fintech platforms and digital solutions for businesses in Kenya and Africa." path="/" />
    {T.promo_show !== "no" && <PromoBanner />}
    <main className="ys" style={{ paddingTop: 40 }}>
      <section className="hero">
        <div className="rise">
          <h1>{T.headline}</h1>
          <p>{T.intro}</p>
          <Link className="btn" to="/contact">Get a quote</Link><Link className="btn ghost" to="/products">See our work</Link>
        </div>
        <Offer />
      </section>
      <More to="/products" title="Selected work" />
      <div className="grid">{PROJECTS.slice(0, 6).map(p => <Link key={p.id} to={`/products/${p.id}`} className="card reveal"><Shot src={p.image} label={p.name} /><h3>{p.name}</h3><p>{p.tagline}</p></Link>)}</div>
      <More to="/services" title="What we do" />
      <div className="grid">{SERVICES.slice(0, 6).map(s => <Link key={s.title} to="/services" className="card reveal"><b className="ico">{(s as any).icon || "✦"}</b><h3>{s.title}</h3><p>{s.subtitle}</p></Link>)}</div>
      <h2>How a project runs</h2>
      <div className="grid">{[["1. Scope", "We agree what you need, the cost and the timeline."], ["2. Build", "You follow progress and share feedback as we go."], ["3. Launch", "We ship, hand over and support what we built."]].map(([t, d]) => <div key={t} className="card reveal"><h3>{t}</h3><p>{d}</p></div>)}</div>
      <More to="/articles" title="Latest writing" />
      <div className="grid">{ARTICLES.slice(0, 3).map(a => <Link key={a.id} to={`/articles/${a.id}`} className="card reveal"><Shot src={a.image || a.images?.fallback} label={a.title} /><h3>{a.title}</h3><p>{a.excerpt}</p></Link>)}</div>
      <h2>Our stack</h2>
      <div className="marquee"><div className="chips">{[...STACK, ...STACK].map((x, i) => <span key={i} aria-hidden={i >= STACK.length}>{x}</span>)}</div></div>
      {T.reviews_show !== "no" && reviews.length > 0 && <><h2>What clients say</h2><div className="grid">{reviews.map((r, k) => <figure key={k} className="card reveal"><p className="stars" aria-label={`${r.stars} out of 5`}>{"★".repeat(r.stars)}</p><p>“{r.body}”</p><h3>{r.name}</h3></figure>)}</div></>}
      {T.reviews_show !== "no" && <Feedback />}
      <section className="card cta reveal"><h2>Have a project in mind?</h2><Link className="btn" to="/contact">Start the conversation</Link></section>
    </main>
  </>;
}
