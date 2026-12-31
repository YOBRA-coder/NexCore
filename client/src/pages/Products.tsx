import { useState } from "react";
import { PCard } from "../components/PCard";
import { PROJECTS, SERVICES } from "../utils/data";
import { SEO } from "../components/SEO";
import "./site.css";
import { Link } from "react-router-dom";

// Best matching service for a product's category.
const serviceFor = (category = "") => [[/android/i, "Android"], [/forex|crypto|trading|asset/i, "Trading"], [/\bai\b|ml/i, "AI &"], [/web|saas/i, "Web"]]
  .find(([re]) => (re as RegExp).test(category))?.[1] as string | undefined;

export function Products() {
  const [cat, setCat] = useState("All");
  const cats = ["All", ...new Set(PROJECTS.map(p => p.category).filter(Boolean))];
  return <main className="ys">
    <SEO title="Products" description="Products and platforms built by Yobby Technologies." path="/products" />
    <h1>Things we have built.</h1>
    <div>{cats.map(c => <button key={c} className={c === cat ? "" : "ghost"} aria-pressed={c === cat} onClick={() => setCat(c)}>{c}</button>)}</div>
    <div className="grid" style={{ marginTop: 28 }}>{PROJECTS.filter(p => cat === "All" || p.category === cat).map(p => <div key={p.id} className="reveal"><PCard project={p} onPreview={() => window.open(p.image, "_blank", "noopener")} />
      <Link className="btn ghost" to={`/products/${p.id}`}>Details</Link>
      <Link className="btn ghost" to="/contact" state={{ service: SERVICES.find(s => serviceFor(p.category) && s.title.startsWith(serviceFor(p.category)!))?.title, message: `I would like something like ${p.name}.` }}>Request something like this</Link></div>)}</div>
  </main>;
}
