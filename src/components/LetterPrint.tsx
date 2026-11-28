'use client';

import { useEffect, useState } from 'react';
import { Printer, X } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { formatDate } from '@/lib/format';
import type { Church, LetterRequest } from '@/lib/types';

type LetterPrintProps = {
  church: Church | null;
  row: LetterRequest;
  typeLabel: string;
  today: string;
  onClose: () => void;
};

export function LetterPrint({ church, row, typeLabel, today, onClose }: LetterPrintProps) {
  const [stamp, setStamp] = useState<{ path: string; url: string } | null>(null);
  const stampPath = church?.stamp_object_path ?? null;
  const stampUrl = stamp && stamp.path === stampPath ? stamp.url : null;

  useEffect(() => {
    if (!stampPath) return;

    let active = true;
    void supabase.storage
      .from('church-private-assets')
      .createSignedUrl(stampPath, 60 * 60)
      .then(({ data, error }) => {
        if (active && !error && data?.signedUrl) {
          setStamp({ path: stampPath, url: data.signedUrl });
        }
      });

    return () => {
      active = false;
    };
  }, [stampPath]);

  const issuedDate = row.issued_date || today;
  const address = [
    church?.address,
    church?.city,
    church?.province,
    church?.postal_code,
  ].filter(Boolean).join(', ');
  const contact = [church?.phone, church?.email].filter(Boolean).join(' • ');

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 p-4 print:static print:bg-white print:p-0">
      <div className="mx-auto max-w-3xl space-y-3 print:hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white p-3 shadow-sm">
          <div>
            <p className="text-sm font-medium text-slate-800">
              Pratinjau surat resmi — {row.applicant_name}
            </p>
            <p className="text-[11px] text-slate-500">
              Stempel privat memakai tautan bertanda tangan selama 1 jam.
            </p>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-3 py-2 text-xs font-medium text-white hover:bg-indigo-700"
            >
              <Printer className="h-3.5 w-3.5" /> Cetak
            </button>
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-600 hover:bg-slate-100"
            >
              <X className="h-3.5 w-3.5" /> Tutup
            </button>
          </div>
        </div>
      </div>

      <article className="letter-print mx-auto min-h-[900px] max-w-3xl bg-white p-10 text-slate-900 shadow-xl print:min-h-0 print:max-w-none print:p-0 print:shadow-none">
        <header className="flex items-start gap-4 border-b-4 border-slate-900 pb-5">
          {church?.logo_url && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={church.logo_url} alt="Logo gereja" className="h-20 w-20 object-contain" />
          )}
          <div className="flex-1 text-center">
            <h1 className="text-xl font-bold uppercase tracking-wide">{church?.name || 'Gereja'}</h1>
            <p className="mt-1 text-xs">{address || 'Alamat gereja belum diisi'}</p>
            <p className="text-xs">{contact || 'Kontak gereja belum diisi'}</p>
            {church?.church_code && <p className="mt-1 text-xs font-semibold">Kode gereja: {church.church_code}</p>}
          </div>
        </header>

        <div className="mt-8 text-right text-sm">
          <p>{church?.city || 'Kota'}, {formatDate(issuedDate)}</p>
          <p className="mt-2 font-semibold uppercase">{typeLabel}</p>
          <p>Nomor: {row.letter_number || '-'}</p>
        </div>

        <div className="mt-10 space-y-4 text-sm leading-relaxed">
          <p>Yang bertanda tangan di bawah ini,</p>
          <p className="font-semibold">{church?.name || 'Pimpinan Gereja'}</p>
          <p>dengan ini menerangkan bahwa:</p>

          <table className="mt-4 w-full text-sm">
            <tbody>
              <tr>
                <td className="w-40 py-1 align-top">Nama</td>
                <td className="py-1 font-semibold">: {row.applicant_name}</td>
              </tr>
              <tr>
                <td className="py-1 align-top">Jenis surat</td>
                <td className="py-1">: {typeLabel}</td>
              </tr>
              <tr>
                <td className="py-1 align-top">Keperluan</td>
                <td className="py-1">: {row.purpose || '-'}</td>
              </tr>
              <tr>
                <td className="py-1 align-top">Tanggal pengajuan</td>
                <td className="py-1">: {formatDate(row.requested_date)}</td>
              </tr>
            </tbody>
          </table>

          <p className="pt-4">
            Demikian surat ini dibuat untuk dapat dipergunakan sebagaimana mestinya.
          </p>
        </div>

        <div className="mt-16 flex justify-end">
          <div className="relative w-64 text-center text-sm">
            <p>{church?.city || 'Kota'}, {formatDate(issuedDate)}</p>
            <p className="mt-1">Pimpinan Gereja</p>
            {stampUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={stampUrl}
                alt="Stempel gereja"
                className="absolute -left-10 -top-12 h-28 w-28 object-contain opacity-80"
              />
            )}
            <div className="mt-16 border-t border-slate-400 pt-2 font-semibold">
              {church?.pastor_name || church?.name || 'Pimpinan Gereja'}
            </div>
          </div>
        </div>

        <footer className="mt-16 border-t border-slate-200 pt-3 text-center text-[10px] text-slate-400 print:mt-24">
          Dicetak dari Sistem Informasi Gereja • {church?.name || ''}
        </footer>
      </article>
    </div>
  );
}
