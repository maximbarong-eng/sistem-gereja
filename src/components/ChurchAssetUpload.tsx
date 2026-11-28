'use client';

import { useState, type ChangeEvent } from 'react';
import { Upload } from 'lucide-react';
import { supabase } from '@/lib/supabase';

const BUCKET = 'church-assets';
const PRIVATE_BUCKET = 'church-private-assets';
const MAX_SIZE = 5 * 1024 * 1024;
const ALLOWED_EXTENSIONS = ['png', 'jpg', 'jpeg', 'webp'];

type AssetKind = 'logo' | 'stamp' | 'qris';

export type ChurchAssetUploadResult = {
  /** URL untuk pratinjau: publik untuk logo/QRIS, signed URL untuk stempel. */
  url: string;
  /** Path objek privat, hanya diisi untuk stempel. */
  path: string | null;
};

type ChurchAssetUploadProps = {
  churchId: string;
  kind: AssetKind;
  label: string;
  value: string;
  /** Simpan hasil upload ke profil gereja. Mengembalikan pesan error atau null. */
  onUploaded: (result: ChurchAssetUploadResult) => Promise<string | null>;
};

export function ChurchAssetUpload({
  churchId,
  kind,
  label,
  value,
  onUploaded,
}: ChurchAssetUploadProps) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleChange(event: ChangeEvent<HTMLInputElement>) {
    const input = event.target;
    const file = input.files?.[0];
    if (!file) return;

    setError(null);
    const extension = file.name.split('.').pop()?.toLowerCase() ?? '';

    if (!ALLOWED_EXTENSIONS.includes(extension)) {
      setError('Gunakan gambar PNG, JPG, atau WebP.');
      input.value = '';
      return;
    }

    if (file.size > MAX_SIZE) {
      setError('Ukuran gambar maksimal 5 MB.');
      input.value = '';
      return;
    }

    setBusy(true);
    try {
      const isStamp = kind === 'stamp';
      const bucket = isStamp ? PRIVATE_BUCKET : BUCKET;
      const uniqueId =
        typeof crypto !== 'undefined' && 'randomUUID' in crypto
          ? crypto.randomUUID()
          : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
      const path = `${churchId}/${kind}-${uniqueId}.${extension}`;

      const { error: uploadError } = await supabase.storage
        .from(bucket)
        .upload(path, file, { contentType: file.type, upsert: false });

      if (uploadError) {
        setError(uploadError.message);
        return;
      }

      let previewUrl = '';
      let objectPath: string | null = null;

      if (isStamp) {
        const { data, error: signedError } = await supabase.storage
          .from(bucket)
          .createSignedUrl(path, 60 * 60);
        if (signedError) {
          setError(signedError.message);
          return;
        }
        previewUrl = data?.signedUrl ?? '';
        objectPath = path;
      } else {
        const { data } = supabase.storage.from(bucket).getPublicUrl(path);
        previewUrl = data.publicUrl;
      }

      const persistError = await onUploaded({ url: previewUrl, path: objectPath });
      if (persistError) {
        setError(persistError);
        return;
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Gagal mengunggah gambar.');
    } finally {
      setBusy(false);
      input.value = '';
    }
  }

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold text-slate-700">{label}</p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            PNG, JPG, atau WebP · maks. 5 MB{kind === 'stamp' ? ' · privat' : ''}
          </p>
        </div>
        {value ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={value}
            alt={label}
            className="h-14 w-14 shrink-0 rounded-lg border border-slate-200 object-contain p-1"
          />
        ) : (
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-lg border border-dashed border-slate-300 text-[10px] text-slate-400">
            Kosong
          </div>
        )}
      </div>

      <label className="mt-3 inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-300 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50">
        <Upload className="h-3.5 w-3.5" />
        {busy ? 'Mengunggah...' : value ? 'Ganti gambar' : 'Unggah gambar'}
        <input
          type="file"
          accept="image/png,image/jpeg,image/webp"
          className="sr-only"
          disabled={busy}
          onChange={handleChange}
        />
      </label>

      {error && <p className="mt-2 text-xs text-rose-600">{error}</p>}
    </div>
  );
}
