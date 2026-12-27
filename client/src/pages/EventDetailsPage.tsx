import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api } from "../api/api";
import useAuthStore from "../store/auth";
import type { EventDetail } from "../types/event";
import {
  extractApiError,
  formatDateTime,
  formatPoisha,
  unwrapApiData,
} from "../utils/format";

export function EventDetailPage() {
  const { id } = useParams<{ id: string }>();
  const user = useAuthStore((s) => s.user);

  const [event, setEvent] = useState<EventDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setError("");
      try {
        const res = await api.get(`/events/${id}`);
        const detail = unwrapApiData<EventDetail>(res.data);
        if (active) setEvent(detail);
      } catch (err) {
        if (active) setError(extractApiError(err, "Could not load event."));
      } finally {
        if (active) setLoading(false);
      }
    }
    if (id) load();
    return () => {
      active = false;
    };
  }, [id]);

  if (loading) {
    return (
      <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        <div className="h-64 animate-pulse rounded-3xl border border-white/10 bg-slate-900/60" />
      </main>
    );
  }

  if (error || !event) {
    return (
      <main className="mx-auto max-w-4xl px-4 py-10 sm:px-6">
        <p
          role="alert"
          className="rounded-xl border border-red-400/40 bg-red-500/10 px-4 py-3 text-sm text-red-200"
        >
          {error || "Event not found."}
        </p>
        <Link
          to="/events"
          className="mt-4 inline-block text-sm font-semibold text-violet-300 underline underline-offset-4"
        >
          Back to events
        </Link>
      </main>
    );
  }

  const totalSeats = event.sections.reduce(
    (sum, s) => sum + s.rows.reduce((rSum, r) => rSum + r.seats.length, 0),
    0,
  );

  return (
    <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <Link
          to="/events"
          className="text-sm font-medium text-violet-300 hover:text-violet-200"
        >
          ← Back to events
        </Link>

        {user?.role === "ORGANIZER" && user.id === event.organizerId && (
          <Link
            to={`/events/${event.id}/edit`}
            className="rounded-xl bg-violet-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-violet-700"
          >
            Edit Event & Layout
          </Link>
        )}
      </div>

      <section className="rounded-3xl border border-white/10 bg-slate-900/90 p-6 sm:p-8">
        <p className="text-xs font-semibold tracking-[0.2em] text-violet-300 uppercase">
          Event Overview
        </p>
        <h1 className="mt-2 text-3xl font-bold text-white">{event.name}</h1>

        <div className="mt-6 grid gap-4 sm:grid-cols-4">
          <div className="rounded-2xl border border-white/10 bg-slate-950 p-4">
            <p className="text-xs text-slate-400 uppercase">Starts At</p>
            <p className="mt-1 text-sm font-semibold text-white">
              {formatDateTime(event.startsAt)}
            </p>
          </div>
          <div className="rounded-2xl border border-white/10 bg-slate-950 p-4">
            <p className="text-xs text-slate-400 uppercase">Hold Window</p>
            <p className="mt-1 text-sm font-semibold text-white">
              {event.holdMinutes} minutes
            </p>
          </div>
          <div className="rounded-2xl border border-white/10 bg-slate-950 p-4">
            <p className="text-xs text-slate-400 uppercase">Max Seats</p>
            <p className="mt-1 text-sm font-semibold text-white">
              {event.maxSeats} per booking
            </p>
          </div>
          <div className="rounded-2xl border border-white/10 bg-slate-950 p-4">
            <p className="text-xs text-slate-400 uppercase">Total Capacity</p>
            <p className="mt-1 text-sm font-semibold text-white">
              {totalSeats} seats
            </p>
          </div>
        </div>
      </section>

      <section className="mt-8 space-y-6">
        <div className="rounded-2xl border border-violet-400/30 bg-violet-500/10 py-2.5 text-center text-xs font-semibold tracking-[0.3em] text-violet-200 uppercase">
          Stage
        </div>

        {event.sections.map((section) => {
          const sectionSeats = section.rows.reduce(
            (sum, r) => sum + r.seats.length,
            0,
          );
          return (
            <div
              key={section.id}
              className="rounded-3xl border border-white/10 bg-slate-900/90 p-6"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-4">
                <div>
                  <h2 className="text-xl font-bold text-white">
                    {section.name}
                  </h2>
                  <p className="text-xs text-slate-400">
                    {section.rows.length} rows · {sectionSeats} seats
                  </p>
                </div>
                <span className="rounded-xl bg-violet-600/20 px-3.5 py-1.5 text-sm font-semibold text-violet-300">
                  {formatPoisha(section.pricePoisha)}
                </span>
              </div>

              <div className="mt-5 space-y-3">
                {section.rows.map((row) => (
                  <div
                    key={row.id}
                    className="flex flex-col gap-2 sm:flex-row sm:items-center"
                  >
                    <span className="w-16 shrink-0 text-xs font-semibold tracking-wider text-slate-300 uppercase">
                      Row {row.name}
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {row.seats.map((seat) => (
                        <span
                          key={seat.id}
                          className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-600 bg-slate-950 text-xs font-medium text-slate-200"
                        >
                          {seat.number}
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </section>
    </main>
  );
}
