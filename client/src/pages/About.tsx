import { Link } from "react-router-dom";
import { STACK, TEAM, PARTNERS } from "../utils/data";
import { Partners, People } from "../components/Community";
import { SEO } from "../components/SEO";
import "./site.css";
import { T } from "../utils/text";

const VALUES = [["We Ship", "Ideas become production systems with real business impact."], ["We Solve", "We deeply understand the problem before touching code."], ["We Own It", "Full-stack ownership from infrastructure to UI."], ["Africa-Native", "Built in Kenya with deep understanding of local systems."], ["Quality First", "Everything tested, documented, and built long-term."], ["Clear Pricing", "Transparent scope, transparent cost, zero surprises."]];
const STATS = [["5+", "Countries served"], ["40+", "Projects delivered"], ["3 weeks", "Average delivery"], ["92%", "Client retention"]];

export default function About() {
  return <main className="ys">
    <SEO title="About" description="Yobby Technologies is a technology studio based in Nakuru, Kenya." path="/about" />
    <h1>A digital studio that <em>solves real problems.</em></h1>
    <p>{T.about}</p>
    <p>We don’t prototype forever. We build systems that ship, scale, and generate value in the real world.</p>
    <div className="grid" style={{ marginTop: 36 }}>{STATS.map(([n, l]) => <div key={l} className="card reveal"><h3 style={{ fontSize: 34 }}>{n}</h3><p>{l}</p></div>)}</div>
    {TEAM.some(m => m.founder) && <><h2>Founder</h2><People list={TEAM.filter(m => m.founder)} /></>}
    <h2>How we think</h2>
    <div className="grid">{VALUES.map(([t, d]) => <div key={t} className="card reveal"><h3>{t}</h3><p>{d}</p></div>)}</div>
    <h2>Technology stack</h2>
    <div className="chips">{STACK.map(x => <span key={x}>{x}</span>)}</div>
    {PARTNERS.length > 0 && <><h2>Partners</h2><Partners /></>}
    <section className="card cta reveal"><h2>Let’s build something exceptional.</h2><Link className="btn" to="/contact">Work with us</Link></section>
  </main>;
}
