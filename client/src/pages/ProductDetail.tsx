import { Link, useParams } from "react-router-dom";
import { PROJECTS } from "../utils/data";
import { SEO } from "../components/SEO";
import "./site.css";

export function ProductDetail() {
  const { id } = useParams();
  const p = PROJECTS.find(x => x.id === id);
  if (!p) return <main className="ys"><h1>Product not found.</h1><Link className="btn" to="/products">All products</Link></main>;
  return <main className="ys">
    <SEO title={p.name} description={p.tagline || p.description} path={`/products/${p.id}`} />
    <h1>{p.name}</h1><p>{p.tagline}</p>
    {p.image && <img src={p.image} alt={p.name} style={{ width: "100%", borderRadius: 14, marginTop: 20 }} />}
    <h2>About it</h2><p>{p.description}</p>
    <div className="grid" style={{ marginTop: 20 }}>{(p.stats || []).map(x => <div key={x.label} className="card"><h3>{x.value}</h3><p>{x.label}</p></div>)}</div>
    <div className="chips" style={{ marginTop: 20 }}>{[p.category, p.status, ...(p.tags || [])].filter(Boolean).map(t => <span key={t}>{t}</span>)}</div>
    {p.url && <a className="btn" href={p.url} target="_blank" rel="noreferrer">Visit</a>}
    <Link className="btn ghost" to="/contact" state={{ message: `I would like something like ${p.name}.` }}>Request something like this</Link>
  </main>;
}
