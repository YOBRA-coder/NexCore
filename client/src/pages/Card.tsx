import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { img } from '../utils/img';
import { T } from '../utils/text';
const API = import.meta.env.VITE_API_URL || 'http://localhost:4000';

export function Card({ u }: any) {
  const [qr, setQr] = useState('');
  useEffect(() => { if (u.card) QRCode.toDataURL(`${API}/api/verify/${u.card}`, { margin: 1, width: 240 }).then(setQr); }, [u.card]);
  return <div className="pair">
    <div className="idcard front"><small>YOBBY TECHNOLOGIES LTD</small>
      <div className="who">{u.photo ? <img src={img(u.photo)} alt="" /> : <span className="ph">{u.name.slice(0, 1)}</span>}
        <div><b>{u.name}</b><br />{u.title || 'Staff'}<br />{u.dept}{u.lead ? ' · Team lead' : ''}<br />{u.worktype}</div></div>
      <small>YT-{String(u.id).padStart(4, '0')} · {u.skills.split(', ').filter(Boolean).slice(0, 3).join(' · ')}</small></div>
    <div className="idcard back">
      <div className="who">{qr && <img className="qr" src={qr} alt="Scan to verify this card" />}<div><b>Scan to verify</b><p>{T.card_terms}</p></div></div>
      <small>{T.phone} · {T.email} · {T.location}</small></div>
  </div>;
}
