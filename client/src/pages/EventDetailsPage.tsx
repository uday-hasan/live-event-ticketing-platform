import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { api } from "../api/api";
import useAuthStore from "../store/auth";
import { formatDateTime, formatPoisha } from "../utils/format";
import type {
  EventDetail,
  EventSeatsResponse,
  HoldResponse,
  RuleViolation,
} from "../types/event";

function buildEventWsUrl(eventId: string, token: string): string {
  const baseUrl =
    api.defaults.baseURL ?? import.meta.env.VITE_API_URL ?? "/api";
  const query = `eventId=${encodeURIComponent(eventId)}&token=${encodeURIComponent(token)}`;
  if (baseUrl.startsWith("http://") || baseUrl.startsWith("https://")) {
    const parsed = new URL(baseUrl);
    const wsProto = parsed.protocol === "https:" ? "wss:" : "ws:";
    return `${wsProto}//${parsed.host}/ws?${query}`;
  }
  const wsProto = window.location.protocol === "https:" ? "wss:" : "ws:";
  return `${wsProto}//${window.location.host}/ws?${query}`;
}

function formatCountdown(remainingMs: number): string {
  const totalSec = Math.max(0, Math.floor(remainingMs / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function EventDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user, token } = useAuthStore();
  const isCustomer = user?.role === "CUSTOMER";
  const isOrganizer = user?.role === "ORGANIZER";

  const [event, setEvent] = useState<EventDetail | null>(null);
  const [takenSeatIds, setTakenSeatIds] = useState<Set<string>>(new Set());
  const [selectedSeatIds, setSelectedSeatIds] = useState<string[]>([]);
  const [stolenMessages, setStolenMessages] = useState<string[]>([]);
  const [activeHold, setActiveHold] = useState<HoldResponse | null>(null);
  const [clockOffsetMs, setClockOffsetMs] = useState(0);
  const [remainingMs, setRemainingMs] = useState(0);
  const [holdExpiredBanner, setHoldExpiredBanner] = useState(false);

  const [wsStatus, setWsStatus] = useState<
    "connecting" | "live" | "reconnecting"
  >("connecting");
  const [reconnectAttempt, setReconnectAttempt] = useState(0);
  const [loading, setLoading] = useState(true);
  const [submittingHold, setSubmittingHold] = useState(false);
  const [releasingHold, setReleasingHold] = useState(false);
  const [error, setError] = useState("");
  const [violations, setViolations] = useState<RuleViolation[]>([]);

  const idempotencyKeyRef = useRef<string | null>(null);
  const lastSequenceRef = useRef<number>(0);
  const selectedRef = useRef<string[]>([]);
  selectedRef.current = selectedSeatIds;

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

  const seatLookupRef = useRef(seatLookup);
  seatLookupRef.current = seatLookup;

  const applyTakenSnapshot = useCallback((taken: Set<string>) => {
    setTakenSeatIds(taken);

    const prevSelected = selectedRef.current;
    const stolen = prevSelected.filter((sid) => taken.has(sid));
    if (stolen.length > 0) {
      const labels = stolen.map(
        (sid) => seatLookupRef.current.get(sid)?.label ?? sid,
      );
      setStolenMessages((prev) => [
        ...new Set([
          ...prev,
          `${labels.join(", ")} ${stolen.length === 1 ? "was" : "were"} just taken by someone else and removed from your selection.`,
        ]),
      ]);
      setSelectedSeatIds((curr) => curr.filter((sid) => !taken.has(sid)));
    }
  }, []);

  const loadSeats = useCallback(async () => {
    if (!id) return;
    const response = await api.get(`/events/${id}/seats`);
    const payload = (response.data.data ?? response.data) as EventSeatsResponse;

    setEvent(payload.event);
    setClockOffsetMs(new Date(payload.serverTime).getTime() - Date.now());

    const taken = new Set(
      payload.seats.filter((s) => s.taken).map((s) => s.id),
    );
    applyTakenSnapshot(taken);
  }, [id, applyTakenSnapshot]);

  const loadCurrentHold = useCallback(async () => {
    if (!id || !isCustomer) return;
    try {
      const response = await api.get("/holds/current", {
        params: { eventId: id },
      });
      const hold = (response.data.data ?? response.data) as HoldResponse;
      setClockOffsetMs(new Date(hold.serverTime).getTime() - Date.now());
      setActiveHold(hold);
      setHoldExpiredBanner(false);
    } catch (err: unknown) {
      const status = (err as { response?: { status?: number } }).response
        ?.status;
      if (status === 404) {
        setActiveHold(null);
      }
    }
  }, [id, isCustomer]);

  const initialLoad = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      await Promise.all([loadSeats(), loadCurrentHold()]);
    } catch (err: unknown) {
      const data = (
        err as { response?: { data?: { error?: string; message?: string } } }
      ).response?.data;
      setError(
        data?.error ??
          data?.message ??
          "Could not load the seat map. Please retry.",
      );
    } finally {
      setLoading(false);
    }
  }, [loadSeats, loadCurrentHold]);

  useEffect(() => {
    initialLoad();
  }, [initialLoad]);

  useEffect(() => {
    if (!id || !token) return;

    let closedByUnmount = false;
    let ws: WebSocket | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let attempt = 0;

    function connect() {
      if (closedByUnmount) return;
      setWsStatus(attempt === 0 ? "connecting" : "reconnecting");

      ws = new WebSocket(buildEventWsUrl(id!, token!));

      ws.onopen = () => {
        const wasReconnect = attempt > 0;
        attempt = 0;
        setReconnectAttempt(0);
        setWsStatus("live");
        if (wasReconnect) {
          loadSeats().catch(() => {});
          loadCurrentHold().catch(() => {});
        }
      };

      ws.onmessage = (msgEvent) => {
        try {
          const msg = JSON.parse(msgEvent.data as string) as {
            type?: string;
            sequence?: number;
            seatIds?: string[];
          };

          if (typeof msg.sequence === "number") {
            const expected = lastSequenceRef.current + 1;
            const hasGap =
              lastSequenceRef.current > 0 && msg.sequence > expected;
            lastSequenceRef.current = msg.sequence;

            if (hasGap) {
              loadSeats().catch(() => {});
              return;
            }
          }

          if (
            msg.type === "held" ||
            msg.type === "paid" ||
            msg.type === "released" ||
            msg.type === "expired" ||
            msg.type === "refunded"
          ) {
            loadSeats().catch(() => {});
          }
        } catch {}
      };

      ws.onclose = () => {
        if (closedByUnmount) return;
        attempt += 1;
        setReconnectAttempt(attempt);
        setWsStatus("reconnecting");
        const delayMs = Math.min(500 * 2 ** (attempt - 1), 5000);
        reconnectTimer = setTimeout(connect, delayMs);
      };

      ws.onerror = () => {
        ws?.close();
      };
    }

    connect();

    return () => {
      closedByUnmount = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      ws?.close();
    };
  }, [id, token, loadSeats, loadCurrentHold]);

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
        setHoldExpiredBanner(true);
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
    setStolenMessages([]);
    setHoldExpiredBanner(false);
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
    setStolenMessages([]);
    setHoldExpiredBanner(false);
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
      idempotencyKeyRef.current = null;
      navigate(`/checkout/${hold.holdId}`, { state: { initialHold: hold } });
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
          "Could not hold seats. Please check your selection.",
      );
      await loadSeats().catch(() => {});
    } finally {
      setSubmittingHold(false);
    }
  }

  async function handleReleaseHold() {
    if (!activeHold) return;
    setReleasingHold(true);
    setError("");
    try {
      await api.delete(`/holds/${activeHold.holdId}`);
      setActiveHold(null);
      await loadSeats();
    } catch (err: unknown) {
      const data = (
        err as { response?: { data?: { error?: string; message?: string } } }
      ).response?.data;
      setError(data?.error ?? data?.message ?? "Could not release hold.");
    } finally {
      setReleasingHold(false);
    }
  }

  if (loading) {
    return (
      <main
        aria-busy="true"
        className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6"
      >
        <div className="h-40 animate-pulse rounded-3xl border border-white/10 bg-slate-900" />
        <div className="h-72 animate-pulse rounded-3xl border border-white/10 bg-slate-900" />
      </main>
    );
  }

  if (!event) {
    return (
      <main className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
        <div
          role="alert"
          className="rounded-2xl border border-red-400/50 bg-red-950/60 p-5 text-sm text-red-200"
        >
          <p className="font-semibold">{error || "Event not found."}</p>
          <div className="mt-4 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={initialLoad}
              className="cursor-pointer rounded-xl bg-violet-600 px-4 py-2 text-xs font-semibold text-white hover:bg-violet-700"
            >
              Retry
            </button>
            <Link
              to={isOrganizer ? "/organizer/events" : "/events"}
              className="rounded-xl border border-slate-500 px-4 py-2 text-xs font-semibold text-slate-200 hover:text-white"
            >
              Back to events
            </Link>
          </div>
        </div>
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

  return (
    <main className="mx-auto max-w-6xl px-4 pt-6 pb-28 sm:px-6 sm:pb-12">
      {/* Top Bar */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <Link
          to={isOrganizer ? "/organizer/events" : "/events"}
          className="rounded-lg text-sm font-medium text-violet-300 hover:text-violet-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-300"
        >
          ← Back to events
        </Link>

        <div className="flex flex-wrap items-center gap-2.5">
          <span
            role="status"
            aria-live="polite"
            className={`inline-flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-semibold ${
              wsStatus === "live"
                ? "border-emerald-400/40 bg-emerald-950/60 text-emerald-200"
                : wsStatus === "reconnecting"
                  ? "border-amber-400/50 bg-amber-950/60 text-amber-200"
                  : "border-white/10 bg-slate-900 text-slate-300"
            }`}
          >
            <span
              aria-hidden="true"
              className={`h-2 w-2 rounded-full ${
                wsStatus === "live"
                  ? "bg-emerald-400"
                  : wsStatus === "reconnecting"
                    ? "animate-pulse bg-amber-400"
                    : "bg-slate-400"
              }`}
            />
            {wsStatus === "live"
              ? "Live WebSocket"
              : wsStatus === "reconnecting"
                ? `Reconnecting (${reconnectAttempt})…`
                : "Connecting…"}
          </span>

          {isOrganizer && user?.id === event.organizerId && (
            <Link
              to={`/organizer/events/${event.id}/edit`}
              className="rounded-xl bg-violet-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-violet-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-300"
            >
              Edit Event & Layout
            </Link>
          )}
        </div>
      </div>

      {/* Reconnecting Banner */}
      {wsStatus === "reconnecting" && (
        <div
          role="status"
          className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-400/50 bg-amber-950/60 px-4 py-3 text-sm text-amber-200"
        >
          <p>
            Connection lost. Reconnecting automatically—seat availability will
            sync as soon as connection returns.
          </p>
          <button
            type="button"
            onClick={() => loadSeats().catch(() => {})}
            className="cursor-pointer rounded-lg border border-amber-300/50 px-3 py-1 text-xs font-semibold text-amber-100 hover:bg-amber-900/50"
          >
            Refresh Now
          </button>
        </div>
      )}

      {/* Event Summary */}
      <section className="rounded-3xl border border-white/10 bg-slate-900 p-5 sm:p-7">
        <p className="text-xs font-semibold tracking-[0.2em] text-violet-300 uppercase">
          Seat Map
        </p>
        <h1 className="mt-1.5 text-2xl font-bold text-white sm:text-3xl">
          {event.name}
        </h1>

        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-2xl border border-white/10 bg-slate-950 p-3.5">
            <p className="text-xs text-slate-400 uppercase">Starts At</p>
            <p className="mt-1 text-sm font-semibold text-white">
              {formatDateTime(event.startsAt)}
            </p>
          </div>
          <div className="rounded-2xl border border-white/10 bg-slate-950 p-3.5">
            <p className="text-xs text-slate-400 uppercase">Hold Window</p>
            <p className="mt-1 text-sm font-semibold text-white">
              {event.holdMinutes} minutes
            </p>
          </div>
          <div className="rounded-2xl border border-white/10 bg-slate-950 p-3.5">
            <p className="text-xs text-slate-400 uppercase">Max Seats</p>
            <p className="mt-1 text-sm font-semibold text-white">
              {event.maxSeats} per order
            </p>
          </div>
          <div className="rounded-2xl border border-white/10 bg-slate-950 p-3.5">
            <p className="text-xs text-slate-400 uppercase">Available</p>
            <p className="mt-1 text-sm font-semibold text-white">
              {availableSeats} / {totalSeats}
            </p>
          </div>
        </div>

        {/* Section Quick-Jump Chips (helps 360px mobile users find sections fast) */}
        {event.sections.length > 0 && (
          <nav
            aria-label="Jump to section"
            className="mt-5 flex flex-wrap gap-2"
          >
            {event.sections.map((sec) => {
              const secFree = sec.rows.reduce(
                (acc, r) =>
                  acc + r.seats.filter((s) => !takenSeatIds.has(s.id)).length,
                0,
              );
              return (
                <a
                  key={sec.id}
                  href={`#section-${sec.id}`}
                  className="rounded-xl border border-slate-600 bg-slate-950 px-3 py-2 text-xs font-semibold text-slate-200 transition hover:border-violet-400 focus-visible:outline-2 focus-visible:outline-violet-300"
                >
                  {sec.name} · {formatPoisha(sec.pricePoisha)} ·{" "}
                  <span className="text-violet-300">{secFree} free</span>
                </a>
              );
            })}
          </nav>
        )}
      </section>

      {/* Expired Hold Notice */}
      {isCustomer && holdExpiredBanner && !activeHold && (
        <div
          role="alert"
          className="mt-5 rounded-2xl border border-amber-400/50 bg-amber-950/60 p-4 text-sm text-amber-100"
        >
          <p className="font-semibold">Your previous seat hold expired.</p>
          <p className="mt-1 text-xs text-amber-200">
            Those seats were released back on sale. Select seats below to start
            a new hold.
          </p>
        </div>
      )}

      {/* Active Hold Banner (with link to Checkout Screen) */}
      {isCustomer && activeHold && (
        <section className="mt-5 rounded-3xl border border-emerald-400/40 bg-emerald-950/50 p-5">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div>
              <p className="text-xs font-semibold tracking-[0.2em] text-emerald-300 uppercase">
                Active Hold ·{" "}
                <span className="font-mono">
                  {formatCountdown(remainingMs)}
                </span>{" "}
                left
              </p>
              <p className="mt-1 text-base font-bold text-white">
                {activeHold.seatIds.length} seat(s) held · Payable{" "}
                {formatPoisha(activeHold.pricing.payablePoisha)}
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={handleReleaseHold}
                disabled={releasingHold}
                className="cursor-pointer rounded-xl border border-red-400/50 bg-red-950/60 px-4 py-2.5 text-sm font-semibold text-red-200 hover:bg-red-900/50"
              >
                {releasingHold ? "Releasing…" : "Release Hold"}
              </button>
              <Link
                to={`/checkout/${activeHold.holdId}`}
                className="rounded-xl bg-emerald-700 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-300"
              >
                Go to Checkout →
              </Link>
            </div>
          </div>
        </section>
      )}

      {/* Stolen Seat Alert */}
      {stolenMessages.length > 0 && (
        <div
          role="alert"
          className="mt-5 rounded-2xl border border-amber-400/50 bg-amber-950/60 px-4 py-3 text-sm text-amber-100"
        >
          <p className="font-semibold">
            Some seats were taken while you browsed:
          </p>
          <ul className="mt-1 list-disc space-y-1 pl-5 text-xs">
            {stolenMessages.map((msg, i) => (
              <li key={i}>{msg}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Rule Violations & Errors */}
      {(error || violations.length > 0) && (
        <div
          role="alert"
          className="mt-5 rounded-2xl border border-red-400/50 bg-red-950/60 px-4 py-3.5 text-sm text-red-200"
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

      {/* Non-colour Accessible Legend */}
      <div className="mt-6 flex flex-wrap items-center gap-4 text-xs font-medium text-slate-300">
        <span className="inline-flex items-center gap-2">
          <span
            aria-hidden="true"
            className="flex h-6 w-6 items-center justify-center rounded-md border border-slate-500 bg-slate-950 text-[11px] text-white"
          >
            1
          </span>
          Available
        </span>
        {isCustomer && (
          <span className="inline-flex items-center gap-2">
            <span
              aria-hidden="true"
              className="flex h-6 w-6 items-center justify-center rounded-md border-2 border-violet-300 bg-violet-600 text-[11px] font-bold text-white"
            >
              ✓
            </span>
            Selected
          </span>
        )}
        {isCustomer && (
          <span className="inline-flex items-center gap-2">
            <span
              aria-hidden="true"
              className="flex h-6 w-6 items-center justify-center rounded-md border-2 border-dashed border-emerald-300 bg-emerald-700 text-[11px] font-bold text-white"
            >
              H
            </span>
            Held by you
          </span>
        )}
        <span className="inline-flex items-center gap-2">
          <span
            aria-hidden="true"
            className="flex h-6 w-6 items-center justify-center rounded-md border border-dashed border-slate-600 bg-slate-900 text-[11px] text-slate-400 line-through"
          >
            ×
          </span>
          Taken
        </span>
      </div>

      {/* Empty Seat Map State */}
      {event.sections.length === 0 ? (
        <section className="mt-6 rounded-3xl border border-white/10 bg-slate-900 p-8 text-center">
          <h2 className="text-lg font-semibold text-white">
            No seating configured yet
          </h2>
          <p className="mt-1 text-sm text-slate-300">
            The organizer has not added sections to this event yet.
          </p>
        </section>
      ) : (
        <section className="mt-6 space-y-6">
          <div className="rounded-2xl border border-violet-400/40 bg-violet-950/60 py-2.5 text-center text-xs font-semibold tracking-[0.3em] text-violet-200 uppercase">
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
                id={`section-${section.id}`}
                className="rounded-3xl border border-white/10 bg-slate-900 p-4 sm:p-6"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-4">
                  <div>
                    <h2 className="text-lg font-bold text-white sm:text-xl">
                      {section.name}
                    </h2>
                    <p className="text-xs text-slate-300">
                      {section.rows.length} rows · {sectionSeats} seats
                    </p>
                  </div>
                  <span className="rounded-xl bg-violet-600 px-3.5 py-1.5 text-sm font-semibold text-white">
                    {formatPoisha(section.pricePoisha)}
                  </span>
                </div>

                {/* Horizontally scrollable rows keep true left/right seat adjacency at 360px */}
                <div className="mt-4 space-y-3 overflow-x-auto pb-2">
                  {section.rows.map((row) => (
                    <div
                      key={row.id}
                      className="sm:flex sm:items-center sm:gap-3"
                    >
                      <span className="mb-1.5 block w-14 shrink-0 text-xs font-semibold tracking-wider text-slate-300 uppercase sm:sticky sm:left-0 sm:z-10 sm:mb-0 sm:bg-slate-900 sm:py-1">
                        Row {row.name}
                      </span>
                      <div className="grid grid-cols-5 sm:grid-cols-7 md:grid-cols-10 lg:grid-cols-12 flex-1 gap-1 sm:gap-1.5">
                        {row.seats.map((seat) => {
                          const isMine = heldSeatSet.has(seat.id);
                          const isTaken = takenSeatIds.has(seat.id);
                          const isSelected = selectedSeatIds.includes(seat.id);
                          const isViolation = violationSeatSet.has(seat.id);

                          let stateLabel = "available";
                          let badge = String(seat.number);
                          let seatStyle =
                            "border-slate-500 bg-slate-950 text-white hover:border-violet-400";

                          if (isMine) {
                            stateLabel = "held by you";
                            badge = `H${seat.number}`;
                            seatStyle =
                              "border-2 border-dashed border-emerald-300 bg-emerald-700 text-white font-bold";
                          } else if (isTaken) {
                            stateLabel = "taken";
                            badge = "×";
                            seatStyle =
                              "border-dashed border-slate-600 bg-slate-900 text-slate-400 line-through cursor-not-allowed";
                          } else if (isSelected) {
                            stateLabel = "selected";
                            badge = `✓${seat.number}`;
                            seatStyle =
                              "border-2 border-violet-300 bg-violet-600 text-white font-bold";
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
                              aria-pressed={isCustomer ? isSelected : undefined}
                              aria-label={`${section.name} Row ${row.name} Seat ${seat.number}, ${stateLabel}`}
                              onClick={() => toggleSeat(seat.id)}
                              className={`flex aspect-square w-full items-center justify-center rounded-md border text-[11px] transition sm:rounded-lg sm:text-xs focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-300 ${
                                isCustomer && !activeHold && !isTaken
                                  ? "cursor-pointer"
                                  : "cursor-default"
                              } ${seatStyle}`}
                            >
                              {badge}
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
      )}

      {/* Sticky Selection Bar (fits 360px cleanly) */}
      {isCustomer && !activeHold && (
        <section className="fixed inset-x-0 bottom-0 z-20 border-t border-white/15 bg-slate-900/95 px-4 py-3 backdrop-blur sm:static sm:mt-6 sm:rounded-3xl sm:border sm:p-5">
          <div className="mx-auto flex max-w-6xl flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div>
              <p className="text-sm font-semibold text-white">
                {selectedSeatIds.length === 0
                  ? `Select up to ${event.maxSeats} seats`
                  : `${selectedSeatIds.length} selected · Gross ${formatPoisha(selectedGrossPoisha)}`}
              </p>
              {selectedSeatIds.length > 0 && (
                <p className="mt-0.5 truncate text-xs text-slate-300">
                  {selectedSeatIds
                    .map((sid) => seatLookup.get(sid)?.label ?? sid)
                    .join(" • ")}
                </p>
              )}
            </div>

            <div className="flex items-center gap-2.5">
              {selectedSeatIds.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedSeatIds([]);
                    setViolations([]);
                    setStolenMessages([]);
                    setError("");
                  }}
                  className="cursor-pointer rounded-xl border border-slate-500 px-3.5 py-2.5 text-sm font-semibold text-slate-200 hover:text-white focus-visible:outline-2 focus-visible:outline-violet-300"
                >
                  Clear
                </button>
              )}
              <button
                type="button"
                disabled={selectedSeatIds.length === 0 || submittingHold}
                onClick={handleHoldSeats}
                className="flex-1 cursor-pointer rounded-xl bg-violet-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-violet-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-300 disabled:cursor-not-allowed disabled:bg-slate-700 disabled:text-slate-300 sm:flex-initial"
              >
                {submittingHold ? "Holding…" : "Hold & Checkout"}
              </button>
            </div>
          </div>
        </section>
      )}
    </main>
  );
}
