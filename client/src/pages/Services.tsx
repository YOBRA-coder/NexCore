import { Link } from "react-router-dom";
import { SERVICES } from "../utils/data";
import { SEO } from "../components/SEO";
import "./site.css";

export function Services() {
  return <main className="ys">
    <SEO title="Services" description="Web development, mobile apps, M-Pesa & fintech integration, AI/ML, trading bots, and design services from Yobby Technologies." path="/services" />
    <h1>Services</h1>
    <p>Choose what you need. We will scope it with you and send a quote.</p>
    <div className="grid" style={{ marginTop: 32 }}>{SERVICES.map(s => <article key={s.title} className="card">
      <h3>{s.title}</h3><p>{s.description}</p><ul>{s.features.map(f => <li key={f}>{f}</li>)}</ul>
      <p style={{ marginTop: 12 }}><b>{s.price}</b></p><Link className="btn" to="/contact" state={{ service: s.title }}>Request a quote</Link>
    </article>)}</div>
  </main>;
}
