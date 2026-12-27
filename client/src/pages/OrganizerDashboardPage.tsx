import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { api } from "../api/api";
import useAuthStore from "../store/auth";
import { formatDateTime, formatPoisha } from "../utils/format";
import type {
  BookingReportResponse,
  DailyReportRow,
  EventSummary,
  SectionReportResponse,
} from "../types/event";

function getDhakaDateString(offsetDays = 0): string {
  const target = new Date(Date.now() + offsetDays * 86_400_000);
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Dhaka",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(target);

  const y = parts.find((p) => p.type === "year")?.value ?? "2026";
  const m = parts.find((p) => p.type === "month")?.value ?? "12";
  const d = parts.find((p) => p.type === "day")?.value ?? "01";
  return `${y}-${m}-${d}`;
}

export function OrganizerDashboardPage() {
  const user = useAuthStore((s) => s.user);
  const [searchParams, setSearchParams] = useSearchParams();

  const [events, setEvents] = useState<EventSummary[]>([]);
  const [selectedEventId, setSelectedEventId] = useState(
    searchParams.get("eventId") ?? "",
  );
  const [eventsLoading, setEventsLoading] = useState(true);

  const [fromDate, setFromDate] = useState(() => getDhakaDateString(-59));
  const [toDate, setToDate] = useState(() => getDhakaDateString(0));

  const [dailyRows, setDailyRows] = useState<DailyReportRow[]>([]);
  const [sectionReport, setSectionReport] =
    useState<SectionReportResponse | null>(null);
  const [summaryLoading, setSummaryLoading] = useState(false);

  const [summaryError, setSummaryError] = useState("");

  const [emailInput, setEmailInput] = useState("");
  const [appliedEmail, setAppliedEmail] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(20);
  const [bookingReport, setBookingReport] =
    useState<BookingReportResponse | null>(null);
  const [bookingsLoading, setBookingsLoading] = useState(false);
  const [bookingsMs, setBookingsMs] = useState<number | null>(null);
  const [bookingsError, setBookingsError] = useState("");

  useEffect(() => {
    const controller = new AbortController();

    async function loadEvents() {
      setEventsLoading(true);
      try {
        const res = await api.get("/events", { signal: controller.signal });
        const list = (res.data.data ?? res.data) as EventSummary[];
        const safeList = Array.isArray(list) ? list : [];
        setEvents(safeList);

        const paramId = searchParams.get("eventId");
        if (paramId && safeList.some((e) => e.id === paramId)) {
          setSelectedEventId(paramId);
        } else if (safeList.length > 0) {
          setSelectedEventId(safeList[0].id);
        }
      } catch (err: unknown) {
        if ((err as { code?: string }).code === "ERR_CANCELED") return;
        const data = (
          err as { response?: { data?: { error?: string; message?: string } } }
        ).response?.data;
        setSummaryError(
          data?.error ?? data?.message ?? "Failed to load organizer events.",
        );
      } finally {
        if (!controller.signal.aborted) {
          setEventsLoading(false);
        }
      }
    }

    loadEvents();
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const fetchSummaryReports = useCallback(
    async (signal?: AbortSignal) => {
      if (!selectedEventId || !fromDate || !toDate) return;
      setSummaryLoading(true);
      setSummaryError("");

      try {
        const [dailyRes, sectionRes] = await Promise.all([
          api.get(`/reports/events/${selectedEventId}/daily`, {
            params: { from: fromDate, to: toDate },
            signal,
          }),
          api.get(`/reports/events/${selectedEventId}/sections`, {
            params: { from: fromDate, to: toDate },
            signal,
          }),
        ]);

        setDailyRows((dailyRes.data.data ?? dailyRes.data) as DailyReportRow[]);
        setSectionReport(
          (sectionRes.data.data ?? sectionRes.data) as SectionReportResponse,
        );
      } catch (err: unknown) {
        if ((err as { code?: string }).code === "ERR_CANCELED") return;
        const data = (
          err as { response?: { data?: { error?: string; message?: string } } }
        ).response?.data;
        setSummaryError(
          data?.error ?? data?.message ?? "Failed to load report summaries.",
        );
      } finally {
        if (!signal?.aborted) {
          setSummaryLoading(false);
        }
      }
    },
    [selectedEventId, fromDate, toDate],
  );

  useEffect(() => {
    const controller = new AbortController();
    fetchSummaryReports(controller.signal);
    return () => controller.abort();
  }, [fetchSummaryReports]);

  const fetchBookingsReport = useCallback(
    async (signal?: AbortSignal) => {
      if (!selectedEventId) return;
      setBookingsLoading(true);
      setBookingsError("");
      const started = performance.now();

      try {
        const res = await api.get(
          `/reports/events/${selectedEventId}/bookings`,
          {
            params: {
              ...(fromDate ? { from: fromDate } : {}),
              ...(toDate ? { to: toDate } : {}),
              ...(statusFilter ? { status: statusFilter } : {}),
              ...(appliedEmail ? { email: appliedEmail } : {}),
              page,
              limit,
            },
            signal,
          },
        );
        setBookingReport((res.data.data ?? res.data) as BookingReportResponse);
        setBookingsMs(Math.round(performance.now() - started));
      } catch (err: unknown) {
        if ((err as { code?: string }).code === "ERR_CANCELED") return;
        const data = (
          err as { response?: { data?: { error?: string; message?: string } } }
        ).response?.data;
        setBookingsError(
          data?.error ?? data?.message ?? "Failed to load bookings report.",
        );
      } finally {
        if (!signal?.aborted) {
          setBookingsLoading(false);
        }
      }
    },
    [
      selectedEventId,
      fromDate,
      toDate,
      statusFilter,
      appliedEmail,
      page,
      limit,
    ],
  );

  useEffect(() => {
    const controller = new AbortController();
    fetchBookingsReport(controller.signal);
    return () => controller.abort();
  }, [fetchBookingsReport]);

  function handleSelectEvent(eventId: string) {
    setSelectedEventId(eventId);
    setPage(1);
    const next = new URLSearchParams(searchParams);
    next.set("eventId", eventId);
    setSearchParams(next, { replace: true });
  }

  function applyPresetDays(days: number) {
    setFromDate(getDhakaDateString(-(days - 1)));
    setToDate(getDhakaDateString(0));
    setPage(1);
  }

  function handleEmailSearch(e: FormEvent) {
    e.preventDefault();
    setPage(1);
    setAppliedEmail(emailInput.trim());
  }

  const totalRangeRevenue = dailyRows.reduce(
    (sum, r) => sum + r.revenuePoisha,
    0,
  );
  const totalRangeBookings = dailyRows.reduce(
    (sum, r) => sum + r.bookingsCount,
    0,
  );
  const maxDailyRevenue = Math.max(1, ...dailyRows.map((r) => r.revenuePoisha));

  return (
    <main className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-8">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-semibold tracking-[0.2em] text-violet-300 uppercase">
            Organizer Dashboard & Reports
          </p>
          <h1 className="mt-1.5 text-2xl font-bold text-white sm:text-3xl">
            Welcome, {user?.name}
          </h1>
          <p className="mt-1 text-sm text-slate-300">
            Analytics in Asia/Dhaka business days · {events.length} event(s)
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <Link
            to="/organizer/events/new"
            className="rounded-xl bg-violet-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-violet-700"
          >
            + Create Event
          </Link>
          <Link
            to="/organizer/events"
            className="rounded-xl border border-slate-500 px-4 py-2.5 text-sm font-semibold text-slate-200 transition hover:border-violet-400 hover:text-white"
          >
            Manage Events
          </Link>
        </div>
      </div>

      {/* Empty Events State */}
      {!eventsLoading && events.length === 0 ? (
        <section className="rounded-3xl border border-white/10 bg-slate-900 p-8 text-center">
          <h2 className="text-xl font-semibold text-white">No events yet</h2>
          <p className="mt-2 text-sm text-slate-300">
            Create an event to start tracking revenue, occupancy, and bookings.
          </p>
          <Link
            to="/organizer/events/new"
            className="mt-5 inline-block rounded-xl bg-violet-600 px-5 py-3 text-sm font-semibold text-white hover:bg-violet-700"
          >
            Create your first event
          </Link>
        </section>
      ) : (
        <>
          {/* Event & Date Range Controls */}
          <section className="rounded-3xl border border-white/10 bg-slate-900 p-5">
            <div className="grid gap-4 md:grid-cols-4">
              <div className="md:col-span-2">
                <label
                  htmlFor="report-event"
                  className="mb-1.5 block text-xs font-semibold tracking-wider text-slate-300 uppercase"
                >
                  Event
                </label>
                <select
                  id="report-event"
                  value={selectedEventId}
                  onChange={(e) => handleSelectEvent(e.target.value)}
                  className="w-full rounded-xl border border-slate-500 bg-slate-950 px-3.5 py-2.5 text-sm text-white focus:border-violet-400 focus:outline-none"
                >
                  {events.map((ev) => (
                    <option key={ev.id} value={ev.id}>
                      {ev.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="report-from"
                  className="mb-1.5 block text-xs font-semibold tracking-wider text-slate-300 uppercase"
                >
                  From (Asia/Dhaka)
                </label>
                <input
                  id="report-from"
                  type="date"
                  value={fromDate}
                  onChange={(e) => {
                    setFromDate(e.target.value);
                    setPage(1);
                  }}
                  className="w-full rounded-xl border border-slate-500 bg-slate-950 px-3.5 py-2.5 text-sm text-white focus:border-violet-400 focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="report-to"
                  className="mb-1.5 block text-xs font-semibold tracking-wider text-slate-300 uppercase"
                >
                  To (Asia/Dhaka)
                </label>
                <input
                  id="report-to"
                  type="date"
                  value={toDate}
                  onChange={(e) => {
                    setToDate(e.target.value);
                    setPage(1);
                  }}
                  className="w-full rounded-xl border border-slate-500 bg-slate-950 px-3.5 py-2.5 text-sm text-white focus:border-violet-400 focus:outline-none"
                />
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => applyPresetDays(7)}
                  className="cursor-pointer rounded-lg border border-slate-600 bg-slate-950 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:border-violet-400"
                >
                  Last 7 days
                </button>
                <button
                  type="button"
                  onClick={() => applyPresetDays(30)}
                  className="cursor-pointer rounded-lg border border-slate-600 bg-slate-950 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:border-violet-400"
                >
                  Last 30 days
                </button>
                <button
                  type="button"
                  onClick={() => applyPresetDays(60)}
                  className="cursor-pointer rounded-lg border border-slate-600 bg-slate-950 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:border-violet-400"
                >
                  Last 60 days
                </button>
              </div>
            </div>
          </section>

          {summaryError && (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-red-400/50 bg-red-950/60 px-4 py-3 text-sm text-red-200"
            >
              <span>{summaryError}</span>
              <button
                type="button"
                onClick={fetchSummaryReports}
                className="cursor-pointer rounded-lg border border-red-300/40 px-3 py-1 text-xs font-semibold"
              >
                Retry
              </button>
            </div>
          )}

          {/* Top KPI Cards */}
          <section className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <div className="rounded-3xl border border-white/10 bg-slate-900 p-5">
              <p className="text-xs text-slate-300 uppercase">
                Payable Revenue
              </p>
              <p className="mt-2 text-2xl font-bold text-violet-300">
                {summaryLoading ? "—" : formatPoisha(totalRangeRevenue)}
              </p>
            </div>
            <div className="rounded-3xl border border-white/10 bg-slate-900 p-5">
              <p className="text-xs text-slate-300 uppercase">Paid Bookings</p>
              <p className="mt-2 text-2xl font-bold text-white">
                {summaryLoading
                  ? "—"
                  : totalRangeBookings.toLocaleString("en-US")}
              </p>
            </div>
            <div className="rounded-3xl border border-white/10 bg-slate-900 p-5">
              <p className="text-xs text-slate-300 uppercase">
                Seats Sold & Occupancy
              </p>
              <p className="mt-2 text-2xl font-bold text-white">
                {summaryLoading || !sectionReport
                  ? "—"
                  : `${sectionReport.totals.seatsSold.toLocaleString("en-US")} (${sectionReport.totals.occupancyPercent}%)`}
              </p>
            </div>
            <div className="rounded-3xl border border-white/10 bg-slate-900 p-5">
              <p className="text-xs text-slate-300 uppercase">Refunds Paid</p>
              <p className="mt-2 text-2xl font-bold text-amber-300">
                {summaryLoading || !sectionReport
                  ? "—"
                  : formatPoisha(sectionReport.totals.refundsPaidPoisha)}
              </p>
            </div>
          </section>

          {/* Report 1 & Report 2 Grid */}
          <div className="grid gap-6 lg:grid-cols-2">
            {/* Daily Revenue & Bookings */}
            <section className="rounded-3xl border border-white/10 bg-slate-900 p-5 sm:p-6">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-lg font-bold text-white">
                    Daily Revenue & Bookings
                  </h2>
                  <p className="text-xs text-slate-300">
                    Business days in Asia/Dhaka (includes zero-sale days)
                  </p>
                </div>
                <span className="text-xs font-medium text-slate-300">
                  {dailyRows.length} day(s)
                </span>
              </div>

              {summaryLoading ? (
                <div
                  aria-busy="true"
                  className="mt-4 h-64 animate-pulse rounded-2xl bg-slate-950"
                />
              ) : dailyRows.length === 0 ? (
                <p className="mt-6 text-sm text-slate-300">
                  No days in the selected range.
                </p>
              ) : (
                <>
                  {/* Mini CSS Bar Chart */}
                  <div
                    aria-label="Daily revenue chart"
                    className="mt-4 flex h-28 items-end gap-1 overflow-x-auto rounded-2xl border border-white/10 bg-slate-950 p-3"
                  >
                    {dailyRows.map((row) => {
                      const pct = Math.round(
                        (row.revenuePoisha / maxDailyRevenue) * 100,
                      );
                      return (
                        <div
                          key={row.date}
                          title={`${row.date}: ${row.bookingsCount} bookings · ${formatPoisha(row.revenuePoisha)}`}
                          className="flex h-full min-w-2 flex-1 items-end"
                        >
                          <div
                            style={{
                              height:
                                row.revenuePoisha === 0
                                  ? "2px"
                                  : `${Math.max(6, pct)}%`,
                            }}
                            className={`w-full rounded-t ${
                              row.revenuePoisha === 0
                                ? "bg-slate-700"
                                : "bg-violet-500"
                            }`}
                          />
                        </div>
                      );
                    })}
                  </div>

                  {/* Daily Table */}
                  <div className="mt-4 max-h-72 overflow-auto rounded-2xl border border-white/10">
                    <table className="w-full text-left text-xs">
                      <thead className="sticky top-0 bg-slate-950 text-slate-300 uppercase">
                        <tr>
                          <th className="px-3.5 py-2.5">Day (BDT)</th>
                          <th className="px-3.5 py-2.5 text-right">Bookings</th>
                          <th className="px-3.5 py-2.5 text-right">Revenue</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/5">
                        {dailyRows.map((row) => (
                          <tr
                            key={row.date}
                            className={
                              row.bookingsCount === 0
                                ? "bg-slate-950/60 text-slate-400"
                                : "text-white"
                            }
                          >
                            <td className="px-3.5 py-2 font-mono">
                              {row.date}
                            </td>
                            <td className="px-3.5 py-2 text-right">
                              {row.bookingsCount.toLocaleString("en-US")}
                            </td>
                            <td className="px-3.5 py-2 text-right font-semibold">
                              {formatPoisha(row.revenuePoisha)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </section>

            {/* Section Occupancy & Refunds */}
            <section className="rounded-3xl border border-white/10 bg-slate-900 p-5 sm:p-6">
              <div>
                <h2 className="text-lg font-bold text-white">
                  Section Occupancy & Refunds
                </h2>
                <p className="text-xs text-slate-300">
                  Seats sold, capacity %, and refunds paid per section
                </p>
              </div>

              {summaryLoading ? (
                <div
                  aria-busy="true"
                  className="mt-4 h-64 animate-pulse rounded-2xl bg-slate-950"
                />
              ) : !sectionReport || sectionReport.sections.length === 0 ? (
                <p className="mt-6 text-sm text-slate-300">
                  No sections found for this event.
                </p>
              ) : (
                <div className="mt-4 space-y-3">
                  {sectionReport.sections.map((sec) => (
                    <div
                      key={sec.sectionId}
                      className="rounded-2xl border border-white/10 bg-slate-950 p-4"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <h3 className="text-sm font-bold text-white">
                            {sec.name}{" "}
                            <span className="font-normal text-slate-300">
                              ({formatPoisha(sec.pricePoisha)})
                            </span>
                          </h3>
                          <p className="text-xs text-slate-300">
                            {sec.seatsSold.toLocaleString("en-US")} /{" "}
                            {sec.totalSeats.toLocaleString("en-US")} sold
                          </p>
                        </div>

                        <div className="text-right">
                          <span className="text-sm font-bold text-violet-300">
                            {sec.occupancyPercent}%
                          </span>
                          <p className="text-xs text-amber-300">
                            Refunded: {formatPoisha(sec.refundsPaidPoisha)}
                          </p>
                        </div>
                      </div>

                      <div
                        role="progressbar"
                        aria-valuenow={sec.occupancyPercent}
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-label={`${sec.name} occupancy`}
                        className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-slate-800"
                      >
                        <div
                          style={{
                            width: `${Math.min(100, sec.occupancyPercent)}%`,
                          }}
                          className="h-full rounded-full bg-violet-500"
                        />
                      </div>
                    </div>
                  ))}

                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-violet-400/30 bg-violet-950/40 px-4 py-3 text-xs font-semibold text-white">
                    <span>
                      Total:{" "}
                      {sectionReport.totals.seatsSold.toLocaleString("en-US")} /{" "}
                      {sectionReport.totals.totalSeats.toLocaleString("en-US")}{" "}
                      ({sectionReport.totals.occupancyPercent}%)
                    </span>
                    <span className="text-amber-300">
                      Refunds:{" "}
                      {formatPoisha(sectionReport.totals.refundsPaidPoisha)}
                    </span>
                  </div>
                </div>
              )}
            </section>
          </div>

          {/* Report 3: Paginated & Searchable Bookings List */}
          <section className="rounded-3xl border border-white/10 bg-slate-900 p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-white">
                  Bookings Explorer
                </h2>
                <p className="text-xs text-slate-300">
                  Search by customer email, filter by status, and paginate
                </p>
              </div>
              {bookingsMs !== null && (
                <span className="text-xs font-medium text-emerald-300">
                  Query answered in {bookingsMs} ms
                </span>
              )}
            </div>

            <form
              onSubmit={handleEmailSearch}
              className="mt-4 grid gap-3 sm:grid-cols-4"
            >
              <div className="flex gap-2 sm:col-span-2">
                <input
                  type="text"
                  aria-label="Search by customer email"
                  placeholder="Search email (e.g. test12345@customer.com)"
                  value={emailInput}
                  onChange={(e) => setEmailInput(e.target.value)}
                  className="min-w-0 flex-1 rounded-xl border border-slate-500 bg-slate-950 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-400 focus:border-violet-400 focus:outline-none"
                />
                <button
                  type="submit"
                  className="cursor-pointer rounded-xl bg-violet-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-violet-700"
                >
                  Search
                </button>
                {appliedEmail && (
                  <button
                    type="button"
                    onClick={() => {
                      setEmailInput("");
                      setAppliedEmail("");
                      setPage(1);
                    }}
                    className="cursor-pointer rounded-xl border border-slate-500 px-3 py-2.5 text-xs font-semibold text-slate-200 hover:text-white"
                  >
                    Clear
                  </button>
                )}
              </div>

              <select
                aria-label="Filter by booking status"
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value);
                  setPage(1);
                }}
                className="rounded-xl border border-slate-500 bg-slate-950 px-3.5 py-2.5 text-sm text-white focus:border-violet-400 focus:outline-none"
              >
                <option value="">All statuses</option>
                <option value="PAID">PAID</option>
                <option value="HELD">HELD</option>
                <option value="EXPIRED">EXPIRED</option>
                <option value="CANCELLED">CANCELLED</option>
                <option value="REFUNDED">REFUNDED</option>
                <option value="AMOUNT_MISMATCH">AMOUNT_MISMATCH</option>
                <option value="REFUND_REQUIRED">REFUND_REQUIRED</option>
              </select>

              <select
                aria-label="Rows per page"
                value={limit}
                onChange={(e) => {
                  setLimit(Number(e.target.value));
                  setPage(1);
                }}
                className="rounded-xl border border-slate-500 bg-slate-950 px-3.5 py-2.5 text-sm text-white focus:border-violet-400 focus:outline-none"
              >
                <option value={20}>20 per page</option>
                <option value={50}>50 per page</option>
                <option value={100}>100 per page</option>
              </select>
            </form>

            {bookingsError && (
              <div
                role="alert"
                className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-red-400/50 bg-red-950/60 px-4 py-3 text-sm text-red-200"
              >
                <span>{bookingsError}</span>
                <button
                  type="button"
                  onClick={fetchBookingsReport}
                  className="cursor-pointer rounded-lg border border-red-300/40 px-3 py-1 text-xs font-semibold"
                >
                  Retry
                </button>
              </div>
            )}

            <div className="mt-4 overflow-x-auto rounded-2xl border border-white/10">
              <table className="w-full min-w-[640px] text-left text-xs">
                <thead className="bg-slate-950 text-slate-300 uppercase">
                  <tr>
                    <th className="px-4 py-3">Customer</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Seats</th>
                    <th className="px-4 py-3 text-right">Payable</th>
                    <th className="px-4 py-3 text-right">Refunded</th>
                    <th className="px-4 py-3 text-right">Created</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {bookingsLoading ? (
                    <tr>
                      <td
                        colSpan={6}
                        className="px-4 py-8 text-center text-slate-300"
                      >
                        Loading bookings…
                      </td>
                    </tr>
                  ) : !bookingReport || bookingReport.items.length === 0 ? (
                    <tr>
                      <td
                        colSpan={6}
                        className="px-4 py-8 text-center text-slate-300"
                      >
                        No bookings match the selected filters.
                      </td>
                    </tr>
                  ) : (
                    bookingReport.items.map((item) => (
                      <tr key={item.id} className="text-slate-100">
                        <td className="px-4 py-3">
                          <p className="font-semibold text-white">
                            {item.customerEmail}
                          </p>
                          <p className="font-mono text-[11px] text-slate-400">
                            {item.id}
                          </p>
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-block rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                              item.status === "PAID"
                                ? "bg-emerald-700 text-white"
                                : "bg-slate-700 text-slate-200"
                            }`}
                          >
                            {item.status}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right">
                          {item.seatCount}
                        </td>
                        <td className="px-4 py-3 text-right font-semibold text-violet-300">
                          {formatPoisha(item.payablePoisha)}
                        </td>
                        <td className="px-4 py-3 text-right text-amber-300">
                          {formatPoisha(item.refundedPoisha)}
                        </td>
                        <td className="px-4 py-3 text-right text-slate-300">
                          {formatDateTime(item.createdAt)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {bookingReport && (
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-300">
                <span>
                  Total:{" "}
                  <strong className="text-white">
                    {bookingReport.pagination.totalItems.toLocaleString(
                      "en-US",
                    )}
                  </strong>{" "}
                  booking(s) · Page{" "}
                  <strong className="text-white">
                    {bookingReport.pagination.page}
                  </strong>{" "}
                  of{" "}
                  <strong className="text-white">
                    {bookingReport.pagination.totalPages}
                  </strong>
                </span>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={page <= 1 || bookingsLoading}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="cursor-pointer rounded-xl border border-slate-500 px-3.5 py-2 font-semibold text-slate-200 hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    ← Previous
                  </button>
                  <button
                    type="button"
                    disabled={
                      page >= bookingReport.pagination.totalPages ||
                      bookingsLoading
                    }
                    onClick={() => setPage((p) => p + 1)}
                    className="cursor-pointer rounded-xl border border-slate-500 px-3.5 py-2 font-semibold text-slate-200 hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    Next →
                  </button>
                </div>
              </div>
            )}
          </section>
        </>
      )}
    </main>
  );
}
