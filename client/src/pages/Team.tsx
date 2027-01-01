import { useEffect, useState } from 'react';
import { img } from '../utils/img';
import { TEAM } from '../utils/data';
import { People } from '../components/Community';
import { SEO } from '../components/SEO';
import './site.css';

export function Team() {
  const [staff, setStaff] = useState<any[] | null>(null);
  useEffect(() => { fetch((import.meta.env.VITE_API_URL || 'http://localhost:4000') + '/api/team').then(r => r.json()).then(setStaff).catch(() => setStaff([])); }, []);
  const cards = (list: any[]) => list.map(x => ({ id: 's' + x.id, name: x.name, role: x.title || x.rank || 'Team member', bio: x.dept ? (x.lead ? `Leads ${x.dept}` : x.dept) : '', image: img(x.photo) }));
  const founders = TEAM.filter(m => m.founder), others = TEAM.filter(m => !m.founder);
  const leads = [...others, ...cards((staff || []).filter(x => x.lead))], rest = cards((staff || []).filter(x => !x.lead));
  return <main className="ys">
    <SEO title="Our team" description="The people behind Yobby Technologies." path="/team" />
    <h1>Our team</h1>
    {founders.length > 0 && <><h2>Founder</h2><People list={founders} /></>}
    {leads.length > 0 && <><h2>Leads</h2><People list={leads} /></>}
    {rest.length > 0 && <><h2>Team</h2><People list={rest} /></>}
    {staff === null && <p>Loading the team…</p>}
    {staff !== null && !founders.length && !leads.length && !rest.length && <p>Team profiles are coming soon.</p>}
  </main>;
}
