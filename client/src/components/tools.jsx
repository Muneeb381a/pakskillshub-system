import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Download, MessageCircle } from 'lucide-react';
import toast from 'react-hot-toast';
import api, { errMsg, get, logoSrc } from '../api.js';

/** Institute details (name, phone, has_logo…) — fetched once and shared by every printable document. */
let infoPromise = null;
let logoVersion = 0;
export const loadInfo = () => (infoPromise ||= get('/public/info').then((r) => r.data).catch(() => { infoPromise = null; return null; }));
export const refreshInfo = () => { infoPromise = null; logoVersion += 1; return loadInfo(); };
export function useInfo() {
  const [info, setInfo] = useState(null);
  useEffect(() => { let live = true; loadInfo().then((d) => live && setInfo(d)); return () => { live = false; }; }, []);
  return info;
}

/** The uploaded institute logo, or the Pak Skills Hub mark until one is uploaded. */
export function Logo({ className = 'h-12 w-auto', fallback = <img src="/icon.svg" alt="" className={`object-contain ${className}`} /> }) {
  const info = useInfo();
  if (!info?.institute?.has_logo) return fallback;
  return <img src={logoSrc(logoVersion)} alt="" className={`object-contain ${className}`} />;
}

/** Pakistani number → wa.me link (03xx… → 923xx…). */
export function waLink(phone, text) {
  let d = String(phone || '').replace(/\D/g, '');
  if (!d) return null;
  if (d.startsWith('00')) d = d.slice(2);
  else if (d.startsWith('0')) d = '92' + d.slice(1);
  return `https://wa.me/${d}${text ? `?text=${encodeURIComponent(text)}` : ''}`;
}
export function WhatsAppLink({ phone, text, label = 'WhatsApp', className = 'btn-ghost !py-1' }) {
  const href = waLink(phone, text);
  if (!href) return null;
  return <a href={href} target="_blank" rel="noreferrer" className={className}><MessageCircle size={14} className="text-emerald-600" /> {label}</a>;
}

/** Download a CSV from /export/:type (opens in Excel). The auth header is why this is not a plain link. */
export function ExportButton({ type, params, label = 'Export Excel' }) {
  const [busy, setBusy] = useState(false);
  const go = async () => {
    setBusy(true);
    try {
      const r = await api.get(`/export/${type}`, { params, responseType: 'blob' });
      const url = URL.createObjectURL(r.data);
      const a = Object.assign(document.createElement('a'), { href: url, download: `${type}-${new Date().toISOString().slice(0, 10)}.csv` });
      document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url);
    } catch (e) {
      let msg = errMsg(e);
      try { msg = JSON.parse(await e.response.data.text()).message || msg; } catch { /* keep default */ }
      toast.error(msg);
    } finally { setBusy(false); }
  };
  return <button className="btn-ghost no-print" disabled={busy} onClick={go}><Download size={15} /> {label}</button>;
}

/** QR code for a URL, drawn client-side (nothing leaves the browser). */
export function QR({ text, size = 84, className = '' }) {
  const [src, setSrc] = useState('');
  useEffect(() => { let live = true; QRCode.toDataURL(text, { margin: 0, width: size * 3, errorCorrectionLevel: 'M' }).then((u) => live && setSrc(u)).catch(() => {}); return () => { live = false; }; }, [text, size]);
  return src ? <img src={src} alt="QR code" width={size} height={size} className={className} /> : <span style={{ width: size, height: size }} className="inline-block" />;
}

export const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
