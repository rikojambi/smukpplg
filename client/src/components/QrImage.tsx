import { useEffect, useState } from 'react';
import QRCode from 'qrcode';

export default function QrImage({ value, size = 180, label = 'QR check-in' }: { value: string; size?: number; label?: string }) {
  const [src, setSrc] = useState('');

  useEffect(() => {
    if (!value) return;
    let active = true;
    QRCode.toDataURL(value, {
      width: size,
      margin: 1,
      errorCorrectionLevel: 'M',
      color: { dark: '#0b2545', light: '#ffffff' },
    }).then((url) => { if (active) setSrc(url); }).catch(() => { if (active) setSrc(''); });
    return () => { active = false; };
  }, [value, size]);

  if (!src) return <div className="text-xs text-slate-400" style={{ width: size, height: size }}>Membuat QR...</div>;
  return <img src={src} alt={label} width={size} height={size} className="border border-slate-200 rounded-lg" />;
}

export function checkInUrl(token: string) {
  return `${window.location.origin}/checkin/${token}`;
}
