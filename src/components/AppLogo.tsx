import Image from 'next/image';

type AppLogoProps = {
  size?: number;
  className?: string;
  alt?: string;
  priority?: boolean;
};

/** Logo resmi aplikasi, dipakai di sidebar, login, dan halaman pendaftaran. */
export function AppLogo({
  size = 40,
  className = '',
  alt = 'Logo Sistem Gereja',
  priority = false,
}: AppLogoProps) {
  return (
    <Image
      src="/logo-gpdi.jpg"
      alt={alt}
      width={size}
      height={size}
      priority={priority}
      className={`rounded-lg object-cover ${className}`.trim()}
    />
  );
}
