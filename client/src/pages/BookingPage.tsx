import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api/api";
import type { BookingRecord } from "../types/event";
import { formatDateTime, formatPoisha } from "../utils/format";

export function BookingsPage() {
  const [bookings, setBookings] = useState<BookingRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [selectedRefundSeats, setSelectedRefundSeats] = useState<
    Record<string, string[]>
  >({});
  const [refundPreview, setRefundPreview] = useState<{
    bookingId: string;
    seatIds: string[];
    refundPoisha: number;
    seats: Array<{ seatId: string; refundPoisha: number }>;
  } | null>(null);
  const [refundLoading, setRefundLoading] = useState(false);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setError("");
      try {
        const response = await api.get("/bookings");
        const list = (response.data.data ?? response.data) as BookingRecord[];
        if (active) setBookings(Array.isArray(list) ? list : []);
      } catch (err: unknown) {
        if (!active) return;
        const data = (
          err as { response?: { data?: { error?: string; message?: string } } }
        ).response?.data;
        setError(
          data?.error ??
            data?.message ??
            "Could not reach the server. Try again.",
        );
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, []);

  function toggleRefundSeat(bookingId: string, seatId: string) {
    setRefundPreview(null);
    setSelectedRefundSeats((prev) => {
      const current = prev[bookingId] ?? [];
      const next = current.includes(seatId)
        ? current.filter((id) => id !== seatId)
        : [...current, seatId];
      return { ...prev, [bookingId]: next };
    });
  }

  async function handlePreviewRefund(bookingId: string) {
    const seatIds = selectedRefundSeats[bookingId] ?? [];
    if (seatIds.length === 0) return;
    setRefundLoading(true);
    setError("");
    try {
      const res = await api.post(`/bookings/${bookingId}/refund/preview`, {
        seatIds,
      });
      setRefundPreview({ ...(res.data.data ?? res.data), bookingId, seatIds });
    } catch (err: unknown) {
      const data = (
        err as { response?: { data?: { error?: string; message?: string } } }
      ).response?.data;
      setError(data?.error ?? data?.message ?? "Could not preview refund.");
    } finally {
      setRefundLoading(false);
    }
  }

  async function handleConfirmRefund(bookingId: string) {
    const seatIds = selectedRefundSeats[bookingId] ?? [];
    if (seatIds.length === 0) return;
    setRefundLoading(true);
    setError("");
    try {
      await api.post(`/bookings/${bookingId}/refund`, { seatIds });
    } catch (err: unknown) {
      const data = (
        err as { response?: { data?: { error?: string; message?: string } } }
      ).response?.data;
      setError(data?.error ?? data?.message ?? "Could not process refund.");
      setRefundLoading(false);
      return;
    }

    setRefundPreview(null);
    setSelectedRefundSeats((prev) => ({ ...prev, [bookingId]: [] }));
    try {
      const res = await api.get("/bookings");
      setBookings((res.data.data ?? res.data) as BookingRecord[]);
    } catch {
      setError(
        "Refund processed, but the list did not update. Reload the page.",
      );
    } finally {
      setRefundLoading(false);
    }
  }

  return (
    <main className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold tracking-[0.2em] text-violet-300 uppercase">
            Tickets & Orders
          </p>
          <h1 className="mt-2 text-3xl font-bold text-white">My Bookings</h1>
          <p className="mt-1 text-sm text-slate-400">
            Your confirmed seats, payment totals, and ticket codes.
          </p>
        </div>

        <Link
          to="/events"
          className="rounded-xl border border-slate-600 px-4 py-2.5 text-sm font-semibold text-slate-200 transition hover:border-violet-400 hover:text-white"
        >
          Browse Events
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
        <div className="mt-8 space-y-4">
          {[1, 2].map((n) => (
            <div
              key={n}
              className="h-44 animate-pulse rounded-3xl border border-white/10 bg-slate-900/60"
            />
          ))}
        </div>
      ) : bookings.length === 0 ? (
        <section className="mt-8 rounded-3xl border border-white/10 bg-slate-900/90 p-10 text-center">
          <h2 className="text-xl font-semibold text-white">No bookings yet</h2>
          <p className="mt-2 text-sm text-slate-400">
            Hold seats on an event and click Pay to confirm your booking.
          </p>
          <Link
            to="/events"
            className="mt-6 inline-block rounded-xl bg-violet-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-violet-700"
          >
            Find a concert
          </Link>
        </section>
      ) : (
        <div className="mt-8 space-y-6">
          {bookings.map((booking) => {
            const selected = selectedRefundSeats[booking.id] ?? [];
            const preview =
              refundPreview?.bookingId === booking.id ? refundPreview : null;

            return (
              <article
                key={booking.id}
                className="rounded-3xl border border-white/10 bg-slate-900/90 p-6"
              >
                <div className="flex flex-wrap items-start justify-between gap-4 border-b border-white/10 pb-4">
                  <div>
                    <div className="flex items-center gap-2.5">
                      <span className="rounded-lg bg-emerald-500/15 px-2.5 py-1 text-xs font-semibold text-emerald-300">
                        {booking.status}
                      </span>
                      <span className="text-xs text-slate-400">
                        {formatDateTime(booking.event.startsAt)}
                      </span>
                    </div>
                    <h2 className="mt-2 text-xl font-bold text-white">
                      {booking.event.name}
                    </h2>
                    <p className="mt-0.5 font-mono text-xs text-slate-400">
                      Booking ID: {booking.id}
                    </p>
                  </div>

                  <div className="text-right">
                    <p className="text-xs text-slate-400 uppercase">
                      Total Paid
                    </p>
                    <p className="mt-0.5 text-2xl font-bold text-violet-300">
                      {formatPoisha(booking.payablePoisha ?? 0)}
                    </p>
                  </div>
                </div>

                <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {booking.seats.map((bs) => {
                    const refundable =
                      booking.status === "PAID" && !bs.cancelled;
                    const seatLabel = `${bs.seat.row.section.name} · Row ${bs.seat.row.name} · Seat ${bs.seat.number}`;

                    return (
                      <div
                        key={bs.id}
                        className="flex items-center justify-between gap-3 rounded-2xl border border-white/10 bg-slate-950 px-4 py-3"
                      >
                        <div className="flex items-start gap-3">
                          {refundable && (
                            <input
                              type="checkbox"
                              aria-label={`Select ${seatLabel} for refund`}
                              checked={selected.includes(bs.seat.id)}
                              disabled={refundLoading}
                              onChange={() =>
                                toggleRefundSeat(booking.id, bs.seat.id)
                              }
                              className="mt-0.5 h-4 w-4 accent-violet-500"
                            />
                          )}
                          <div>
                            <p className="text-sm font-semibold text-white">
                              {seatLabel}
                            </p>
                            <p
                              className={`mt-0.5 font-mono text-xs ${
                                bs.cancelled
                                  ? "text-slate-500 line-through"
                                  : "text-violet-300"
                              }`}
                            >
                              {bs.ticket?.code ?? "—"}
                            </p>
                            {bs.cancelled && (
                              <span className="mt-1.5 inline-block rounded-lg bg-red-500/15 px-2 py-0.5 text-xs font-semibold text-red-300">
                                Cancelled · Refunded{" "}
                                {formatPoisha(bs.refundPoisha ?? 0)}
                              </span>
                            )}
                          </div>
                        </div>
                        <span className="text-xs font-medium text-slate-300">
                          {formatPoisha(bs.netPoisha ?? 0)}
                        </span>
                      </div>
                    );
                  })}
                </div>

                {booking.status === "PAID" && selected.length > 0 && (
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-violet-400/30 bg-violet-500/10 px-4 py-3">
                    <p className="text-sm text-slate-200" aria-live="polite">
                      {selected.length}{" "}
                      {selected.length === 1 ? "seat" : "seats"} selected
                      {preview &&
                        ` · Refund amount: ${formatPoisha(preview.refundPoisha)}`}
                    </p>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => handlePreviewRefund(booking.id)}
                        disabled={refundLoading}
                        className="rounded-xl border border-slate-600 px-4 py-2 text-sm font-semibold text-slate-200 transition hover:border-violet-400 hover:text-white disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        Preview Refund
                      </button>
                      <button
                        type="button"
                        onClick={() => handleConfirmRefund(booking.id)}
                        disabled={refundLoading || !preview}
                        className="rounded-xl bg-violet-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-violet-700 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        Confirm Refund
                      </button>
                    </div>
                  </div>
                )}

                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-white/5 pt-4 text-xs text-slate-400">
                  <div className="flex flex-wrap gap-4">
                    <span>Gross: {formatPoisha(booking.grossPoisha ?? 0)}</span>
                    {(booking.earlyBirdPoisha ?? 0) > 0 && (
                      <span>
                        Early Bird: -
                        {formatPoisha(booking.earlyBirdPoisha ?? 0)}
                      </span>
                    )}
                    {(booking.discountPoisha ?? 0) > 0 && (
                      <span>
                        Discount ({booking.discountName}): -
                        {formatPoisha(booking.discountPoisha ?? 0)}
                      </span>
                    )}
                    <span>Fee: {formatPoisha(booking.feePoisha ?? 0)}</span>
                    <span>VAT: {formatPoisha(booking.vatPoisha ?? 0)}</span>
                  </div>

                  <Link
                    to={`/events/${booking.event.id}`}
                    className="font-semibold text-violet-300 hover:text-violet-200"
                  >
                    View Event →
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
