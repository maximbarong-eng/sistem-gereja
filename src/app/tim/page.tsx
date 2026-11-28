import { permanentRedirect } from 'next/navigation';

/**
 * Alamat lama tim pengguna. Halaman kanonik sekarang berada di /users.
 */
export default function TimAliasPage() {
  permanentRedirect('/users');
}
