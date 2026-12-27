import { Link, NavLink, useLocation } from "react-router-dom";
import useAuthStore, { type AuthState } from "../store/auth";

const linkStyle =
  "rounded-lg px-3 py-2 text-sm font-medium whitespace-nowrap transition focus-visible:outline-2 focus-visible:outline-violet-400";

const navStyle = ({ isActive }: { isActive: boolean }) =>
  `${linkStyle} ${
    isActive
      ? "bg-violet-500/15 text-violet-200"
      : "text-slate-300 hover:bg-white/5 hover:text-white"
  }`;

export function Navbar() {
  const token = useAuthStore((state: AuthState) => state.token);
  const user = useAuthStore((state: AuthState) => state.user);
  const clear = useAuthStore((state: AuthState) => state.clear);
  const { pathname, search } = useLocation();

  const isLogin = pathname === "/login";
  const isRegister =
    isLogin && new URLSearchParams(search).get("mode") === "register";

  function signOut() {
    clear();
    window.location.assign("/events");
  }

  return (
    <header className="sticky top-0 z-20 border-b border-white/10 bg-slate-950/85 backdrop-blur">
      <nav
        aria-label="Main"
        className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3"
      >
        <Link
          to="/events"
          className="flex items-center gap-2 rounded-lg text-lg font-bold text-white focus-visible:outline-2 focus-visible:outline-violet-400"
        >
          <span
            aria-hidden="true"
            className="grid h-8 w-8 place-items-center rounded-lg bg-linear-to-br from-violet-500 to-fuchsia-600"
          >
            ♪
          </span>
          Concert Seats
        </Link>

        <div className="flex flex-wrap items-center gap-1">
          <NavLink to="/events" className={navStyle}>
            Events
          </NavLink>

          {token && user?.role === "CUSTOMER" && (
            <NavLink to="/bookings" className={navStyle}>
              My bookings
            </NavLink>
          )}
          {token && user?.role === "CUSTOMER" && (
            <Link
              to="/bookings"
              className="rounded-xl px-3 py-2 text-sm font-medium text-slate-300 transition hover:bg-white/5 hover:text-white"
            >
              My Bookings
            </Link>
          )}
          {token && user?.role === "ORGANIZER" && (
            <NavLink to="/organizer" className={navStyle}>
              Organizer
            </NavLink>
          )}

          {token ? (
            <button
              type="button"
              onClick={signOut}
              className={`${linkStyle} ml-2 cursor-pointer border border-white/15 text-slate-200 hover:bg-white/5`}
            >
              Sign out
            </button>
          ) : (
            <>
              <Link
                to="/login"
                aria-current={isLogin && !isRegister ? "page" : undefined}
                className={navStyle({ isActive: isLogin && !isRegister })}
              >
                Sign in
              </Link>
              <Link
                to="/login?mode=register"
                aria-current={isRegister ? "page" : undefined}
                className={`${linkStyle} ml-1 bg-violet-600 text-white hover:bg-violet-700`}
              >
                Register
              </Link>
            </>
          )}
        </div>
      </nav>
    </header>
  );
}
