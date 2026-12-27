import { NavLink, Outlet, useNavigate } from "react-router-dom";
import useAuthStore from "../store/auth";

export function OrganizerLayout() {
  const { user, clear: logout } = useAuthStore();
  const navigate = useNavigate();

  function handleLogout() {
    logout();
    navigate("/signin", { replace: true });
  }

  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    `flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition ${
      isActive
        ? "bg-violet-600 text-white"
        : "text-slate-300 hover:bg-white/5 hover:text-white"
    }`;

  return (
    <div className="flex min-h-screen flex-col bg-slate-950 text-white md:flex-row">
      <aside className="flex w-full shrink-0 flex-col justify-between border-b border-white/10 bg-slate-900/90 p-5 md:sticky md:top-0 md:h-screen md:w-64 md:border-r md:border-b-0">
        <div>
          <div className="flex items-center gap-3 px-1">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-violet-600 text-sm font-bold text-white">
              CS
            </span>
            <div>
              <span className="block text-sm font-bold tracking-wide text-white">
                Concert Seats
              </span>
              <span className="block text-[11px] font-medium tracking-[0.15em] text-violet-300 uppercase">
                Organizer
              </span>
            </div>
          </div>

          <nav className="mt-8 flex flex-row gap-2 md:flex-col">
            <NavLink to="/organizer/dashboard" className={navLinkClass}>
              Dashboard
            </NavLink>
            <NavLink to="/organizer/events" className={navLinkClass}>
              Events
            </NavLink>
          </nav>
        </div>

        <div className="mt-6 border-t border-white/10 pt-4">
          {user && (
            <div className="mb-3 px-1">
              <p className="truncate text-sm font-semibold text-white">
                {user.name}
              </p>
              <p className="truncate text-xs text-slate-400">{user.email}</p>
            </div>
          )}
          <button
            type="button"
            onClick={handleLogout}
            className="w-full cursor-pointer rounded-xl border border-white/10 px-3.5 py-2 text-left text-sm font-medium text-slate-300 transition hover:border-white/20 hover:text-white"
          >
            Sign out
          </button>
        </div>
      </aside>

      <div className="min-w-0 flex-1">
        <Outlet />
      </div>
    </div>
  );
}
