import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api } from "../api/api";
import useAuthStore from "../store/auth";
import { formatDateTime, formatPoisha } from "../utils/format";
import type {
  BookingRecord,
  CouponFeedback,
  EventDetail,
  EventSeatsResponse,
  HoldResponse,
  RuleViolation,
} from "../types/event";

function formatCountdown(remainingMs: number): string {
  const totalSec = Math.max(0, Math.floor(remainingMs / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function EventDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { user, token } = useAuthStore();
  const isCustomer = user?.role === "CUSTOMER";

  const [event, setEvent] = useState<EventDetail | null>(null);
  const [takenSeatIds, setTakenSeatIds] = useState<Set<string>>(new Set());
  const [selectedSeatIds, setSelectedSeatIds] = useState<string[]>([]);
  const [activeHold, setActiveHold] = useState<HoldResponse | null>(null);
  const [clockOffsetMs, setClockOffsetMs] = useState(0);
  const [remainingMs, setRemainingMs] = useState(0);

  const [couponInput, setCouponInput] = useState("");
  const [couponFeedback, setCouponFeedback] = useState<CouponFeedback | null>(
    null,
  );
  const [applyingCoupon, setApplyingCoupon] = useState(false);

  const [realtimeConnected, setRealtimeConnected] = useState(false);
  const [loading, setLoading] = useState(true);
  const [submittingHold, setSubmittingHold] = useState(false);
  const [releasingHold, setReleasingHold] = useState(false);
  const [paying, setPaying] = useState(false);
  const [error, setError] = useState("");
  const [violations, setViolations] = useState<RuleViolation[]>([]);
  const [confirmedBooking, setConfirmedBooking] =
    useState<BookingRecord | null>(null);

  const idempotencyKeyRef = useRef<string | null>(null);

  const loadSeats = useCallback(async () => {
    if (!id) return;
    const response = await api.get(`/events/${id}/seats`);
    const payload = (response.data.data ?? response.data) as EventSeatsResponse;

    setEvent(payload.event);
    setClockOffsetMs(new Date(payload.serverTime).getTime() - Date.now());

    const taken = new Set(
      payload.seats.filter((s) => s.taken).map((s) => s.id),
    );
    setTakenSeatIds(taken);
    setSelectedSeatIds((prev) => prev.filter((seatId) => !taken.has(seatId)));
  }, [id]);

  const loadCurrentHold = useCallback(async () => {
    if (!id || !isCustomer) return;
    try {
      const response = await api.get("/holds/current", {
        params: { eventId: id },
      });
      const hold = (response.data.data ?? response.data) as HoldResponse;
      setClockOffsetMs(new Date(hold.serverTime).getTime() - Date.now());
      setActiveHold(hold);
      setCouponInput(hold.couponCode ?? "");
    } catch (err: unknown) {
      const status = (err as { response?: { status?: number } }).response
        ?.status;
      if (status === 404) {
        setActiveHold(null);
      }
    }
  }, [id, isCustomer]);

  useEffect(() => {
    let active = true;
    async function init() {
      setLoading(true);
      setError("");
      try {
        await Promise.all([loadSeats(), loadCurrentHold()]);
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
    init();
    return () => {
      active = false;
    };
  }, [loadSeats, loadCurrentHold]);

  useEffect(() => {
    if (!id || !token) return;
    const baseUrl = (
      api.defaults.baseURL ??
      import.meta.env.VITE_API_URL ??
      "/api"
    ).replace(/\/$/, "");
    const streamUrl = `${baseUrl}/events/${id}/stream?token=${encodeURIComponent(token)}`;
    const source = new EventSource(streamUrl);

    source.addEventListener("connected", () => {
      setRealtimeConnected(true);
    });

    source.addEventListener("seatChange", () => {
      loadSeats().catch(() => {});
    });

    source.onerror = () => {
      setRealtimeConnected(false);
    };

    return () => {
      setRealtimeConnected(false);
      source.close();
    };
  }, [id, token, loadSeats]);

  useEffect(() => {
    if (!activeHold) {
      setRemainingMs(0);
      return;
    }

    const expiresAtMs = new Date(activeHold.expiresAt).getTime();

    function tick() {
      const left = expiresAtMs - (Date.now() + clockOffsetMs);
      if (left <= 0) {
        setRemainingMs(0);
        setActiveHold(null);
        setCouponFeedback(null);
        loadSeats().catch(() => {});
        return;
      }
      setRemainingMs(left);
    }

    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [activeHold, clockOffsetMs, loadSeats]);

  useEffect(() => {
    idempotencyKeyRef.current = null;
  }, [selectedSeatIds]);

  const seatLookup = useMemo(() => {
    const map = new Map<
      string,
      { label: string; section: string; pricePoisha: number }
    >();
    if (!event) return map;
    for (const sec of event.sections) {
      for (const row of sec.rows) {
        for (const seat of row.seats) {
          map.set(seat.id, {
            label: `${sec.name} · Row ${row.name} · Seat ${seat.number}`,
            section: sec.name,
            pricePoisha: sec.pricePoisha,
          });
        }
      }
    }
    return map;
  }, [event]);

  const violationSeatSet = useMemo(
    () => new Set(violations.flatMap((v) => v.seats)),
    [violations],
  );

  const heldSeatSet = useMemo(
    () => new Set(activeHold?.seatIds ?? []),
    [activeHold],
  );

  function toggleSeat(seatId: string) {
    if (!isCustomer || activeHold || takenSeatIds.has(seatId)) return;
    setError("");
    setViolations([]);
    setConfirmedBooking(null);
    setSelectedSeatIds((prev) =>
      prev.includes(seatId)
        ? prev.filter((sid) => sid !== seatId)
        : [...prev, seatId],
    );
  }

  async function handleHoldSeats() {
    if (!id || selectedSeatIds.length === 0) return;
    setError("");
    setViolations([]);
    setCouponFeedback(null);
    setSubmittingHold(true);

    if (!idempotencyKeyRef.current) {
      idempotencyKeyRef.current = crypto.randomUUID();
    }

    try {
      const response = await api.post(
        "/holds",
        { eventId: id, seatIds: selectedSeatIds },
        { headers: { "Idempotency-Key": idempotencyKeyRef.current } },
      );
      const hold = (response.data.data ?? response.data) as HoldResponse;
      setClockOffsetMs(new Date(hold.serverTime).getTime() - Date.now());
      setActiveHold(hold);
      setCouponInput(hold.couponCode ?? "");
      setSelectedSeatIds([]);
      idempotencyKeyRef.current = null;
      await loadSeats();
    } catch (err: unknown) {
      const data = (
        err as {
          response?: {
            data?: {
              error?: string;
              message?: string;
              details?: RuleViolation[];
            };
          };
        }
      ).response?.data;

      setViolations(Array.isArray(data?.details) ? data.details : []);
      setError(
        data?.error ??
          data?.message ??
          "Could not reach the server. Try again.",
      );
      await loadSeats().catch(() => {});
    } finally {
      setSubmittingHold(false);
    }
  }

  async function handleApplyCoupon(nextCode: string) {
    if (!activeHold) return;
    setApplyingCoupon(true);
    setError("");
    setCouponFeedback(null);
    try {
      const response = await api.post(`/holds/${activeHold.holdId}/checkout`, {
        couponCode: nextCode.trim() || undefined,
      });
      const hold = (response.data.data ?? response.data) as HoldResponse;
      setActiveHold(hold);
      setCouponInput(hold.couponCode ?? nextCode.trim().toUpperCase());
      setCouponFeedback(hold.couponFeedback ?? null);
    } catch (err: unknown) {
      const data = (
        err as { response?: { data?: { error?: string; message?: string } } }
      ).response?.data;
      setError(
        data?.error ?? data?.message ?? "Could not apply coupon. Try again.",
      );
    } finally {
      setApplyingCoupon(false);
    }
  }

  async function handleReleaseHold() {
    if (!activeHold) return;
    setReleasingHold(true);
    setError("");
    try {
      await api.delete(`/holds/${activeHold.holdId}`);
      setActiveHold(null);
      setCouponInput("");
      setCouponFeedback(null);
      await loadSeats();
    } catch (err: unknown) {
      const data = (
        err as { response?: { data?: { error?: string; message?: string } } }
      ).response?.data;
      setError(
        data?.error ??
          data?.message ??
          "Could not reach the server. Try again.",
      );
    } finally {
      setReleasingHold(false);
    }
  }

  async function handlePayHold() {
    if (!activeHold) return;
    setPaying(true);
    setError("");
    try {
      const response = await api.post("/bookings", {
        holdId: activeHold.holdId,
        ...(activeHold.couponCode ? { couponCode: activeHold.couponCode } : {}),
      });
      const booking = (response.data.data ?? response.data) as BookingRecord;
      setActiveHold(null);
      setCouponInput("");
      setCouponFeedback(null);
      setConfirmedBooking(booking);
      await loadSeats();
    } catch (err: unknown) {
      const data = (
        err as { response?: { data?: { error?: string; message?: string } } }
      ).response?.data;
      setError(
        data?.error ??
          data?.message ??
          "Could not reach the server. Try again.",
      );
      await Promise.all([loadSeats(), loadCurrentHold()]).catch(() => {});
    } finally {
      setPaying(false);
    }
  }

  if (loading) {
    return (
      <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        <div className="h-64 animate-pulse rounded-3xl border border-white/10 bg-slate-900/60" />
      </main>
    );
  }

  if (!event) {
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
  const availableSeats = totalSeats - takenSeatIds.size;

  const selectedGrossPoisha = selectedSeatIds.reduce(
    (sum, seatId) => sum + (seatLookup.get(seatId)?.pricePoisha ?? 0),
    0,
  );

  const pricing = activeHold?.pricing;

  return (
    <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <Link
          to="/events"
          className="text-sm font-medium text-violet-300 hover:text-violet-200"
        >
          ← Back to events
        </Link>

        <div className="flex items-center gap-3">
          <span className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-slate-900/90 px-3 py-1.5 text-xs font-medium text-slate-300">
            <span
              className={`h-2 w-2 rounded-full ${
                realtimeConnected
                  ? "animate-pulse bg-emerald-400"
                  : "bg-slate-500"
              }`}
            />
            {realtimeConnected ? "Live updates" : "Connecting…"}
          </span>

          {user?.role === "ORGANIZER" && user.id === event.organizerId && (
            <Link
              to={`/events/${event.id}/edit`}
              className="rounded-xl bg-violet-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-violet-700"
            >
              Edit Event & Layout
            </Link>
          )}
        </div>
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
            <p className="text-xs text-slate-400 uppercase">Availability</p>
            <p className="mt-1 text-sm font-semibold text-white">
              {availableSeats} / {totalSeats} free
            </p>
          </div>
        </div>
      </section>

      {isCustomer && activeHold && pricing && (
        <section className="mt-6 rounded-3xl border border-emerald-400/30 bg-emerald-500/10 p-6">
          <div className="flex flex-col justify-between gap-4 border-b border-emerald-400/20 pb-5 sm:flex-row sm:items-center">
            <div>
              <p className="text-xs font-semibold tracking-[0.2em] text-emerald-300 uppercase">
                Seats Held · Timer Active
              </p>
              <h2 className="mt-1 text-xl font-bold text-white">
                {activeHold.seatIds.length} seat(s) reserved for{" "}
                <span className="font-mono text-emerald-300">
                  {formatCountdown(remainingMs)}
                </span>
              </h2>
              <div className="mt-2 flex flex-wrap gap-2">
                {activeHold.seatIds.map((sid) => (
                  <span
                    key={sid}
                    className="rounded-lg border border-white/10 bg-slate-950/90 px-2.5 py-1 text-xs text-slate-200"
                  >
                    {seatLookup.get(sid)?.label ?? sid} · Net{" "}
                    {formatPoisha(pricing.netPoishaBySeat[sid] ?? 0)}
                  </span>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={handleReleaseHold}
                disabled={releasingHold || paying}
                className="cursor-pointer rounded-xl border border-red-400/40 bg-red-500/10 px-4 py-2.5 text-sm font-semibold text-red-200 transition hover:bg-red-500/20 disabled:cursor-wait"
              >
                {releasingHold ? "Releasing…" : "Release Hold"}
              </button>

              <button
                type="button"
                onClick={handlePayHold}
                disabled={paying || releasingHold}
                className="cursor-pointer rounded-xl bg-violet-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-violet-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-300 disabled:cursor-wait disabled:bg-slate-700"
              >
                {paying
                  ? "Paying…"
                  : `Pay ${formatPoisha(pricing.payablePoisha)}`}
              </button>
            </div>
          </div>

          <div className="mt-5 grid gap-6 lg:grid-cols-2">
            {/* Coupon Box */}
            <div className="rounded-2xl border border-white/10 bg-slate-950/80 p-4">
              <label
                htmlFor="coupon-code"
                className="block text-xs font-semibold tracking-wider text-slate-300 uppercase"
              >
                Promo / Coupon Code
              </label>
              <div className="mt-2 flex gap-2">
                <input
                  id="coupon-code"
                  type="text"
                  placeholder="e.g. STAGE15"
                  value={couponInput}
                  onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                  className="flex-1 rounded-xl border border-slate-600 bg-slate-900 px-3.5 py-2 text-sm text-white placeholder:text-slate-400 focus:border-violet-400 focus:outline-none"
                />
                <button
                  type="button"
                  disabled={applyingCoupon || !couponInput.trim()}
                  onClick={() => handleApplyCoupon(couponInput)}
                  className="cursor-pointer rounded-xl bg-violet-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-violet-700 disabled:cursor-not-allowed disabled:bg-slate-700 disabled:text-slate-400"
                >
                  {applyingCoupon ? "Applying…" : "Apply"}
                </button>
                {activeHold.couponCode && (
                  <button
                    type="button"
                    disabled={applyingCoupon}
                    onClick={() => {
                      setCouponInput("");
                      handleApplyCoupon("");
                    }}
                    className="cursor-pointer rounded-xl border border-slate-600 px-3 py-2 text-xs font-medium text-slate-300 hover:text-white"
                  >
                    Remove
                  </button>
                )}
              </div>

              {couponFeedback && (
                <p
                  className={`mt-2 text-xs ${
                    couponFeedback.applied
                      ? "text-emerald-300"
                      : "text-amber-300"
                  }`}
                >
                  {couponFeedback.reason}
                </p>
              )}
            </div>

            {/* Price Breakdown */}
            <dl className="space-y-2 rounded-2xl border border-white/10 bg-slate-950/80 p-4 text-sm">
              <div className="flex justify-between text-slate-300">
                <dt>Gross</dt>
                <dd>{formatPoisha(pricing.grossPoisha)}</dd>
              </div>
              <div className="flex justify-between text-emerald-300">
                <dt>Early Bird (P1 · 12% GOLD/SILVER)</dt>
                <dd>-{formatPoisha(pricing.earlyBirdPoisha)}</dd>
              </div>
              <div className="flex justify-between border-t border-white/10 pt-2 text-slate-200">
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
              <div className="flex justify-between text-slate-300">
                <dt>Service Fee (2.5%, min ৳40, max ৳150)</dt>
                <dd>{formatPoisha(pricing.feePoisha)}</dd>
              </div>
              <div className="flex justify-between text-slate-300">
                <dt>VAT (5%)</dt>
                <dd>{formatPoisha(pricing.vatPoisha)}</dd>
              </div>
              <div className="flex justify-between border-t border-white/10 pt-2 text-base font-bold text-white">
                <dt>Total Payable (rounded to BDT)</dt>
                <dd className="text-violet-300">
                  {formatPoisha(pricing.payablePoisha)}
                </dd>
              </div>
            </dl>
          </div>
        </section>
      )}

      {isCustomer && !activeHold && (
        <section className="mt-6 rounded-3xl border border-white/10 bg-slate-900/90 p-5">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div>
              <p className="text-sm font-semibold text-white">
                {selectedSeatIds.length === 0
                  ? `Select up to ${event.maxSeats} seats below to hold them for ${event.holdMinutes} minutes.`
                  : `${selectedSeatIds.length} seat(s) selected · Gross ${formatPoisha(selectedGrossPoisha)} (discounts, fee & VAT calculated on hold)`}
              </p>
              {selectedSeatIds.length > 0 && (
                <p className="mt-1 text-xs text-slate-400">
                  {selectedSeatIds
                    .map((sid) => seatLookup.get(sid)?.label ?? sid)
                    .join(" • ")}
                </p>
              )}
            </div>

            <div className="flex items-center gap-3">
              {selectedSeatIds.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedSeatIds([]);
                    setViolations([]);
                    setError("");
                  }}
                  className="cursor-pointer rounded-xl border border-slate-600 px-4 py-2.5 text-sm font-medium text-slate-300 hover:text-white"
                >
                  Clear
                </button>
              )}
              <button
                type="button"
                disabled={selectedSeatIds.length === 0 || submittingHold}
                onClick={handleHoldSeats}
                className="cursor-pointer rounded-xl bg-violet-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-violet-700 disabled:cursor-not-allowed disabled:bg-slate-700 disabled:text-slate-400"
              >
                {submittingHold ? "Holding…" : "Hold Selected Seats"}
              </button>
            </div>
          </div>
        </section>
      )}

      {isCustomer && confirmedBooking && !activeHold && (
        <section className="mt-6 rounded-3xl border border-violet-400/40 bg-violet-500/10 p-6">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div>
              <p className="text-xs font-semibold tracking-[0.2em] text-violet-300 uppercase">
                Booking Confirmed · {confirmedBooking.status}
              </p>
              <h2 className="mt-1 text-xl font-bold text-white">
                Paid {formatPoisha(confirmedBooking.payablePoisha ?? 0)} for{" "}
                {confirmedBooking.seats.length} seat(s)
              </h2>
              <div className="mt-2 flex flex-wrap gap-2">
                {confirmedBooking.seats.map((bs) => (
                  <span
                    key={bs.id}
                    className="rounded-lg border border-white/10 bg-slate-950 px-2.5 py-1 text-xs text-slate-200"
                  >
                    {bs.seat.row.section.name} · Row {bs.seat.row.name} · Seat{" "}
                    {bs.seat.number}
                    {bs.ticket ? ` (${bs.ticket.code})` : ""}
                  </span>
                ))}
              </div>
            </div>

            <Link
              to="/bookings"
              className="inline-flex items-center justify-center rounded-xl bg-violet-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-violet-700"
            >
              View My Bookings
            </Link>
          </div>
        </section>
      )}

      {(error || violations.length > 0) && (
        <div
          role="alert"
          className="mt-6 rounded-2xl border border-red-400/40 bg-red-500/10 px-5 py-4 text-sm text-red-200"
        >
          {error && <p className="font-semibold">{error}</p>}
          {violations.length > 0 && (
            <ul className="mt-2 list-disc space-y-1 pl-5 text-xs text-red-100">
              {violations.map((v, idx) => {
                const readableSeats = v.seats.map(
                  (sid) => seatLookup.get(sid)?.label ?? sid,
                );
                return (
                  <li key={`${v.rule}-${idx}`}>
                    <span className="font-semibold uppercase">[{v.rule}]</span>{" "}
                    {readableSeats.join(", ")} — {v.message}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}

      <div className="mt-6 flex flex-wrap items-center gap-4 text-xs text-slate-300">
        <span className="inline-flex items-center gap-2">
          <span className="h-4 w-4 rounded border border-slate-600 bg-slate-950" />
          Available
        </span>
        {isCustomer && (
          <span className="inline-flex items-center gap-2">
            <span className="h-4 w-4 rounded border border-violet-400 bg-violet-600" />
            Selected
          </span>
        )}
        {isCustomer && (
          <span className="inline-flex items-center gap-2">
            <span className="h-4 w-4 rounded border border-emerald-400 bg-emerald-600" />
            Held by you
          </span>
        )}
        <span className="inline-flex items-center gap-2">
          <span className="h-4 w-4 rounded border border-slate-700 bg-slate-800/60 opacity-50" />
          Taken / Held
        </span>
      </div>

      <section className="mt-6 space-y-6">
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
                      {row.seats.map((seat) => {
                        const isMine = heldSeatSet.has(seat.id);
                        const isTaken = takenSeatIds.has(seat.id);
                        const isSelected = selectedSeatIds.includes(seat.id);
                        const isViolation = violationSeatSet.has(seat.id);

                        let seatStyle =
                          "border-slate-600 bg-slate-950 text-slate-200 hover:border-violet-400";
                        if (isMine) {
                          seatStyle =
                            "border-emerald-400 bg-emerald-600 text-white font-semibold";
                        } else if (isTaken) {
                          seatStyle =
                            "border-slate-800 bg-slate-800/50 text-slate-500 cursor-not-allowed";
                        } else if (isSelected) {
                          seatStyle =
                            "border-violet-300 bg-violet-600 text-white font-semibold";
                        }

                        if (isViolation) {
                          seatStyle += " ring-2 ring-red-400";
                        }

                        return (
                          <button
                            key={seat.id}
                            type="button"
                            disabled={
                              !isCustomer || Boolean(activeHold) || isTaken
                            }
                            onClick={() => toggleSeat(seat.id)}
                            title={
                              isMine
                                ? "Held by you"
                                : isTaken
                                  ? "Taken"
                                  : `${section.name} Row ${row.name} Seat ${seat.number}`
                            }
                            className={`flex h-9 w-9 items-center justify-center rounded-lg border text-xs transition ${
                              isCustomer && !activeHold && !isTaken
                                ? "cursor-pointer"
                                : "cursor-default"
                            } ${seatStyle}`}
                          >
                            {seat.number}
                          </button>
                        );
                      })}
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
