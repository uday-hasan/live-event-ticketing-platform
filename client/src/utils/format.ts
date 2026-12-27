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
