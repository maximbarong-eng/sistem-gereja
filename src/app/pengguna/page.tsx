import { permanentRedirect } from 'next/navigation';

/** Alias lama untuk halaman manajemen pengguna & tim. */
export default function PenggunaAliasPage() {
  permanentRedirect('/users');
}
