import type { RuleViolation } from "../types/event";

export function formatPoisha(poisha: number): string {
  const taka = poisha / 100;
  return `৳${taka.toLocaleString("en-BD", {
    minimumFractionDigits: poisha % 100 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

export function toDateTimeLocalValue(iso: string): string {
  const d = new Date(iso);
  const offsetMs = d.getTimezoneOffset() * 60_000;
  return new Date(d.getTime() - offsetMs).toISOString().slice(0, 16);
}

export function unwrapApiData<T>(responseData: unknown): T {
  if (
    responseData &&
    typeof responseData === "object" &&
    "data" in responseData
  ) {
    return (responseData as { data: T }).data;
  }
  return responseData as T;
}

export function extractApiError(
  err: unknown,
  fallback = "Could not reach the server. Try again.",
): string {
  const data = (
    err as { response?: { data?: { error?: string; message?: string } } }
  )?.response?.data;
  return data?.error ?? data?.message ?? fallback;
}

export function extractApiViolations(err: unknown): RuleViolation[] {
  const details = (err as { response?: { data?: { details?: unknown } } })
    ?.response?.data?.details;

  if (Array.isArray(details)) {
    return details.filter(
      (item): item is RuleViolation =>
        Boolean(item) &&
        typeof item === "object" &&
        "rule" in item &&
        "message" in item,
    );
  }
  return [];
}

export function formatCountdown(remainingMs: number): string {
  const totalSec = Math.max(0, Math.floor(remainingMs / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}
