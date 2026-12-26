import { useState } from "react";
import { Link } from "react-router-dom";
import { JOBS } from "../utils/data";
import type { Job } from "../utils/Shared";
import { JobApplyForm } from "../components/JobApplyForm";
import { SEO, SITE_URL } from "../components/SEO";
import "./site.css";

export const GENERAL_JOB: Job = {
  id: "general",
  title: "General Application",
  department: "Open",
  type: "Any",
  location: "Remote",
  level: "Any",
  accent: "#4c8dff",
  icon: "✨",
  posted: "",
  description: "We're always open to hearing from strong engineers, designers, and traders — even without a listed role open.",
  responsibilities: [],
  requirements: [],
};

export function Careers() {
  const [dept, setDept] = useState("All");
  const [apply, setApply] = useState(false);
  const depts = ["All", ...new Set(JOBS.map(j => j.department).filter(Boolean))];
  const list = JOBS.filter(j => dept === "All" || j.department === dept);
  return <main className="ys">
    <SEO title="Careers" description="Open engineering, design, and trading roles at Yobby Technologies — a remote-friendly digital studio building web, mobile, fintech and AI products." path="/careers"
      jsonLd={{ "@context": "https://schema.org", "@type": "ItemList", itemListElement: JOBS.map((j, i) => ({ "@type": "ListItem", position: i + 1, name: j.title, url: `${SITE_URL}/careers/${j.id}` })) }} />
    <h1>Build with us, from anywhere.</h1>
    <p>Apply for a role. If selected, you get an email invite to our portal, where you take on work and track your earnings.</p>
    <div>{depts.map(d => <button key={d} className={d === dept ? "" : "ghost"} aria-pressed={d === dept} onClick={() => setDept(d)}>{d}</button>)}</div>
    <div className="grid" style={{ marginTop: 28 }}>{list.map(j => <Link key={j.id} to={`/careers/${j.id}`} className="card"><h3>{j.title}</h3><p>{[j.department, j.type, j.location, j.level].filter(Boolean).join(" · ")}</p></Link>)}</div>
    {!list.length && <p>No open roles right now.</p>}
    <h2>Don’t see your role?</h2>
    <button onClick={() => setApply(true)}>Send a general application</button>
    {apply && <JobApplyForm job={GENERAL_JOB} onClose={() => setApply(false)} />}
  </main>;
}
