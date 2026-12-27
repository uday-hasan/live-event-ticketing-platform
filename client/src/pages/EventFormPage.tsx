import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { api } from "../api/api";
import type { EventDetail, SectionInput } from "../types/event";
import {
  extractApiError,
  formatPoisha,
  toDateTimeLocalValue,
  unwrapApiData,
} from "../utils/format";

function getNextRowName(sections: SectionInput[]): string {
  const used = new Set(
    sections.flatMap((sec) => sec.rows.map((r) => r.name.trim().toUpperCase())),
  );

  for (let code = 65; code <= 90; code++) {
    const letter = String.fromCharCode(code);
    if (!used.has(letter)) return letter;
  }

  let idx = 1;
  while (used.has(`R${idx}`)) idx++;
  return `R${idx}`;
}

function getLayoutDuplicates(sections: SectionInput[]) {
  const sectionCounts = new Map<string, number>();
  const rowCounts = new Map<string, number>();

  for (const sec of sections) {
    const secKey = sec.name.trim().toLowerCase();
    if (secKey) {
      sectionCounts.set(secKey, (sectionCounts.get(secKey) ?? 0) + 1);
    }
    for (const row of sec.rows) {
      const rowKey = row.name.trim().toLowerCase();
      if (rowKey) {
        rowCounts.set(rowKey, (rowCounts.get(rowKey) ?? 0) + 1);
      }
    }
  }

  const duplicateSections = new Set(
    [...sectionCounts.entries()]
      .filter(([, count]) => count > 1)
      .map(([key]) => key),
  );

  const duplicateRows = new Set(
    [...rowCounts.entries()]
      .filter(([, count]) => count > 1)
      .map(([key]) => key),
  );

  return { duplicateSections, duplicateRows };
}

function createDefaultSection(
  existingSections: SectionInput[] = [],
): SectionInput {
  return {
    name: "",
    pricePoisha: 100000,
    rows: [{ name: getNextRowName(existingSections), seats: 10 }],
  };
}

export function EventFormPage() {
  const { id } = useParams<{ id: string }>();
  const isEdit = Boolean(id);
  const navigate = useNavigate();

  const [name, setName] = useState("");
  const [startsAt, setStartsAt] = useState("");
  const [holdMinutes, setHoldMinutes] = useState(8);
  const [maxSeats, setMaxSeats] = useState(6);
  const [sections, setSections] = useState<SectionInput[]>([
    createDefaultSection(),
  ]);

  const [initialLoading, setInitialLoading] = useState(isEdit);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const { duplicateSections, duplicateRows } = useMemo(
    () => getLayoutDuplicates(sections),
    [sections],
  );
  const hasDuplicates = duplicateSections.size > 0 || duplicateRows.size > 0;

  useEffect(() => {
    if (!isEdit || !id) return;
    let active = true;

    async function loadEvent() {
      setInitialLoading(true);
      setError("");
      try {
        const res = await api.get(`/events/${id}`);
        const ev = unwrapApiData<EventDetail>(res.data);
        if (!active) return;

        setName(ev.name);
        setStartsAt(toDateTimeLocalValue(ev.startsAt));
        setHoldMinutes(ev.holdMinutes);
        setMaxSeats(ev.maxSeats);
        setSections(
          ev.sections.length > 0
            ? ev.sections.map((sec) => ({
                name: sec.name,
                pricePoisha: sec.pricePoisha,
                rows: sec.rows.map((r) => ({
                  name: r.name,
                  seats: r.seats.length,
                })),
              }))
            : [createDefaultSection()],
        );
      } catch (err) {
        if (active) setError(extractApiError(err, "Failed to load event."));
      } finally {
        if (active) setInitialLoading(false);
      }
    }

    loadEvent();
    return () => {
      active = false;
    };
  }, [id, isEdit]);

  function addSection() {
    setSections((prev) => [...prev, createDefaultSection(prev)]);
  }

  function removeSection(sectionIndex: number) {
    setSections((prev) => prev.filter((_, i) => i !== sectionIndex));
  }

  function updateSectionField<K extends keyof SectionInput>(
    sectionIndex: number,
    field: K,
    value: SectionInput[K],
  ) {
    setSections((prev) =>
      prev.map((sec, i) =>
        i === sectionIndex ? { ...sec, [field]: value } : sec,
      ),
    );
  }

  function addRow(sectionIndex: number) {
    setSections((prev) => {
      const nextName = getNextRowName(prev);
      return prev.map((sec, i) =>
        i === sectionIndex
          ? { ...sec, rows: [...sec.rows, { name: nextName, seats: 10 }] }
          : sec,
      );
    });
  }

  function removeRow(sectionIndex: number, rowIndex: number) {
    setSections((prev) =>
      prev.map((sec, i) =>
        i === sectionIndex
          ? { ...sec, rows: sec.rows.filter((_, rIdx) => rIdx !== rowIndex) }
          : sec,
      ),
    );
  }

  function updateRowField(
    sectionIndex: number,
    rowIndex: number,
    field: "name" | "seats",
    value: string | number,
  ) {
    setSections((prev) =>
      prev.map((sec, i) =>
        i === sectionIndex
          ? {
              ...sec,
              rows: sec.rows.map((row, rIdx) =>
                rIdx === rowIndex ? { ...row, [field]: value } : row,
              ),
            }
          : sec,
      ),
    );
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError("");

    if (sections.length === 0) {
      setError("Please add at least one section.");
      return;
    }

    if (duplicateSections.size > 0) {
      setError("Section names must be unique within an event.");
      return;
    }

    if (duplicateRows.size > 0) {
      setError("Row names must be unique across all sections in the event.");
      return;
    }

    setSaving(true);
    try {
      const payload = {
        name: name.trim(),
        startsAt: new Date(startsAt).toISOString(),
        holdMinutes: Number(holdMinutes),
        maxSeats: Number(maxSeats),
        sections: sections.map((sec) => ({
          name: sec.name.trim(),
          pricePoisha: Number(sec.pricePoisha),
          rows: sec.rows.map((r) => ({
            name: r.name.trim(),
            seats: Number(r.seats),
          })),
        })),
      };

      const res = isEdit
        ? await api.patch(`/events/${id}`, payload)
        : await api.post("/events", payload);

      const saved = unwrapApiData<EventDetail>(res.data);
      navigate(`/events/${saved.id}`, { replace: true });
    } catch (err) {
      setError(extractApiError(err, "Could not save event. Try again."));
      setSaving(false);
    }
  }

  const totalSeats = sections.reduce(
    (sum, sec) =>
      sum + sec.rows.reduce((rSum, r) => rSum + (Number(r.seats) || 0), 0),
    0,
  );

  if (initialLoading) {
    return (
      <main className="mx-auto max-w-4xl px-4 py-10 sm:px-6">
        <div className="h-96 animate-pulse rounded-3xl border border-white/10 bg-slate-900/60" />
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-4xl px-4 py-10 sm:px-6">
      <Link
        to={isEdit ? `/events/${id}` : "/events"}
        className="text-sm font-medium text-violet-300 hover:text-violet-200"
      >
        ← {isEdit ? "Back to event" : "Back to events"}
      </Link>

      <section className="mt-4 rounded-3xl border border-white/10 bg-slate-900/90 p-6 sm:p-8">
        <p className="text-xs font-semibold tracking-[0.2em] text-violet-300 uppercase">
          {isEdit ? "Edit Event" : "New Event"}
        </p>
        <h1 className="mt-2 text-3xl font-bold text-white">
          {isEdit ? "Update event & seating" : "Create a concert event"}
        </h1>
        <p className="mt-1 text-sm text-slate-400">
          Configure event timing, booking limits, and seating sections.
        </p>

        {error && (
          <p
            role="alert"
            className="mt-5 rounded-xl border border-red-400/40 bg-red-500/10 px-4 py-3 text-sm text-red-200"
          >
            {error}
          </p>
        )}

        <form onSubmit={submit} className="mt-6 space-y-6">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label
                htmlFor="event-name"
                className="mb-1.5 block text-sm font-medium text-slate-300"
              >
                Event Name
              </label>
              <input
                id="event-name"
                required
                maxLength={100}
                placeholder="Dhaka Winter Concert"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-xl border border-slate-500 bg-slate-950 px-4 py-3 text-base text-white placeholder:text-slate-400 focus:border-violet-400 focus:ring-2 focus:ring-violet-400/50 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="starts-at"
                className="mb-1.5 block text-sm font-medium text-slate-300"
              >
                Start Date & Time
              </label>
              <input
                id="starts-at"
                type="datetime-local"
                required
                value={startsAt}
                onChange={(e) => setStartsAt(e.target.value)}
                className="w-full rounded-xl border border-slate-500 bg-slate-950 px-4 py-3 text-base text-white focus:border-violet-400 focus:ring-2 focus:ring-violet-400/50 focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="hold-minutes"
                  className="mb-1.5 block text-sm font-medium text-slate-300"
                >
                  Hold (min)
                </label>
                <input
                  id="hold-minutes"
                  type="number"
                  min={1}
                  required
                  value={holdMinutes}
                  onChange={(e) => setHoldMinutes(Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-500 bg-slate-950 px-4 py-3 text-base text-white focus:border-violet-400 focus:ring-2 focus:ring-violet-400/50 focus:outline-none"
                />
              </div>
              <div>
                <label
                  htmlFor="max-seats"
                  className="mb-1.5 block text-sm font-medium text-slate-300"
                >
                  Max Seats
                </label>
                <input
                  id="max-seats"
                  type="number"
                  min={1}
                  required
                  value={maxSeats}
                  onChange={(e) => setMaxSeats(Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-500 bg-slate-950 px-4 py-3 text-base text-white focus:border-violet-400 focus:ring-2 focus:ring-violet-400/50 focus:outline-none"
                />
              </div>
            </div>
          </div>

          <div className="border-t border-white/10 pt-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold text-white">
                  Sections & Seating
                </h2>
                <p className="text-xs text-slate-400">
                  {sections.length} section(s) · {totalSeats} total seats ·
                  Section and row names must be unique
                </p>
              </div>
              <button
                type="button"
                onClick={addSection}
                className="cursor-pointer rounded-xl border border-violet-400/40 bg-violet-500/10 px-4 py-2 text-sm font-semibold text-violet-200 transition hover:bg-violet-500/20"
              >
                + Add Section
              </button>
            </div>

            <div className="mt-4 space-y-5">
              {sections.map((section, sIdx) => {
                const isSectionDup = duplicateSections.has(
                  section.name.trim().toLowerCase(),
                );

                return (
                  <div
                    key={sIdx}
                    className="rounded-2xl border border-white/10 bg-slate-950/70 p-4 sm:p-5"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="grid flex-1 gap-4 sm:grid-cols-2">
                        <div>
                          <label className="mb-1 block text-xs font-medium text-slate-300">
                            Section Name
                          </label>
                          <input
                            required
                            placeholder="VIP"
                            value={section.name}
                            onChange={(e) =>
                              updateSectionField(sIdx, "name", e.target.value)
                            }
                            aria-invalid={isSectionDup}
                            className={`w-full rounded-xl border bg-slate-950 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-400 focus:ring-2 focus:outline-none ${
                              isSectionDup
                                ? "border-red-400 focus:border-red-400 focus:ring-red-400/40"
                                : "border-slate-500 focus:border-violet-400 focus:ring-violet-400/50"
                            }`}
                          />
                          {isSectionDup && (
                            <p className="mt-1 text-xs text-red-300">
                              Duplicate section name "{section.name.trim()}".
                            </p>
                          )}
                        </div>

                        <div>
                          <label className="mb-1 block text-xs font-medium text-slate-300">
                            Price (Poisha){" "}
                            <span className="text-violet-300">
                              · {formatPoisha(Number(section.pricePoisha) || 0)}
                            </span>
                          </label>
                          <input
                            type="number"
                            min={0}
                            required
                            value={section.pricePoisha}
                            onChange={(e) =>
                              updateSectionField(
                                sIdx,
                                "pricePoisha",
                                Number(e.target.value),
                              )
                            }
                            className="w-full rounded-xl border border-slate-500 bg-slate-950 px-3.5 py-2.5 text-sm text-white focus:border-violet-400 focus:ring-2 focus:ring-violet-400/50 focus:outline-none"
                          />
                        </div>
                      </div>

                      {sections.length > 1 && (
                        <button
                          type="button"
                          onClick={() => removeSection(sIdx)}
                          className="cursor-pointer rounded-lg px-2.5 py-1.5 text-xs font-medium text-red-300 hover:bg-red-500/10"
                        >
                          Remove Section
                        </button>
                      )}
                    </div>

                    <div className="mt-4 space-y-2.5">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold tracking-wider text-slate-400 uppercase">
                          Rows
                        </span>
                        <button
                          type="button"
                          onClick={() => addRow(sIdx)}
                          className="cursor-pointer text-xs font-semibold text-violet-300 hover:text-violet-200"
                        >
                          + Add Row
                        </button>
                      </div>

                      {section.rows.map((row, rIdx) => {
                        const isRowDup = duplicateRows.has(
                          row.name.trim().toLowerCase(),
                        );

                        return (
                          <div key={rIdx}>
                            <div className="flex items-center gap-3">
                              <input
                                required
                                placeholder="Row (e.g. A)"
                                value={row.name}
                                onChange={(e) =>
                                  updateRowField(
                                    sIdx,
                                    rIdx,
                                    "name",
                                    e.target.value,
                                  )
                                }
                                aria-invalid={isRowDup}
                                className={`w-full rounded-xl border bg-slate-900 px-3 py-2 text-sm text-white placeholder:text-slate-400 focus:outline-none ${
                                  isRowDup
                                    ? "border-red-400 focus:border-red-400"
                                    : "border-slate-600 focus:border-violet-400"
                                }`}
                              />
                              <input
                                type="number"
                                min={1}
                                max={500}
                                required
                                placeholder="Seats"
                                value={row.seats}
                                onChange={(e) =>
                                  updateRowField(
                                    sIdx,
                                    rIdx,
                                    "seats",
                                    Number(e.target.value),
                                  )
                                }
                                className="w-32 rounded-xl border border-slate-600 bg-slate-900 px-3 py-2 text-sm text-white focus:border-violet-400 focus:outline-none"
                              />
                              {section.rows.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() => removeRow(sIdx, rIdx)}
                                  aria-label="Remove row"
                                  className="cursor-pointer rounded-lg px-2.5 py-2 text-xs text-slate-400 hover:bg-red-500/10 hover:text-red-300"
                                >
                                  ✕
                                </button>
                              )}
                            </div>
                            {isRowDup && (
                              <p className="mt-1 text-xs text-red-300">
                                Row "{row.name.trim()}" is duplicated. Row names
                                must be unique across all sections.
                              </p>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <Link
              to={isEdit ? `/events/${id}` : "/events"}
              className="rounded-xl border border-slate-600 px-5 py-3 text-sm font-semibold text-slate-200 transition hover:border-white/30 hover:text-white"
            >
              Cancel
            </Link>
            <button
              type="submit"
              disabled={saving || hasDuplicates}
              className="cursor-pointer rounded-xl bg-violet-600 px-6 py-3 font-semibold text-white transition hover:bg-violet-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-300 disabled:cursor-not-allowed disabled:bg-slate-700 disabled:text-slate-400"
            >
              {saving ? "Saving…" : isEdit ? "Update Event" : "Create Event"}
            </button>
          </div>
        </form>
      </section>
    </main>
  );
}
