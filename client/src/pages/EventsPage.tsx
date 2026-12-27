import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api/api";
import useAuthStore from "../store/auth";
import type { EventSummary } from "../types/event";
import {
  extractApiError,
  formatDateTime,
  formatPoisha,
  unwrapApiData,
} from "../utils/format";

export function EventsPage() {
  const user = useAuthStore((s) => s.user);
  const isOrganizer = user?.role === "ORGANIZER";

  const [events, setEvents] = useState<EventSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setError("");
      try {
        const res = await api.get("/events");
        const list = unwrapApiData<EventSummary[]>(res.data);
        if (active) setEvents(Array.isArray(list) ? list : []);
      } catch (err) {
        if (active) setError(extractApiError(err, "Failed to load events."));
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, []);

  return (
    <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-semibold tracking-[0.2em] text-violet-300 uppercase">
            {isOrganizer ? "Organizer Console" : "Upcoming Shows"}
          </p>
          <h1 className="mt-2 text-3xl font-bold text-white">
            {isOrganizer ? "Your Concert Events" : "Browse Events"}
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            {isOrganizer
              ? "Create new events, configure sections and rows, or update existing layouts."
              : "Pick an event to inspect sections and seat availability."}
          </p>
        </div>

        {isOrganizer && (
          <Link
            to="/events/new"
            className="inline-flex items-center justify-center rounded-xl bg-violet-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-violet-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-300"
          >
            + New Event
          </Link>
        )}
      </div>

      {error && (
        <p
          role="alert"
          className="mt-6 rounded-xl border border-red-400/40 bg-red-500/10 px-4 py-3 text-sm text-red-200"
        >
          {error}
        </p>
      )}

      {loading ? (
        <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="h-56 animate-pulse rounded-3xl border border-white/10 bg-slate-900/60"
            />
          ))}
        </div>
      ) : events.length === 0 ? (
        <section className="mt-8 rounded-3xl border border-white/10 bg-slate-900/90 p-10 text-center">
          <h2 className="text-xl font-semibold text-white">No events yet</h2>
          <p className="mt-2 text-sm text-slate-400">
            {isOrganizer
              ? "Get started by creating your first concert event."
              : "Check back later for upcoming concerts."}
          </p>
          {isOrganizer && (
            <Link
              to="/events/new"
              className="mt-6 inline-block rounded-xl bg-violet-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-violet-700"
            >
              Create your first event
            </Link>
          )}
        </section>
      ) : (
        <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {events.map((ev) => {
            const totalSeats =
              ev.sections?.reduce(
                (acc, sec) =>
                  acc + sec.rows.reduce((rAcc, r) => rAcc + r._count.seats, 0),
                0,
              ) ?? 0;

            const prices = ev.sections?.map((s) => s.pricePoisha) ?? [];
            const minPrice = prices.length ? Math.min(...prices) : null;
            const maxPrice = prices.length ? Math.max(...prices) : null;

            return (
              <article
                key={ev.id}
                className="flex flex-col justify-between rounded-3xl border border-white/10 bg-slate-900/90 p-6 transition hover:border-violet-400/40"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <span className="rounded-lg bg-violet-500/15 px-2.5 py-1 text-xs font-semibold text-violet-300">
                      {formatDateTime(ev.startsAt)}
                    </span>
                    {minPrice !== null && maxPrice !== null && (
                      <span className="text-xs font-semibold text-slate-300">
                        {minPrice === maxPrice
                          ? formatPoisha(minPrice)
                          : `${formatPoisha(minPrice)} – ${formatPoisha(maxPrice)}`}
                      </span>
                    )}
                  </div>

                  <h2 className="mt-4 text-xl font-bold text-white">
                    {ev.name}
                  </h2>

                  <dl className="mt-4 grid grid-cols-3 gap-2 rounded-2xl border border-white/5 bg-slate-950/70 p-3 text-center">
                    <div>
                      <dt className="text-[11px] text-slate-400 uppercase">
                        Seats
                      </dt>
                      <dd className="mt-0.5 text-sm font-semibold text-white">
                        {totalSeats}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[11px] text-slate-400 uppercase">
                        Hold
                      </dt>
                      <dd className="mt-0.5 text-sm font-semibold text-white">
                        {ev.holdMinutes}m
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[11px] text-slate-400 uppercase">
                        Max/Order
                      </dt>
                      <dd className="mt-0.5 text-sm font-semibold text-white">
                        {ev.maxSeats}
                      </dd>
                    </div>
                  </dl>

                  {ev.sections && ev.sections.length > 0 && (
                    <div className="mt-4 flex flex-wrap gap-1.5">
                      {ev.sections.map((sec) => (
                        <span
                          key={sec.id}
                          className="rounded-lg border border-white/10 bg-slate-950 px-2.5 py-1 text-xs text-slate-300"
                        >
                          {sec.name} · {formatPoisha(sec.pricePoisha)}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div className="mt-6 flex items-center gap-3">
                  <Link
                    to={`/events/${ev.id}`}
                    className="flex-1 rounded-xl bg-violet-600 px-4 py-2.5 text-center text-sm font-semibold text-white transition hover:bg-violet-700"
                  >
                    View Layout
                  </Link>
                  {isOrganizer && (
                    <Link
                      to={`/events/${ev.id}/edit`}
                      className="rounded-xl border border-slate-600 px-4 py-2.5 text-sm font-semibold text-slate-200 transition hover:border-violet-400 hover:text-white"
                    >
                      Edit
                    </Link>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </main>
  );
}
