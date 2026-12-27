import { useState, type FormEvent, type InputHTMLAttributes } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { api } from "../api/api";
import useAuthStore from "../store/auth";

type FieldProps = InputHTMLAttributes<HTMLInputElement> & { label: string };

function Field({ label, id, children, ...props }: FieldProps) {
  return (
    <div>
      <label
        htmlFor={id}
        className="mb-1.5 block text-sm font-medium text-slate-300"
      >
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          required
          className="w-full rounded-xl border border-slate-500 bg-slate-950 px-4 py-3 text-base text-white placeholder:text-slate-400 focus:border-violet-400 focus:ring-2 focus:ring-violet-400/50 focus:outline-none"
          {...props}
        />
        {children}
      </div>
    </div>
  );
}

export function SignInPage() {
  const [params, setParams] = useSearchParams();
  // The mode comes from the URL, so the header's "Register" link always works.
  const isRegister = params.get("mode") === "register";

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const setAuth = useAuthStore((state) => state.setAuth);
  const navigate = useNavigate();

  function switchMode() {
    const next = new URLSearchParams(params);
    if (isRegister) next.delete("mode");
    else next.set("mode", "register");
    setParams(next, { replace: true });
    setError("");
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError("");
    setLoading(true);
    try {
      const response = await api.post(
        isRegister ? "/auth/register" : "/auth/login",
        {
          email,
          password,
          ...(isRegister ? { name } : {}),
        },
      );
      setAuth(response.data.token, response.data.user);

      // Only go back to a page inside this app, never to another website.
      const returnTo = params.get("returnTo");
      const isLocal = returnTo?.startsWith("/") && !returnTo.startsWith("//");
      navigate(isLocal ? returnTo! : "/events", { replace: true });
    } catch (err: unknown) {
      const data = (
        err as { response?: { data?: { error?: string; message?: string } } }
      ).response?.data;
      setError(
        data?.error ??
          data?.message ??
          "Could not reach the server. Try again.",
      );
      setLoading(false);
    }
  }

  return (
    <main className="relative flex min-h-[calc(100dvh-5rem)] items-center justify-center overflow-hidden px-4 py-10">
      <section className="relative w-full max-w-md rounded-3xl border border-white/10 bg-slate-900/90 p-6  sm:p-8">
        <p className="text-xs font-semibold tracking-[0.2em] text-violet-300 uppercase">
          Concert Seats
        </p>
        <h1 className="mt-2 text-3xl font-bold text-white">
          {isRegister ? "Create your account" : "Welcome back"}
        </h1>
        <p className="mt-2 text-sm text-slate-400">
          {isRegister
            ? "Register to book your seats."
            : "Sign in to continue to your seats."}
        </p>

        {error && (
          <p
            role="alert"
            className="mt-5 rounded-xl border border-red-400/40 bg-red-500/10 px-4 py-3 text-sm text-red-200"
          >
            {error}
          </p>
        )}

        <form onSubmit={submit} className="mt-6 space-y-4">
          {isRegister && (
            <Field
              id="name"
              label="Name"
              autoComplete="name"
              minLength={2}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          )}
          <Field
            id="email"
            label="Email"
            type="email"
            autoComplete="email"
            placeholder="you@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <Field
            id="password"
            label="Password"
            type={showPassword ? "text" : "password"}
            autoComplete={isRegister ? "new-password" : "current-password"}
            minLength={isRegister ? 8 : undefined}
            placeholder={isRegister ? "At least 8 characters" : undefined}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          >
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              aria-pressed={showPassword}
              aria-label="Show password"
              className="absolute inset-y-1 right-1 cursor-pointer rounded-lg bg-slate-950 px-3 text-sm font-medium text-violet-300 hover:text-violet-200 focus-visible:outline-2 focus-visible:outline-violet-400"
            >
              {showPassword ? "Hide" : "Show"}
            </button>
          </Field>

          <button
            type="submit"
            disabled={loading}
            className="w-full cursor-pointer rounded-xl bg-violet-600 px-4 py-3 font-semibold text-white transition hover:bg-violet-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-300 disabled:cursor-wait disabled:bg-slate-700"
          >
            {loading
              ? "Please wait…"
              : isRegister
                ? "Create account"
                : "Sign in"}
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-slate-400">
          {isRegister ? "Already have an account?" : "New here?"}{" "}
          <button
            type="button"
            onClick={switchMode}
            className="cursor-pointer font-semibold text-violet-300 underline underline-offset-4 hover:text-violet-200"
          >
            {isRegister ? "Sign in" : "Create an account"}
          </button>
        </p>
      </section>
    </main>
  );
}
