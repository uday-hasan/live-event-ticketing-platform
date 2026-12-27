import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { api } from "../api/api";
import { formatDateTime, formatPoisha } from "../utils/format";
import type {
  BookingRecord,
  CouponFeedback,
  EventDetail,
  EventSeatsResponse,
  HoldResponse,
} from "../types/event";

function formatCountdown(remainingMs: number): string {
  const totalSec = Math.max(0, Math.floor(remainingMs / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function CheckoutPage() {
  const { holdId } = useParams<{ holdId: string }>();
  const location = useLocation();
  const navigate = useNavigate();

  const initialHold =
    (location.state as { initialHold?: HoldResponse } | null)?.initialHold ??
    null;

  const [hold, setHold] = useState<HoldResponse | null>(initialHold);
  const [event, setEvent] = useState<EventDetail | null>(null);
  const [clockOffsetMs, setClockOffsetMs] = useState(0);
  const [remainingMs, setRemainingMs] = useState(0);

  const [couponInput, setCouponInput] = useState(initialHold?.couponCode ?? "");
  const [couponFeedback, setCouponFeedback] = useState<CouponFeedback | null>(
    null,
  );
  const [applyingCoupon, setApplyingCoupon] = useState(false);

  const [loading, setLoading] = useState(!initialHold);
  const [expired, setExpired] = useState(false);
  const [releasing, setReleasing] = useState(false);
  const [paying, setPaying] = useState(false);
  const [error, setError] = useState("");

  const loadCheckout = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const holdRes = await api.get("/holds/current");
      const current = (holdRes.data.data ?? holdRes.data) as HoldResponse;

      if (holdId && current.holdId !== holdId) {
        setHold(null);
        setExpired(true);
        return;
      }

      setHold(current);
      setCouponInput(current.couponCode ?? "");
      setClockOffsetMs(new Date(current.serverTime).getTime() - Date.now());

      const evRes = await api.get(`/events/${current.eventId}/seats`);
      const evPayload = (evRes.data.data ?? evRes.data) as EventSeatsResponse;
      setEvent(evPayload.event);
    } catch (err: unknown) {
      const status = (err as { response?: { status?: number } }).response
        ?.status;
      if (status === 404) {
        setHold(null);
        setExpired(true);
      } else {
        const data = (
          err as { response?: { data?: { error?: string; message?: string } } }
        ).response?.data;
        setError(data?.error ?? data?.message ?? "Failed to load checkout.");
      }
    } finally {
      setLoading(false);
    }
  }, [holdId]);

  useEffect(() => {
    loadCheckout();
  }, [loadCheckout]);

  useEffect(() => {
    if (!hold) {
      setRemainingMs(0);
      return;
    }

    const expiresAtMs = new Date(hold.expiresAt).getTime();

    function tick() {
      const left = expiresAtMs - (Date.now() + clockOffsetMs);
      if (left <= 0) {
        setRemainingMs(0);
        setExpired(true);
        return;
      }
      setRemainingMs(left);
    }

    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [hold, clockOffsetMs]);

  const seatLookup = useMemo(() => {
    const map = new Map<string, string>();
    if (!event) return map;
    for (const sec of event.sections) {
      for (const row of sec.rows) {
        for (const seat of row.seats) {
          map.set(
            seat.id,
            `${sec.name} · Row ${row.name} · Seat ${seat.number}`,
          );
        }
      }
    }
    return map;
  }, [event]);

  async function handleApplyCoupon(nextCode: string) {
    if (!hold) return;
    setApplyingCoupon(true);
    setError("");
    setCouponFeedback(null);
    try {
      const res = await api.post(`/holds/${hold.holdId}/checkout`, {
        couponCode: nextCode.trim() || undefined,
      });
      const updated = (res.data.data ?? res.data) as HoldResponse;
      setHold(updated);
      setCouponInput(updated.couponCode ?? nextCode.trim().toUpperCase());
      setCouponFeedback(updated.couponFeedback ?? null);
    } catch (err: unknown) {
      const status = (err as { response?: { status?: number } }).response
        ?.status;
      if (status === 404) {
        setExpired(true);
        setHold(null);
      } else {
        const data = (
          err as { response?: { data?: { error?: string; message?: string } } }
        ).response?.data;
        setError(data?.error ?? data?.message ?? "Could not apply coupon.");
      }
    } finally {
      setApplyingCoupon(false);
    }
  }

  async function handleRelease() {
    if (!hold) return;
    setReleasing(true);
    setError("");
    try {
      await api.delete(`/holds/${hold.holdId}`);
      navigate(`/events/${hold.eventId}`, { replace: true });
    } catch (err: unknown) {
      const data = (
        err as { response?: { data?: { error?: string; message?: string } } }
      ).response?.data;
      setError(data?.error ?? data?.message ?? "Could not release hold.");
      setReleasing(false);
    }
  }

  async function handlePay() {
    if (!hold) return;
    setPaying(true);
    setError("");
    try {
      const res = await api.post("/bookings", {
        holdId: hold.holdId,
        ...(hold.couponCode ? { couponCode: hold.couponCode } : {}),
      });
      const booking = (res.data.data ?? res.data) as BookingRecord;
      navigate("/bookings", {
        replace: true,
        state: { justPaidBookingId: booking.id },
      });
    } catch (err: unknown) {
      const status = (err as { response?: { status?: number } }).response
        ?.status;
      const data = (
        err as { response?: { data?: { error?: string; message?: string } } }
      ).response?.data;
      if (status === 409 && data?.message?.toLowerCase().includes("expired")) {
        setExpired(true);
        setHold(null);
      } else {
        setError(data?.error ?? data?.message ?? "Payment failed. Try again.");
      }
      setPaying(false);
    }
  }

  if (loading) {
    return (
      <main
        aria-busy="true"
        className="mx-auto max-w-3xl space-y-5 px-4 py-8 sm:px-6"
      >
        <div className="h-44 animate-pulse rounded-3xl border border-white/10 bg-slate-900" />
        <div className="h-64 animate-pulse rounded-3xl border border-white/10 bg-slate-900" />
      </main>
    );
  }

  if (expired || !hold) {
    const backTarget = hold?.eventId ? `/events/${hold.eventId}` : "/events";
    return (
      <main className="mx-auto max-w-2xl px-4 py-10 sm:px-6">
        <section
          role="alert"
          className="rounded-3xl border border-amber-400/50 bg-amber-950/60 p-6 sm:p-8"
        >
          <p className="text-xs font-semibold tracking-[0.2em] text-amber-300 uppercase">
            Hold Expired
          </p>
          <h1 className="mt-2 text-2xl font-bold text-white">
            Your seat reservation timed out
          </h1>
          <p className="mt-2 text-sm text-amber-100">
            Your reserved seats were not paid within the hold window and have
            been released back on sale. No money was charged.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link
              to={backTarget}
              className="rounded-xl bg-violet-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-violet-700 focus-visible:outline-2 focus-visible:outline-violet-300"
            >
              Return to Seat Map
            </Link>
            <Link
              to="/events"
              className="rounded-xl border border-slate-500 px-5 py-3 text-sm font-semibold text-slate-200 hover:text-white"
            >
              Browse Events
            </Link>
          </div>
        </section>
      </main>
    );
  }

  const { pricing } = hold;

  return (
    <main className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
      <Link
        to={`/events/${hold.eventId}`}
        className="text-sm font-medium text-violet-300 hover:text-violet-200 focus-visible:outline-2 focus-visible:outline-violet-300"
      >
        ← Back to seat map
      </Link>

      <section className="mt-4 rounded-3xl border border-white/10 bg-slate-900 p-5 sm:p-7">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-white/10 pb-5">
          <div>
            <p className="text-xs font-semibold tracking-[0.2em] text-violet-300 uppercase">
              Checkout
            </p>
            <h1 className="mt-1.5 text-2xl font-bold text-white">
              {event?.name ?? "Complete Your Booking"}
            </h1>
            {event && (
              <p className="mt-1 text-xs text-slate-300">
                {formatDateTime(event.startsAt)}
              </p>
            )}
          </div>

          <div
            role="timer"
            aria-live="polite"
            className="rounded-2xl border border-emerald-400/40 bg-emerald-950/60 px-4 py-2.5 text-center"
          >
            <p className="text-[11px] font-semibold tracking-wider text-emerald-300 uppercase">
              Hold Expires In
            </p>
            <p className="font-mono text-xl font-bold text-white">
              {formatCountdown(remainingMs)}
            </p>
          </div>
        </div>

        {error && (
          <p
            role="alert"
            className="mt-5 rounded-xl border border-red-400/50 bg-red-950/60 px-4 py-3 text-sm text-red-200"
          >
            {error}
          </p>
        )}

        {/* Selected Seats */}
        <div className="mt-5">
          <h2 className="text-xs font-semibold tracking-wider text-slate-300 uppercase">
            Reserved Seats ({hold.seatIds.length})
          </h2>
          <div className="mt-2.5 grid gap-2 sm:grid-cols-2">
            {hold.seatIds.map((sid) => (
              <div
                key={sid}
                className="flex items-center justify-between rounded-xl border border-white/10 bg-slate-950 px-3.5 py-2.5 text-sm"
              >
                <span className="font-medium text-white">
                  {seatLookup.get(sid) ?? sid}
                </span>
                <span className="text-xs font-semibold text-violet-300">
                  Net {formatPoisha(pricing.netPoishaBySeat[sid] ?? 0)}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Coupon Input */}
        <div className="mt-6 rounded-2xl border border-white/10 bg-slate-950 p-4">
          <label
            htmlFor="checkout-coupon"
            className="block text-xs font-semibold tracking-wider text-slate-300 uppercase"
          >
            Promo / Coupon Code
          </label>
          <div className="mt-2 flex flex-wrap gap-2">
            <input
              id="checkout-coupon"
              type="text"
              placeholder="e.g. STAGE15"
              value={couponInput}
              onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
              className="min-w-0 flex-1 rounded-xl border border-slate-500 bg-slate-900 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-400 focus:border-violet-400 focus:outline-none"
            />
            <button
              type="button"
              disabled={applyingCoupon || !couponInput.trim()}
              onClick={() => handleApplyCoupon(couponInput)}
              className="cursor-pointer rounded-xl bg-violet-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-violet-700 disabled:cursor-not-allowed disabled:bg-slate-700 disabled:text-slate-300"
            >
              {applyingCoupon ? "Applying…" : "Apply"}
            </button>
            {hold.couponCode && (
              <button
                type="button"
                disabled={applyingCoupon}
                onClick={() => {
                  setCouponInput("");
                  handleApplyCoupon("");
                }}
                className="cursor-pointer rounded-xl border border-slate-500 px-3.5 py-2.5 text-xs font-semibold text-slate-200 hover:text-white"
              >
                Remove
              </button>
            )}
          </div>
          {couponFeedback && (
            <p
              className={`mt-2 text-xs font-medium ${
                couponFeedback.applied ? "text-emerald-300" : "text-amber-300"
              }`}
            >
              {couponFeedback.reason}
            </p>
          )}
        </div>

        {/* Full Price Breakdown */}
        <dl className="mt-6 space-y-2.5 rounded-2xl border border-white/10 bg-slate-950 p-4 text-sm">
          <div className="flex justify-between text-slate-200">
            <dt>Gross</dt>
            <dd>{formatPoisha(pricing.grossPoisha)}</dd>
          </div>
          <div className="flex justify-between text-emerald-300">
            <dt>Early Bird (P1 · 12% GOLD/SILVER)</dt>
            <dd>-{formatPoisha(pricing.earlyBirdPoisha)}</dd>
          </div>
          <div className="flex justify-between border-t border-white/10 pt-2.5 font-medium text-white">
            <dt>Subtotal</dt>
            <dd>{formatPoisha(pricing.subtotalPoisha)}</dd>
          </div>
          <div className="flex justify-between text-emerald-300">
            <dt>
              Booking Discount
              {pricing.discountName
                ? ` (${pricing.discountName === "P2" ? "P2 · Group 8%" : "P3 · STAGE15"})`
                : ""}
            </dt>
            <dd>-{formatPoisha(pricing.discountPoisha)}</dd>
          </div>
          <div className="flex justify-between text-slate-200">
            <dt>Service Fee (2.5%, min ৳40, max ৳150)</dt>
            <dd>{formatPoisha(pricing.feePoisha)}</dd>
          </div>
          <div className="flex justify-between text-slate-200">
            <dt>VAT (5%)</dt>
            <dd>{formatPoisha(pricing.vatPoisha)}</dd>
          </div>
          <div className="flex justify-between border-t border-white/10 pt-3 text-base font-bold text-white">
            <dt>Payable (rounded to whole BDT)</dt>
            <dd className="text-violet-300">
              {formatPoisha(pricing.payablePoisha)}
            </dd>
          </div>
        </dl>

        {/* Actions */}
        <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={handleRelease}
            disabled={releasing || paying}
            className="cursor-pointer rounded-xl border border-red-400/50 bg-red-950/60 px-5 py-3 text-sm font-semibold text-red-200 transition hover:bg-red-900/50 focus-visible:outline-2 focus-visible:outline-red-300 disabled:cursor-wait"
          >
            {releasing ? "Releasing…" : "Release Hold"}
          </button>
          <button
            type="button"
            onClick={handlePay}
            disabled={paying || releasing}
            className="cursor-pointer rounded-xl bg-violet-600 px-6 py-3 text-sm font-semibold text-white transition hover:bg-violet-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-300 disabled:cursor-wait disabled:bg-slate-700"
          >
            {paying
              ? "Confirming Payment…"
              : `Pay ${formatPoisha(pricing.payablePoisha)}`}
          </button>
        </div>
      </section>
    </main>
  );
}
