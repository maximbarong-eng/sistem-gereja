import { permanentRedirect } from 'next/navigation';

/** Alias lama untuk pengaturan profil gereja. */
export default function ProfilGerejaAliasPage() {
  permanentRedirect('/settings');
}
