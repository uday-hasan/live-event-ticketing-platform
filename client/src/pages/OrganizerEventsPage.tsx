import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api/api";
import type { EventSummary } from "../types/event";
import { formatDateTime, formatPoisha } from "../utils/format";

export function OrganizerEventsPage() {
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
        const list = (res.data.data ?? res.data) as EventSummary[];
        if (active) setEvents(Array.isArray(list) ? list : []);
      } catch (err: unknown) {
        if (!active) return;
        const data = (
          err as { response?: { data?: { error?: string; message?: string } } }
        ).response?.data;
        setError(data?.error ?? data?.message ?? "Failed to load events.");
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
    <main className="mx-auto max-w-5xl px-4 py-8 sm:px-8">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-semibold tracking-[0.2em] text-violet-300 uppercase">
            Events
          </p>
          <h1 className="mt-2 text-3xl font-bold text-white">Your Events</h1>
          <p className="mt-1 text-sm text-slate-400">
            Create new events or update your existing seating layouts.
          </p>
        </div>

        <Link
          to="/organizer/events/new"
          className="inline-flex items-center justify-center rounded-xl bg-violet-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-violet-700"
        >
          + Create Event
        </Link>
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
        <div className="mt-8 grid gap-5 sm:grid-cols-2">
          {[1, 2].map((n) => (
            <div
              key={n}
              className="h-52 animate-pulse rounded-3xl border border-white/10 bg-slate-900/60"
            />
          ))}
        </div>
      ) : events.length === 0 ? (
        <section className="mt-8 rounded-3xl border border-white/10 bg-slate-900/90 p-10 text-center">
          <h2 className="text-xl font-semibold text-white">No events yet</h2>
          <p className="mt-2 text-sm text-slate-400">
            Create your first concert event to start selling seats.
          </p>
          <Link
            to="/organizer/events/new"
            className="mt-6 inline-block rounded-xl bg-violet-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-violet-700"
          >
            Create Event
          </Link>
        </section>
      ) : (
        <div className="mt-8 grid gap-5 sm:grid-cols-2">
          {events.map((ev) => {
            const totalSeats =
              ev.sections?.reduce(
                (acc, sec) =>
                  acc + sec.rows.reduce((rAcc, r) => rAcc + r._count.seats, 0),
                0,
              ) ?? 0;

            return (
              <article
                key={ev.id}
                className="flex flex-col justify-between rounded-3xl border border-white/10 bg-slate-900/90 p-6"
              >
                <div>
                  <span className="rounded-lg bg-violet-500/15 px-2.5 py-1 text-xs font-semibold text-violet-300">
                    {formatDateTime(ev.startsAt)}
                  </span>
                  <h2 className="mt-3 text-xl font-bold text-white">
                    {ev.name}
                  </h2>
                  <p className="mt-1 text-xs text-slate-400">
                    {totalSeats} seats · {ev.holdMinutes}m hold · max{" "}
                    {ev.maxSeats}/order
                  </p>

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

                <div className="mt-6 flex items-center gap-2.5">
                  <Link
                    to={`/organizer/dashboard?eventId=${ev.id}`}
                    className="flex-1 rounded-xl border border-slate-600 px-3 py-2.5 text-center text-sm font-semibold text-slate-200 transition hover:border-violet-400 hover:text-white"
                  >
                    Reports
                  </Link>
                  <Link
                    to={`/organizer/events/${ev.id}`}
                    className="flex-1 rounded-xl border border-slate-600 px-3 py-2.5 text-center text-sm font-semibold text-slate-200 transition hover:border-violet-400 hover:text-white"
                  >
                    View
                  </Link>
                  <Link
                    to={`/organizer/events/${ev.id}/edit`}
                    className="flex-1 rounded-xl bg-violet-600 px-3 py-2.5 text-center text-sm font-semibold text-white transition hover:bg-violet-700"
                  >
                    Update
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </main>
  );
}
