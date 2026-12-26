import { TEAM } from '../utils/data';
export function Team() {
  return <main style={{ maxWidth: 1100, margin: '0 auto', padding: '110px 20px 60px' }}>
    <h1>Our team</h1>
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(240px,1fr))', gap: 20, marginTop: 24 }}>
      {TEAM.map(m => <article key={m.id} style={{ border: '1px solid var(--b)', borderRadius: 14, padding: 20 }}>
        {m.image && <img src={m.image} alt={m.name} style={{ width: '100%', aspectRatio: '1', objectFit: 'cover', borderRadius: 10 }} />}
        <h3>{m.name}</h3><p style={{ color: 'var(--v2)' }}>{m.role}</p><p>{m.bio}</p>
      </article>)}
    </div>
  </main>;
}
