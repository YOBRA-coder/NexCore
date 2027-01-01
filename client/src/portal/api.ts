// Requests to the API, with one shared progress state for the whole portal.
export const API: string = import.meta.env.VITE_API_URL || 'http://localhost:4000';

type Progress = { active: number; percent: number | null; label: string };
let state: Progress = { active: 0, percent: null, label: '' };
const subs = new Set<() => void>();
const set = (p: Partial<Progress>) => { state = { ...state, ...p }; subs.forEach(f => f()); };
export const progressStore = { get: () => state, subscribe: (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; } };

export const token = () => sessionStorage.getItem('yt') || '';
export class ApiError extends Error { status: number; constructor(m: string, status: number) { super(m); this.status = status; } }

const parse = (text: string, status: number) => {
  let j: any;
  try { j = JSON.parse(text); } catch { throw new ApiError(status === 413 ? 'That file is too large' : `The server gave an unexpected answer (${status})`, status); }
  if (status >= 400) { if (status === 401 && token()) window.dispatchEvent(new Event('yp-signed-out')); throw new ApiError(j.error || 'Request failed', status); }
  return j;
};

// fetch cannot report upload progress, so files go through XMLHttpRequest.
function upload(url: string, file: Blob): Promise<any> {
  return new Promise((ok, no) => {
    const x = new XMLHttpRequest();
    x.open('POST', API + url);
    x.setRequestHeader('Authorization', 'Bearer ' + token());
    x.setRequestHeader('Content-Type', 'application/octet-stream');
    x.upload.onprogress = e => { if (e.lengthComputable) set({ percent: Math.round(e.loaded / e.total * 100), label: 'Uploading' }); };
    x.onload = () => { try { ok(parse(x.responseText, x.status)); } catch (e) { no(e); } };
    x.onerror = () => no(new ApiError('No connection to the server', 0));
    x.send(file);
  });
}

export async function call(url: string, body?: any, file?: Blob, quiet = false): Promise<any> {
  if (!quiet) set({ active: state.active + 1 });
  try {
    if (file) return await upload(url, file);
    let r: Response;
    try {
      r = await fetch(API + url, {
        method: body ? 'POST' : 'GET',
        headers: { Authorization: 'Bearer ' + token(), ...(body ? { 'Content-Type': 'application/json' } : {}) },
        body: body && JSON.stringify(body),
      });
    } catch { throw new ApiError('No connection to the server', 0); }
    return parse(await r.text(), r.status);
  } finally {
    if (!quiet) { const active = state.active - 1; set({ active, ...(active ? {} : { percent: null, label: '' }) }); }
  }
}

export async function fetchBlob(url: string): Promise<Blob> {
  set({ active: state.active + 1, label: 'Opening file' });
  try {
    const r = await fetch(API + url, { headers: { Authorization: 'Bearer ' + token() } });
    if (!r.ok) { const j = await r.json().catch(() => ({})); throw new ApiError(j.error || 'The file is not available', r.status); }
    return await r.blob();
  } finally { set({ active: state.active - 1, label: '' }); }
}

// Large phone photos are shrunk before upload so they do not fail the size limit.
export async function shrink(file: File, max = 1600): Promise<File> {
  if (!/^image\/(png|jpeg|webp)$/.test(file.type)) return file;
  try {
    const bmp = await createImageBitmap(file);
    const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
    if (k === 1 && file.size < 900_000) return file;
    const c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
    const blob: Blob | null = await new Promise(r => c.toBlob(r, 'image/webp', 0.86));
    if (!blob) return file;
    return new File([blob], file.name.replace(/\.\w+$/, '') + (blob.type === 'image/webp' ? '.webp' : '.png'), { type: blob.type });
  } catch { return file; }
}
export const uploadImage = async (file: File, url = '/api/image') => {
  const f = await shrink(file);
  return (await call(url + '?name=' + encodeURIComponent(f.name), undefined, f)).url as string;
};
export function download(blob: Blob, name: string) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
export const csv = (rows: any[][], name: string) => {
  const cell = (x: any) => '"' + String(x ?? '').replace(/^[=+@-]/, "'$&").replace(/"/g, '""') + '"';
  download(new Blob(['\ufeff' + rows.map(r => r.map(cell).join(',')).join('\n')], { type: 'text/csv' }), name);
};
