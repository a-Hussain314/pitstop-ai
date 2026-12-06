import { logout } from '@/app/(auth)/login/actions';

// Wraps every dashboard page: header with the app name and a log-out button.
// The "logged in?" check is NOT here: proxy.ts redirects, and every tRPC procedure verifies the session.
export default function DashboardLayout({ children }: LayoutProps<'/'>) {
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="grid size-9 place-items-center rounded-xl bg-slate-900 text-sm font-bold text-white">P</div>
            <div>
              <p className="font-semibold leading-tight">Pitstop AI</p>
              <p className="text-xs text-slate-500">Workshop dashboard</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <span className="hidden items-center gap-2 rounded-full bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-700 sm:flex">
              <span className="size-1.5 rounded-full bg-emerald-500" />
              Assistant online
            </span>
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
