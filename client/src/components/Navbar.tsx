import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import useAuthStore, { type AuthState } from "../store/auth";

const linkStyle =
  "rounded-lg px-3 py-2 text-sm font-medium whitespace-nowrap transition focus-visible:outline-2 focus-visible:outline-violet-400";

const navStyle = ({ isActive }: { isActive: boolean }) =>
  `${linkStyle} ${
    isActive
      ? "bg-violet-500/15 text-violet-200"
      : "text-slate-300 hover:bg-white/5 hover:text-white"
  }`;

const tabStyle = (state: { isActive: boolean }) =>
  `${navStyle(state)} flex-1 text-center sm:flex-none`;

export function Navbar() {
  const token = useAuthStore((state: AuthState) => state.token);
  const user = useAuthStore((state: AuthState) => state.user);
  const clear = useAuthStore((state: AuthState) => state.clear);
  const { pathname, search } = useLocation();
  const navigate = useNavigate();

  const isLogin = pathname === "/signin";
  const isRegister =
    isLogin && new URLSearchParams(search).get("mode") === "register";

  function signOut() {
    clear();
    navigate("/signin", { replace: true });
  }

  return (
    <header className="sticky top-0 z-20 border-b border-white/10 bg-slate-950/85 backdrop-blur">
      <nav
        aria-label="Main"
        className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-2 gap-y-2 px-4 py-2.5 sm:py-3"
      >
        <Link
          to="/events"
          className="flex items-center gap-2 rounded-lg text-base font-bold whitespace-nowrap text-white focus-visible:outline-2 focus-visible:outline-violet-400 sm:text-lg"
        >
          <span
            aria-hidden="true"
            className="grid h-8 w-8 place-items-center rounded-lg bg-linear-to-br from-violet-500 to-fuchsia-600"
          >
            ♪
          </span>
          Concert Seats
        </Link>

        {/* Page links: second row on mobile, middle on desktop */}
        <div className="order-last flex w-full gap-1 sm:order-none sm:ml-auto sm:w-auto">
          <NavLink to="/events" className={tabStyle}>
            Events
          </NavLink>
          {token && user?.role === "CUSTOMER" && (
            <NavLink to="/bookings" className={tabStyle}>
              My bookings
            </NavLink>
          )}
          {token && user?.role === "ORGANIZER" && (
            <NavLink to="/organizer" className={tabStyle}>
              Organizer
            </NavLink>
          )}
        </div>

        {/* Account actions: top right */}
        <div className="ml-auto flex items-center gap-1 sm:ml-2">
          {token ? (
            <button
              type="button"
              onClick={signOut}
              className={`${linkStyle} cursor-pointer border border-white/15 text-slate-200 hover:bg-white/5`}
            >
              Sign out
            </button>
          ) : (
            <>
              <Link
                to="/signin"
                aria-current={isLogin && !isRegister ? "page" : undefined}
                className={navStyle({ isActive: isLogin && !isRegister })}
              >
                Sign in
              </Link>
              <Link
                to="/signin?mode=register"
                aria-current={isRegister ? "page" : undefined}
                className={`${linkStyle} bg-violet-600 text-white hover:bg-violet-700`}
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
