import { useState } from "react";
import { useLocation } from "react-router-dom";
import { SERVICES } from "../utils/data";
import { SEO } from "../components/SEO";
import "./site.css";
import { T } from "../utils/text";

export function Contact() {
  const [state, setState] = useState("");
  const { state: from, search } = useLocation();
  const preset = from?.message || "";
  // chosen on another page (link state) or in the address: /contact?service=Web%20Development
  const wanted = from?.service || new URLSearchParams(search).get("service") || "";
  const service = SERVICES.find(s => s.title.toLowerCase() === wanted.toLowerCase())?.title || "";
  async function send(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); const form = e.currentTarget; setState("Sending…");
    const v = Object.fromEntries(new FormData(form)) as Record<string, string>;
    const message = [v.service && "Service: " + v.service, v.budget && "Budget: " + v.budget, v.timeline && "Timeline: " + v.timeline, v.phone && "Phone: " + v.phone, v.message].filter(Boolean).join("\n");
    const post = (url: string, body: object) => fetch(url, { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify(body) }).then(r => r.ok).catch(() => false);
    const results = await Promise.all([
      post((import.meta.env.VITE_API_URL || "http://localhost:4000") + "/api/enquiry", { name: v.name, email: v.email, message }),
      post("https://api.web3forms.com/submit", { access_key: "b488cb22-e436-419f-8e87-4192024a5c0c", subject: "Website enquiry", name: v.name, email: v.email, message }),
    ]);
    if (results.some(Boolean)) { form.reset(); setState("Thank you. We have your message and will reply by email."); }
    else setState("That did not send. Please try again.");
  }
  return <main className="ys">
    <SEO title="Contact and quotes" description="Contact Yobby Technologies or request a project quote." path="/contact" />
    <h1>Tell us what you’re building.</h1>
    <p>One form for questions and quotes. Choose a service if you have one in mind.</p>
    <div className="hero">
    <form onSubmit={send} className="card form">
      <input name="name" placeholder="Your name" aria-label="Your name" required />
      <input name="email" type="email" placeholder="Email" aria-label="Email" required />
      <input name="phone" type="tel" placeholder="Phone (optional)" aria-label="Phone" />
      <select key={service} name="service" aria-label="Service" defaultValue={service}><option value="">Service (optional)</option>{SERVICES.map(s => <option key={s.title}>{s.title}</option>)}</select>
      <input name="budget" placeholder="Budget in KES (optional)" aria-label="Budget" />
      <select name="timeline" aria-label="Timeline"><option value="">Timeline (optional)</option><option>As soon as possible</option><option>1 to 3 months</option><option>Later</option></select>
      <textarea name="message" defaultValue={preset} rows={6} placeholder="How can we help?" aria-label="Message" required />
      <button>Send</button><p role="status">{state}</p>
    </form>
    <aside className="card"><h3>Reach us directly</h3>
      <p>📧 <a href={`mailto:${T.email}`}>{T.email}</a></p><p>📱 <a href={`tel:${T.phone.replace(/\s/g, "")}`}>{T.phone}</a></p>
      <p>💬 <a href={`https://wa.me/${T.phone.replace(/\D/g, "")}`} target="_blank" rel="noreferrer">WhatsApp us</a></p>
      <p>📍 {T.location}</p><p>⚡ {T.reply}</p><p>🔒 {T.nda}</p><p>🌍 Remote worldwide</p><p>📦 Fixed pricing</p></aside>
    </div>
  </main>;
}
