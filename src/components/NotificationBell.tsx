'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Bell, CheckCheck } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { useChurch } from '@/context/ChurchContext';
import { useToast } from '@/context/ToastContext';
import type { AppNotification } from '@/lib/types';
import { formatDateTime } from '@/lib/format';

export function NotificationBell() {
  const { user } = useAuth();
  const { activeChurchId } = useChurch();
  const toast = useToast();
  const [items, setItems] = useState<AppNotification[]>([]);
  const [open, setOpen] = useState(false);
  const [marking, setMarking] = useState(false);

  const load = useCallback(async () => {
    if (!user || !activeChurchId) {
      setItems([]);
      return;
    }
    const { data, error } = await supabase
      .from('notifications')
      .select('id, church_id, user_id, title, body, link, category, is_read, created_at')
      .eq('church_id', activeChurchId)
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })
      .limit(30);
    if (error) {
      setItems([]);
      return;
    }
    setItems((data ?? []) as AppNotification[]);
  }, [activeChurchId, user]);

  useEffect(() => {
    queueMicrotask(() => void load());
  }, [load]);

  useEffect(() => {
    if (!user || !activeChurchId) return;
    const channel = supabase
      .channel(`notifications:${user.id}:${activeChurchId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'notifications',
          filter: `user_id=eq.${user.id}`,
        },
        () => void load(),
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [activeChurchId, load, user]);

  const unread = useMemo(() => items.filter((item) => !item.is_read).length, [items]);

  async function markAll() {
    if (!user || !items.length) return;
    setMarking(true);
    const { error } = await supabase
      .from('notifications')
      .update({ is_read: true })
      .eq('user_id', user.id)
      .eq('is_read', false);
    if (error) toast.error(error.message);
    else {
      setItems((current) => current.map((item) => ({ ...item, is_read: true })));
      toast.success('Semua notifikasi ditandai sudah dibaca');
    }
    setMarking(false);
  }

  return (
    <div className="relative">
      <button
        type="button"
        aria-label={`Notifikasi${unread ? `, ${unread} belum dibaca` : ''}`}
        onClick={() => setOpen((current) => !current)}
        className="relative rounded-lg p-2 text-muted transition-colors hover:bg-surface-muted hover:text-foreground"
      >
        <Bell className="h-4.5 w-4.5" />
        {unread > 0 && (
          <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[9px] font-bold text-white">
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </button>

      {open && (
        <>
          <button
            type="button"
            aria-label="Tutup notifikasi"
            className="fixed inset-0 z-30 cursor-default"
            onClick={() => setOpen(false)}
          />
          <div className="app-card app-enter absolute right-0 z-40 mt-2 w-[min(90vw,22rem)] overflow-hidden">
            <div className="flex items-center justify-between border-b border-line px-4 py-3">
              <p className="text-sm font-bold">Notifikasi</p>
              <button
                type="button"
                disabled={marking || unread === 0}
                onClick={() => void markAll()}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-navy disabled:opacity-40"
              >
                <CheckCheck className="h-3.5 w-3.5" />
                Tandai dibaca
              </button>
            </div>
            <div className="max-h-80 overflow-y-auto">
              {items.length === 0 ? (
                <p className="px-4 py-8 text-center text-xs text-muted">Belum ada notifikasi.</p>
              ) : (
                items.map((item) => (
                  <div
                    key={item.id}
                    className={`border-b border-line px-4 py-3 last:border-0 ${item.is_read ? '' : 'bg-sky-50/60 dark:bg-sky-950/20'}`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-xs font-semibold">{item.title}</p>
                      {!item.is_read && <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-sky-500" />}
                    </div>
                    {item.body && <p className="mt-0.5 text-[11px] text-muted">{item.body}</p>}
                    <div className="mt-1 flex items-center justify-between gap-2">
                      <span className="text-[10px] text-muted">{formatDateTime(item.created_at)}</span>
                      {item.link && (
                        <Link
                          href={item.link}
                          onClick={() => setOpen(false)}
                          className="text-[11px] font-semibold text-navy hover:underline"
                        >
                          Lihat
                        </Link>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
