import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { io, type Socket } from 'socket.io-client';
import { Wifi, WifiOff } from 'lucide-react';

let sharedSocket: Socket | null = null;

export function getSocket(): Socket {
  if (!sharedSocket) {
    sharedSocket = io({ path: '/socket.io', transports: ['websocket', 'polling'], autoConnect: true });
  }
  return sharedSocket;
}

export default function ConnectionStatus({ compact = false }: { compact?: boolean }) {
  const [online, setOnline] = useState(navigator.onLine);
  const qc = useQueryClient();

  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    const socket = getSocket();
    const connect = () => setOnline(true);
    const disconnect = () => setOnline(navigator.onLine);
    socket.on('connect', connect);
    socket.on('disconnect', disconnect);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
      socket.off('connect', connect);
      socket.off('disconnect', disconnect);
    };
  }, []);

  // Sinkronisasi real-time: data yang berubah di klien lain segera diambil ulang.
  useEffect(() => {
    const socket = getSocket();
    const refresh = () => { void qc.invalidateQueries(); };
    const events = ['assessment:updated', 'assessment:submitted', 'assessment:status', 'assessment:unlocked'];
    for (const event of events) socket.on(event, refresh);
    return () => { for (const event of events) socket.off(event, refresh); };
  }, [qc]);

  return (
    <span className={`inline-flex items-center gap-1.5 ${online ? 'text-teal-300' : 'text-amber-300'}`} title={online ? 'Terhubung ke server lokal' : 'Server tidak terhubung — periksa jaringan LAN'}>
      {online ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
      {!compact && <span>{online ? 'Online' : 'Offline'}</span>}
    </span>
  );
}
