import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api/api";
import useAuthStore from "../store/auth";
import type { EventSummary } from "../types/event";

export function OrganizerDashboardPage() {
  const user = useAuthStore((s) => s.user);
  const [events, setEvents] = useState<EventSummary[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const res = await api.get("/events");
        const list = (res.data.data ?? res.data) as EventSummary[];
        if (active) setEvents(Array.isArray(list) ? list : []);
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, []);

  const totalSeats = events.reduce(
    (sum, ev) =>
      sum +
      (ev.sections?.reduce(
        (sSum, sec) =>
          sSum + sec.rows.reduce((rSum, r) => rSum + r._count.seats, 0),
        0,
      ) ?? 0),
    0,
  );

  const upcomingCount = events.filter(
    (ev) => new Date(ev.startsAt).getTime() > Date.now(),
  ).length;

  return (
    <main className="mx-auto max-w-5xl px-4 py-8 sm:px-8">
      <p className="text-xs font-semibold tracking-[0.2em] text-violet-300 uppercase">
        Dashboard
      </p>
      <h1 className="mt-2 text-3xl font-bold text-white">
        Welcome, {user?.name}
      </h1>
      <p className="mt-1 text-sm text-slate-400">
        Manage your concert events and venue seating layouts.
      </p>

      <div className="mt-8 grid gap-4 sm:grid-cols-3">
        <div className="rounded-3xl border border-white/10 bg-slate-900/90 p-6">
          <p className="text-xs text-slate-400 uppercase">Total Events</p>
          <p className="mt-2 text-3xl font-bold text-white">
            {loading ? "—" : events.length}
          </p>
        </div>
        <div className="rounded-3xl border border-white/10 bg-slate-900/90 p-6">
          <p className="text-xs text-slate-400 uppercase">Upcoming Shows</p>
          <p className="mt-2 text-3xl font-bold text-violet-300">
            {loading ? "—" : upcomingCount}
          </p>
        </div>
        <div className="rounded-3xl border border-white/10 bg-slate-900/90 p-6">
          <p className="text-xs text-slate-400 uppercase">
            Total Seat Capacity
          </p>
          <p className="mt-2 text-3xl font-bold text-white">
            {loading ? "—" : totalSeats}
          </p>
        </div>
      </div>

      <section className="mt-8 flex flex-wrap gap-4">
        <Link
          to="/organizer/events/new"
          className="rounded-xl bg-violet-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-violet-700"
        >
          + Create New Event
        </Link>
        <Link
          to="/organizer/events"
          className="rounded-xl border border-slate-600 px-5 py-3 text-sm font-semibold text-slate-200 transition hover:border-violet-400 hover:text-white"
        >
          Manage Events
        </Link>
      </section>
    </main>
  );
}
