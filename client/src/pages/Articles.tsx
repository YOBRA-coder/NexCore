import { useState } from "react";
import { Link } from "react-router-dom";
import { ARTICLES } from "../utils/data";
import { SEO } from "../components/SEO";
import "./site.css";

export function Articles() {
  const [cat, setCat] = useState("All");
  const [find, setFind] = useState("");
  const cats = ["All", ...new Set(ARTICLES.map(a => a.category).filter(Boolean))];
  const list = ARTICLES.filter(a => (cat === "All" || a.category === cat) && `${a.title} ${a.excerpt}`.toLowerCase().includes(find.toLowerCase()));
  return <main className="ys">
    <SEO title="Articles" description="Engineering and product writing from Yobby Technologies." path="/articles" />
    <h1>Writing from our workbench.</h1>
    <input type="search" placeholder="Search articles" aria-label="Search articles" value={find} onChange={e => setFind(e.target.value)} style={{ maxWidth: 420 }} />
    <div>{cats.map(c => <button key={c} className={c === cat ? "" : "ghost"} aria-pressed={c === cat} onClick={() => setCat(c)}>{c}</button>)}</div>
    <div className="grid" style={{ marginTop: 28 }}>{list.map(a => { const img = a.image || a.images?.fallback; return <Link key={a.id} to={`/articles/${a.id}`} className="card reveal">
      <div className="shot"><span>{a.title.slice(0, 1)}</span>{img && <img src={img} alt="" loading="lazy" onError={e => e.currentTarget.remove()} />}</div>
      <h3>{a.title}</h3><p>{a.excerpt}</p><p style={{ fontSize: 13, marginTop: 10 }}>{[a.category, a.date, a.readTime].filter(Boolean).join(" · ")}</p>
    </Link>; })}</div>
    {!list.length && <p>No articles match your search.</p>}
  </main>;
}
