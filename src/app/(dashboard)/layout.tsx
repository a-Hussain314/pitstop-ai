import { logout } from '@/app/(auth)/login/actions';
import { Logo } from '@/components/ui/Logo';
import { WORKSHOP_PHONE } from '@/lib/contact';
import Link from 'next/link';

// Wraps every dashboard page: header with the app name and a log-out button.
// The "logged in?" check is NOT here: proxy.ts redirects, and every tRPC procedure verifies the session.
export default function DashboardLayout({ children }: LayoutProps<'/'>) {
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4 sm:px-6">
          {/* Logo + name = link to the home page (what people expect from a header logo) */}
          <Link href="/" className="flex items-center gap-3">
            <Logo />
            <div>
              <p className="font-semibold leading-tight">Pitstop AI</p>
              <p className="text-xs text-slate-500">Workshop dashboard</p>
            </div>
          </Link>
          <div className="flex items-center gap-4">
            {/* The number customers call: the AI phone agent answers and creates PENDING requests here */}
            <a href={WORKSHOP_PHONE.href} className="hidden text-sm text-slate-500 sm:block">
              AI phone line <span className="font-medium text-slate-900">{WORKSHOP_PHONE.display}</span>
            </a>
            {/* A form + Server Action: works without any client JavaScript */}
            <form action={logout}>
              <button
                type="submit"
                className="rounded-lg px-3 py-1.5 text-sm text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50"
              >
                Log out
              </button>
            </form>
          </div>
        </div>
      </header>
      <main className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-8 sm:px-6">{children}</main>
    </div>
  );
}
