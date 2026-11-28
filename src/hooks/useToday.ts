'use client';

import { useSyncExternalStore } from 'react';

function subscribe() {
  return () => {};
}

function getSnapshot() {
  return new Date().toISOString().slice(0, 10);
}

function getServerSnapshot() {
  return '';
}

/** Tanggal hari ini (YYYY-MM-DD) tanpa membaca waktu saat prerender. */
export function useToday() {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
