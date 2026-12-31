import { img } from '../utils/img';

export function PersonEditor({ u, call, load, picker }: any) {
  async function save(e: any) {
    e.preventDefault(); const fd = new FormData(e.currentTarget), file = fd.get('file') as File;
    try {
      const photo = file?.size ? (await call('/api/image?name=' + encodeURIComponent(file.name), undefined, file)).url : u.photo;
      await call('/api/person', { id: u.id, name: fd.get('name'), title: fd.get('title'), worktype: fd.get('worktype'), public: !!fd.get('public'), skills: fd.getAll('skills').join(', '), photo });
      await load(); alert('Saved.');
    } catch { /* error is shown above */ }
  }
  const invite = async () => {
    const r = await call('/api/invite', { id: u.id, title: u.title, skills: u.skills });
    await load(); prompt(r.emailed ? 'Email sent. Link:' : 'Copy this link to them (48 hours):', r.link);
  };
  const field = { display: 'block', width: '100%', padding: 8 };
  return <details>
    <summary>Edit profile</summary>
    <form key={[u.name, u.title, u.skills, u.worktype, u.photo, u.public].join('|')} onSubmit={save}>
      {u.photo && <img src={img(u.photo)} alt="" style={{ width: 72, height: 72, borderRadius: '50%', objectFit: 'cover' }} />}
      <label>Name<input name="name" defaultValue={u.name} required style={field} /></label>
      <label>Designation<input name="title" defaultValue={u.title} style={field} /></label>
      <label>Type<select name="worktype" defaultValue={u.worktype} style={field}>{['', 'Full time', 'Part time', 'Contract', 'Intern'].map(x => <option key={x} value={x}>{x || 'Not set'}</option>)}</select></label>
      {picker(u.skills)}
      <label>Profile photo<input name="file" type="file" accept="image/png,image/jpeg,image/webp" /></label>
      <label style={{ display: 'block' }}><input type="checkbox" name="public" defaultChecked={!!u.public} /> Show on the public Team page</label>
      <button>Save</button>
    </form>
    {u.role === 'worker' && <button onClick={() => invite().catch(() => {})}>Send password reset link</button>}
  </details>;
}
