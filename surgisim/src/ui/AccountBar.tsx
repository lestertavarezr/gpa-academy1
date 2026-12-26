import Link from 'next/link';
import { signOut } from '@/app/entrar/actions';
import type { User } from '../server/session';

const link = 'font-medium text-accent underline underline-offset-4';

export function AccountBar({ user }: { user: User | null }) {
  return (
    <nav aria-label="Cuenta" className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
      <Link href="/" className={link}>
        Procedimientos
      </Link>
      <Link href="/intentos" className={link}>
        Mis intentos
      </Link>
      {user?.name && (
        <form action={signOut} className="ml-auto flex min-w-0 items-center gap-3">
          <span className="truncate">{user.name}</span>
          <button type="submit" className="btn">
            Salir
          </button>
        </form>
      )}
    </nav>
  );
}
