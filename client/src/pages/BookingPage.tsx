import { useCallback, useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { api } from "../api/api";
import type { BookingRecord } from "../types/event";
import { formatDateTime, formatPoisha } from "../utils/format";

interface RefundPreviewState {
  bookingId: string;
  seatIds: string[];
  refundPoisha: number;
  seats: Array<{ seatId: string; netPoisha: number; refundPoisha: number }>;
}

export function BookingsPage() {
  const location = useLocation();
  const justPaidId =
    (location.state as { justPaidBookingId?: string } | null)
      ?.justPaidBookingId ?? null;

  const [bookings, setBookings] = useState<BookingRecord[]>([]);
  const [selectedRefundSeats, setSelectedRefundSeats] = useState<
    Record<string, string[]>
  >({});
  const [refundPreview, setRefundPreview] = useState<RefundPreviewState | null>(
    null,
  );
  const [loading, setLoading] = useState(true);
  const [refundBusy, setRefundBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState(
    justPaidId ? "Payment confirmed! Your tickets are ready below." : "",
  );

  const loadBookings = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await api.get("/bookings");
      const list = (response.data.data ?? response.data) as BookingRecord[];
      setBookings(Array.isArray(list) ? list : []);
    } catch (err: unknown) {
      const data = (
        err as { response?: { data?: { error?: string; message?: string } } }
      ).response?.data;
      setError(data?.error ?? data?.message ?? "Could not load bookings.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadBookings();
  }, [loadBookings]);

  function toggleRefundSeat(bookingId: string, seatId: string) {
    setRefundPreview(null);
    setError("");
    setSelectedRefundSeats((prev) => {
      const curr = prev[bookingId] ?? [];
      const next = curr.includes(seatId)
        ? curr.filter((id) => id !== seatId)
        : [...curr, seatId];
      return { ...prev, [bookingId]: next };
    });
  }

  async function handlePreviewRefund(bookingId: string) {
    const seatIds = selectedRefundSeats[bookingId] ?? [];
    if (seatIds.length === 0) return;
    setRefundBusy(true);
    setError("");
    try {
      const res = await api.post(`/bookings/${bookingId}/refund/preview`, {
        seatIds,
      });
      setRefundPreview((res.data.data ?? res.data) as RefundPreviewState);
    } catch (err: unknown) {
      const data = (
        err as { response?: { data?: { error?: string; message?: string } } }
      ).response?.data;
      setError(data?.error ?? data?.message ?? "Could not preview refund.");
    } finally {
      setRefundBusy(false);
    }
  }

  async function handleConfirmRefund(bookingId: string) {
    const seatIds = selectedRefundSeats[bookingId] ?? [];
    if (seatIds.length === 0) return;
    setRefundBusy(true);
    setError("");
    try {
      const res = await api.post(`/bookings/${bookingId}/refund`, { seatIds });
      const result = (res.data.data ?? res.data) as { refundPoisha: number };
      setRefundPreview(null);
      setSelectedRefundSeats((prev) => ({ ...prev, [bookingId]: [] }));
      setNotice(
        `Cancelled ${seatIds.length} seat(s). Refund amount: ${formatPoisha(result.refundPoisha)}.`,
      );
      await loadBookings();
    } catch (err: unknown) {
      const data = (
        err as { response?: { data?: { error?: string; message?: string } } }
      ).response?.data;
      setError(data?.error ?? data?.message ?? "Could not process refund.");
    } finally {
      setRefundBusy(false);
    }
  }

  return (
    <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold tracking-[0.2em] text-violet-300 uppercase">
            Tickets & Refunds
          </p>
          <h1 className="mt-2 text-2xl font-bold text-white sm:text-3xl">
            My Bookings
          </h1>
          <p className="mt-1 text-sm text-slate-300">
            View tickets or cancel individual seats for a refund.
          </p>
        </div>

        <Link
          to="/events"
          className="rounded-xl border border-slate-500 px-4 py-2.5 text-sm font-semibold text-slate-200 hover:border-violet-400 hover:text-white"
        >
          Browse Events
        </Link>
      </div>

      {notice && (
        <p
          role="status"
          className="mt-5 rounded-xl border border-emerald-400/40 bg-emerald-950/60 px-4 py-3 text-sm text-emerald-200"
        >
          {notice}
        </p>
      )}

      {error && (
        <div
          role="alert"
          className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-400/50 bg-red-950/60 px-4 py-3 text-sm text-red-200"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={loadBookings}
            className="cursor-pointer rounded-lg border border-red-300/40 px-3 py-1 text-xs font-semibold text-red-100"
          >
            Retry
          </button>
        </div>
      )}

      {loading ? (
        <div aria-busy="true" className="mt-8 space-y-4">
          {[1, 2].map((n) => (
            <div
              key={n}
              className="h-44 animate-pulse rounded-3xl border border-white/10 bg-slate-900"
            />
          ))}
        </div>
      ) : bookings.length === 0 ? (
        <section className="mt-8 rounded-3xl border border-white/10 bg-slate-900 p-8 text-center">
          <h2 className="text-xl font-semibold text-white">No bookings yet</h2>
          <p className="mt-2 text-sm text-slate-300">
            Select seats on an event, hold them, and complete checkout.
          </p>
          <Link
            to="/events"
            className="mt-6 inline-block rounded-xl bg-violet-600 px-5 py-3 text-sm font-semibold text-white hover:bg-violet-700"
          >
            Find a concert
          </Link>
        </section>
      ) : (
        <div className="mt-8 space-y-6">
          {bookings.map((booking) => {
            const selectedForBooking = selectedRefundSeats[booking.id] ?? [];
            const activePreview =
              refundPreview?.bookingId === booking.id ? refundPreview : null;
            const canRefund =
              booking.status === "PAID" &&
              booking.seats.some((s) => !s.cancelled);

            return (
              <article
                key={booking.id}
                className="rounded-3xl border border-white/10 bg-slate-900 p-5 sm:p-6"
              >
                <div className="flex flex-wrap items-start justify-between gap-4 border-b border-white/10 pb-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span
                        className={`rounded-lg px-2.5 py-1 text-xs font-semibold ${
                          booking.status === "PAID"
                            ? "bg-emerald-700 text-white"
                            : "bg-slate-700 text-slate-200"
                        }`}
                      >
                        {booking.status}
                      </span>
                      <span className="text-xs text-slate-300">
                        {formatDateTime(booking.event.startsAt)}
                      </span>
                    </div>
                    <h2 className="mt-2 text-xl font-bold text-white">
                      {booking.event.name}
                    </h2>
                    <p className="mt-0.5 font-mono text-xs text-slate-300">
                      Booking ID: {booking.id}
                    </p>
                  </div>

                  <div className="sm:text-right">
                    <p className="text-xs text-slate-400 uppercase">
                      Total Paid
                    </p>
                    <p className="mt-0.5 text-2xl font-bold text-violet-300">
                      {formatPoisha(booking.payablePoisha ?? 0)}
                    </p>
                  </div>
                </div>

                {/* Seats (selectable for partial/full refund when PAID) */}
                <div className="mt-4 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                  {booking.seats.map((bs) => {
                    const checked = selectedForBooking.includes(bs.seatId);
                    const disabled = booking.status !== "PAID" || bs.cancelled;

                    return (
                      <label
                        key={bs.id}
                        className={`flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-sm transition ${
                          bs.cancelled
                            ? "border-dashed border-slate-600 bg-slate-950/50 text-slate-400"
                            : checked
                              ? "border-violet-400 bg-violet-950/50 text-white"
                              : "border-white/10 bg-slate-950 text-white"
                        } ${disabled ? "cursor-default" : "cursor-pointer"}`}
                      >
                        <div className="flex items-center gap-3">
                          {canRefund && (
                            <input
                              type="checkbox"
                              disabled={disabled}
                              checked={checked}
                              onChange={() =>
                                toggleRefundSeat(booking.id, bs.seatId)
                              }
                              aria-label={`Select ${bs.seat.row.section.name} Row ${bs.seat.row.name} Seat ${bs.seat.number} for cancellation`}
                              className="h-4 w-4 accent-violet-500"
                            />
                          )}
                          <div>
                            <p
                              className={`font-semibold ${bs.cancelled ? "line-through" : ""}`}
                            >
                              {bs.seat.row.section.name} · Row{" "}
                              {bs.seat.row.name} · Seat {bs.seat.number}
                            </p>
                            <p className="mt-0.5 font-mono text-xs text-violet-300">
                              {bs.cancelled
                                ? `Cancelled · Refunded ${formatPoisha(bs.refundedPoisha)}`
                                : (bs.ticket?.code ?? "—")}
                            </p>
                          </div>
                        </div>

                        <span className="text-xs font-medium text-slate-300">
                          {formatPoisha(bs.netPoisha ?? 0)}
                        </span>
                      </label>
                    );
                  })}
                </div>

                {/* Refund Preview & Confirm Bar */}
                {canRefund && selectedForBooking.length > 0 && (
                  <div className="mt-4 rounded-2xl border border-amber-400/40 bg-amber-950/40 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="text-sm text-amber-100">
                        {activePreview ? (
                          <p>
                            Refund for {activePreview.seatIds.length} seat(s):{" "}
                            <strong className="text-white">
                              {formatPoisha(activePreview.refundPoisha)}
                            </strong>{" "}
                            <span className="text-xs text-amber-200">
                              (Service fee & VAT are non-refundable)
                            </span>
                          </p>
                        ) : (
                          <p>
                            {selectedForBooking.length} seat(s) selected to
                            cancel & refund.
                          </p>
                        )}
                      </div>

                      <div className="flex flex-wrap gap-2">
                        {!activePreview ? (
                          <button
                            type="button"
                            disabled={refundBusy}
                            onClick={() => handlePreviewRefund(booking.id)}
                            className="cursor-pointer rounded-xl bg-violet-600 px-4 py-2 text-xs font-semibold text-white hover:bg-violet-700"
                          >
                            {refundBusy ? "Calculating…" : "Preview Refund"}
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={refundBusy}
                            onClick={() => handleConfirmRefund(booking.id)}
                            className="cursor-pointer rounded-xl bg-red-700 px-4 py-2 text-xs font-semibold text-white hover:bg-red-800"
                          >
                            {refundBusy
                              ? "Processing…"
                              : `Confirm Cancel & Refund ${formatPoisha(activePreview.refundPoisha)}`}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {/* Price Summary */}
                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-4 text-xs text-slate-300">
                  <div className="flex flex-wrap gap-x-4 gap-y-1">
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
                    View Seat Map →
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
