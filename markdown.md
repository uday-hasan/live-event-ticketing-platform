# Untitled prompt

---

## You

data format
{
"name": "Dhaka Winter Concert",
"start": "2027-01-15T13:00:00.000Z",
"organizerEmail": "organizer@example.com",
"holdMinutes": 8,
"maxSeats": 6,
"sections": [
{
"name": "VIP",
"pricePoisha": 350000,
"rows": [
{ "name": "A", "seats": 10 },
{ "name": "B", "seats": 10 }
]
},
{
"name": "GOLD",
"pricePoisha": 225000,
"rows": [
{ "name": "C", "seats": 12 },
{ "name": "D", "seats": 12 },
{ "name": "E", "seats": 12 },
{ "name": "F", "seats": 12 }
]
},
{
"name": "SILVER",
"pricePoisha": 127500,
"rows": [
{ "name": "G", "seats": 15 },
{ "name": "H", "seats": 15 },
{ "name": "J", "seats": 15 },
{ "name": "K", "seats": 15 },
{ "name": "L", "seats": 15 },
{ "name": "M", "seats": 15 }
]
}
]
}

schema
model Event {
id String @id @default(cuid())
name String
startsAt DateTime
holdMinutes Int
maxSeats Int
organizerId String
organizer User @relation(fields: [organizerId], references: [id])
sections Section[]
createdAt DateTime @default(now())

@@index([organizerId, startsAt])
}

model Section {
id String @id @default(cuid())
eventId String
name String
pricePoisha Int
event Event @relation(fields: [eventId], references: [id])
rows Row[]
@@unique([eventId, name])
}

model Row {
id String @id @default(cuid())
sectionId String
name String
section Section @relation(fields: [sectionId], references: [id])
seats Seat[]
@@unique([sectionId, name])
@@index([sectionId])
}

model Seat {
id String @id
eventId String
rowId String
number Int
row Row @relation(fields: [rowId], references: [id])
@@unique([rowId, number])
@@index([eventId])
}

event service
import { prisma } from "../../lib/prisma.js";

import { HttpError } from "../../middleware/error.js";
import type { EventInput } from "./event.schema.js";
import type { AuthUser } from "../../middleware/auth.js";

const EventService = {
createEvent: async (input: EventInput) => {
const event = await prisma.event.create({
data: input,
});
return event;
},

getEvents: async (user?: AuthUser) => {
let organizerId: string | undefined;
if (user?.role === "ORGANIZER") {
organizerId = user.id;
}

    const events = await prisma.event.findMany({
      ...(organizerId ? { where: { organizerId } } : {}),
      select: {
        id: true,
        name: true,
        startsAt: true,
        holdMinutes: true,
        maxSeats: true,
      },
      orderBy: { startsAt: "asc" },
    });
    return events;

},
getEventById: async (id: string, user?: AuthUser) => {
let organizerId: string | undefined;
if (user?.role === "ORGANIZER") {
organizerId = user.id;
}
const event = await prisma.event.findUnique({
where: { id, ...(organizerId ? { organizerId } : {}) },
});
if (!event) {
throw new HttpError(404, "Event not found");
}
return event;
},
};

export default EventService;

import type { Request, Response } from "express";
import { eventSchema } from "./event.schema.js";
import { catchAsync } from "../../lib/catchAsync.js";
import { sendResponse } from "../../lib/sendResponse.js";
import EventService from "./event.service.js";

const EventController = {
createEvent: catchAsync(async (req: Request, res: Response) => {
const user = req.user;
const input = eventSchema.parse({ ...req.body, organizerId: user?.id });
const result = await EventService.createEvent(input);
sendResponse(res, {
statusCode: 201,
message: "Event created successfully",
data: result,
});
}),
getEvents: catchAsync(async (req: Request, res: Response) => {
const user = req.user;
const result = await EventService.getEvents(user);
sendResponse(res, {
statusCode: 200,
message: "Events retrieved successfully",
data: result,
});
}),
getEventById: catchAsync(async (req: Request, res: Response) => {
const user = req.user;
const { id } = req.params;
const result = await EventService.getEventById(id as string, user);
sendResponse(res, {
statusCode: 200,
message: "Event retrieved successfully",
data: result,
});
}),
};

export default EventController;
import { Router } from "express";
import EventController from "./event.controller.js";
import auth from "../../middleware/auth.js";

const eventRoutes = Router();
eventRoutes.post("/", auth("ORGANIZER"), EventController.createEvent);
eventRoutes.get("/", auth("CUSTOMER", "ORGANIZER"), EventController.getEvents);
eventRoutes.get(
"/:id",
auth("CUSTOMER", "ORGANIZER"),
EventController.getEventById,
);
export default eventRoutes;
import { z } from "zod";

export const eventSchema = z.object({
name: z.string().trim().min(1).max(100),
startsAt: z.coerce.date(),
holdMinutes: z.number().int().positive(),
maxSeats: z.number().int().positive(),
organizerId: z.string(),
});

export type EventInput = z.infer<typeof eventSchema>;

update my implementation, so that organizer can create, update events.

after that create a fronend(react, vite, typescript).

follow below signin page for how you call api and color design
import { useState, type FormEvent, type InputHTMLAttributes } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { api } from "../api/api";
import useAuthStore from "../store/auth";

type FieldProps = InputHTMLAttributes<HTMLInputElement> & { label: string };

function Field({ label, id, children, ...props }: FieldProps) {
return (
<div>
<label
        htmlFor={id}
        className="mb-1.5 block text-sm font-medium text-slate-300"
      >
{label}
</label>
<div className="relative">
<input
id={id}
required
className="w-full rounded-xl border border-slate-500 bg-slate-950 px-4 py-3 text-base text-white placeholder:text-slate-400 focus:border-violet-400 focus:ring-2 focus:ring-violet-400/50 focus:outline-none"
{...props}
/>
{children}
</div>
</div>
);
}

export function SignInPage() {
const [params, setParams] = useSearchParams();
// The mode comes from the URL, so the header's "Register" link always works.
const isRegister = params.get("mode") === "register";

const [name, setName] = useState("");
const [email, setEmail] = useState("");
const [password, setPassword] = useState("");
const [showPassword, setShowPassword] = useState(false);
const [error, setError] = useState("");
const [loading, setLoading] = useState(false);
const setAuth = useAuthStore((state) => state.setAuth);
const navigate = useNavigate();

function switchMode() {
const next = new URLSearchParams(params);
if (isRegister) next.delete("mode");
else next.set("mode", "register");
setParams(next, { replace: true });
setError("");
}

async function submit(event: FormEvent) {
event.preventDefault();
setError("");
setLoading(true);
try {
const response = await api.post(
isRegister ? "/auth/register" : "/auth/login",
{
email,
password,
...(isRegister ? { name } : {}),
},
);
setAuth(response.data.token, response.data.user);

      // Only go back to a page inside this app, never to another website.
      const returnTo = params.get("returnTo");
      const isLocal = returnTo?.startsWith("/") && !returnTo.startsWith("//");
      navigate(isLocal ? returnTo! : "/events", { replace: true });
    } catch (err: unknown) {
      const data = (
        err as { response?: { data?: { error?: string; message?: string } } }
      ).response?.data;
      setError(
        data?.error ??
          data?.message ??
          "Could not reach the server. Try again.",
      );
      setLoading(false);
    }

}

return (
<main className="relative flex min-h-[calc(100dvh-5rem)] items-center justify-center overflow-hidden px-4 py-10">
<section className="relative w-full max-w-md rounded-3xl border border-white/10 bg-slate-900/90 p-6  sm:p-8">
<p className="text-xs font-semibold tracking-[0.2em] text-violet-300 uppercase">
Concert Seats
</p>
<h1 className="mt-2 text-3xl font-bold text-white">
{isRegister ? "Create your account" : "Welcome back"}
</h1>
<p className="mt-2 text-sm text-slate-400">
{isRegister
? "Register to book your seats."
: "Sign in to continue to your seats."}
</p>

        {error && (
          <p
            role="alert"
            className="mt-5 rounded-xl border border-red-400/40 bg-red-500/10 px-4 py-3 text-sm text-red-200"
          >
            {error}
          </p>
        )}

        <form onSubmit={submit} className="mt-6 space-y-4">
          {isRegister && (
            <Field
              id="name"
              label="Name"
              autoComplete="name"
              minLength={2}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          )}
          <Field
            id="email"
            label="Email"
            type="email"
            autoComplete="email"
            placeholder="you@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <Field
            id="password"
            label="Password"
            type={showPassword ? "text" : "password"}
            autoComplete={isRegister ? "new-password" : "current-password"}
            minLength={isRegister ? 8 : undefined}
            placeholder={isRegister ? "At least 8 characters" : undefined}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          >
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              aria-pressed={showPassword}
              aria-label="Show password"
              className="absolute inset-y-1 right-1 cursor-pointer rounded-lg bg-slate-950 px-3 text-sm font-medium text-violet-300 hover:text-violet-200 focus-visible:outline-2 focus-visible:outline-violet-400"
            >
              {showPassword ? "Hide" : "Show"}
            </button>
          </Field>

          <button
            type="submit"
            disabled={loading}
            className="w-full cursor-pointer rounded-xl bg-violet-600 px-4 py-3 font-semibold text-white transition hover:bg-violet-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-300 disabled:cursor-wait disabled:bg-slate-700"
          >
            {loading
              ? "Please wait…"
              : isRegister
                ? "Create account"
                : "Sign in"}
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-slate-400">
          {isRegister ? "Already have an account?" : "New here?"}{" "}
          <button
            type="button"
            onClick={switchMode}
            className="cursor-pointer font-semibold text-violet-300 underline underline-offset-4 hover:text-violet-200"
          >
            {isRegister ? "Sign in" : "Create an account"}
          </button>
        </p>
      </section>
    </main>

);
}

---

## AI Studio

Here is the updated backend implementation supporting nested **Sections, Rows, and Seats** on create and update, followed by a complete **React + Vite + TypeScript** frontend matching your `SignInPage` API pattern and slate/violet design system.

---

## Part 1: Backend Updates

### 1. `src/modules/event/event.schema.ts`

- Supports both `startsAt` and `start` (matching your JSON data format).
- Validates nested `sections` → `rows` → `seats` (count) and prevents duplicate section/row names before hitting Prisma.
- Adds `updateEventSchema` for partial updates (metadata only, or metadata + seating layout).

```ts
import { z } from "zod";

const rowInputSchema = z.object({
  name: z.string().trim().min(1, "Row name is required").max(20),
  seats: z.number().int().min(1, "At least 1 seat per row").max(500),
});

const sectionInputSchema = z
  .object({
    name: z.string().trim().min(1, "Section name is required").max(50),
    pricePoisha: z.number().int().min(0, "Price must be 0 or greater"),
    rows: z.array(rowInputSchema).min(1, "Each section needs at least 1 row"),
  })
  .superRefine((section, ctx) => {
    const seenRows = new Set<string>();
    section.rows.forEach((row, idx) => {
      const key = row.name.toLowerCase();
      if (seenRows.has(key)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `Duplicate row name "${row.name}" in section "${section.name}"`,
          path: ["rows", idx, "name"],
        });
      }
      seenRows.add(key);
    });
  });

const sectionsArraySchema = z
  .array(sectionInputSchema)
  .min(1, "At least 1 section is required")
  .superRefine((sections, ctx) => {
    const seenSections = new Set<string>();
    sections.forEach((section, idx) => {
      const key = section.name.toLowerCase();
      if (seenSections.has(key)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `Duplicate section name "${section.name}"`,
          path: [idx, "name"],
        });
      }
      seenSections.add(key);
    });
  });

function normalizeStartField(val: unknown) {
  if (val && typeof val === "object" && !Array.isArray(val)) {
    const obj = val as Record<string, unknown>;
    if (obj.startsAt === undefined && obj.start !== undefined) {
      return { ...obj, startsAt: obj.start };
    }
  }
  return val;
}

export const eventSchema = z.preprocess(
  normalizeStartField,
  z.object({
    name: z.string().trim().min(1).max(100),
    startsAt: z.coerce.date(),
    holdMinutes: z.number().int().positive(),
    maxSeats: z.number().int().positive(),
    organizerId: z.string().min(1),
    sections: sectionsArraySchema,
  }),
);

export const updateEventSchema = z.preprocess(
  normalizeStartField,
  z
    .object({
      name: z.string().trim().min(1).max(100).optional(),
      startsAt: z.coerce.date().optional(),
      holdMinutes: z.number().int().positive().optional(),
      maxSeats: z.number().int().positive().optional(),
      sections: sectionsArraySchema.optional(),
    })
    .refine((data) => Object.values(data).some((v) => v !== undefined), {
      message: "At least one field must be provided to update",
    }),
);

export type EventInput = z.infer<typeof eventSchema>;
export type UpdateEventInput = z.infer<typeof updateEventSchema>;
```

---

### 2. `src/modules/event/event.service.ts`

- Uses `prisma.$transaction` to create the `Event`, `Section`s, `Row`s, and bulk-create `Seat`s (`id: randomUUID()`, since `Seat.id` has no `@default` in your schema).
- In `updateEvent`, verifies ownership (`403` if another organizer) and replaces sections/rows/seats in order (`Seat` → `Row` → `Section`) when `sections` is provided.
- Includes `sections` → `rows` → `seats` in `getEventById` and section summaries in `getEvents`.

```ts
import { randomUUID } from "node:crypto";
import { prisma } from "../../lib/prisma.js";
import { HttpError } from "../../middleware/error.js";
import type { EventInput, UpdateEventInput } from "./event.schema.js";
import type { AuthUser } from "../../middleware/auth.js";

const eventDetailInclude = {
  sections: {
    orderBy: { pricePoisha: "desc" as const },
    include: {
      rows: {
        orderBy: { name: "asc" as const },
        include: {
          seats: {
            orderBy: { number: "asc" as const },
          },
        },
      },
    },
  },
};

async function createSeatingTree(
  tx: Parameters<Parameters<typeof prisma.$transaction>[0]>[0],
  eventId: string,
  sections: EventInput["sections"],
) {
  const seatsToCreate: {
    id: string;
    eventId: string;
    rowId: string;
    number: number;
  }[] = [];

  for (const sectionInput of sections) {
    const section = await tx.section.create({
      data: {
        eventId,
        name: sectionInput.name,
        pricePoisha: sectionInput.pricePoisha,
      },
    });

    for (const rowInput of sectionInput.rows) {
      const row = await tx.row.create({
        data: {
          sectionId: section.id,
          name: rowInput.name,
        },
      });

      for (let num = 1; num <= rowInput.seats; num++) {
        seatsToCreate.push({
          id: randomUUID(),
          eventId,
          rowId: row.id,
          number: num,
        });
      }
    }
  }

  if (seatsToCreate.length > 0) {
    await tx.seat.createMany({ data: seatsToCreate });
  }
}

const EventService = {
  createEvent: async (input: EventInput) => {
    const { sections, ...eventData } = input;

    return prisma.$transaction(async (tx) => {
      const event = await tx.event.create({
        data: eventData,
      });

      await createSeatingTree(tx, event.id, sections);

      return tx.event.findUniqueOrThrow({
        where: { id: event.id },
        include: eventDetailInclude,
      });
    });
  },

  updateEvent: async (
    id: string,
    organizerId: string,
    input: UpdateEventInput,
  ) => {
    const existing = await prisma.event.findUnique({ where: { id } });
    if (!existing) {
      throw new HttpError(404, "Event not found");
    }
    if (existing.organizerId !== organizerId) {
      throw new HttpError(403, "You are not allowed to update this event");
    }

    const { sections, ...eventUpdates } = input;

    try {
      return await prisma.$transaction(async (tx) => {
        if (Object.keys(eventUpdates).length > 0) {
          await tx.event.update({
            where: { id },
            data: {
              ...(eventUpdates.name !== undefined && {
                name: eventUpdates.name,
              }),
              ...(eventUpdates.startsAt !== undefined && {
                startsAt: eventUpdates.startsAt,
              }),
              ...(eventUpdates.holdMinutes !== undefined && {
                holdMinutes: eventUpdates.holdMinutes,
              }),
              ...(eventUpdates.maxSeats !== undefined && {
                maxSeats: eventUpdates.maxSeats,
              }),
            },
          });
        }

        if (sections !== undefined) {
          await tx.seat.deleteMany({ where: { eventId: id } });
          await tx.row.deleteMany({ where: { section: { eventId: id } } });
          await tx.section.deleteMany({ where: { eventId: id } });
          await createSeatingTree(tx, id, sections);
        }

        return tx.event.findUniqueOrThrow({
          where: { id },
          include: eventDetailInclude,
        });
      });
    } catch (err: unknown) {
      const code = (err as { code?: string }).code;
      if (code === "P2003") {
        throw new HttpError(
          409,
          "Cannot replace seating layout because tickets or holds exist for this event",
        );
      }
      throw err;
    }
  },

  getEvents: async (user?: AuthUser) => {
    const organizerId = user?.role === "ORGANIZER" ? user.id : undefined;

    return prisma.event.findMany({
      ...(organizerId ? { where: { organizerId } } : {}),
      select: {
        id: true,
        name: true,
        startsAt: true,
        holdMinutes: true,
        maxSeats: true,
        organizerId: true,
        sections: {
          orderBy: { pricePoisha: "desc" },
          select: {
            id: true,
            name: true,
            pricePoisha: true,
            rows: {
              select: {
                id: true,
                _count: { select: { seats: true } },
              },
            },
          },
        },
      },
      orderBy: { startsAt: "asc" },
    });
  },

  getEventById: async (id: string, user?: AuthUser) => {
    const event = await prisma.event.findUnique({
      where: { id },
      include: eventDetailInclude,
    });

    if (!event) {
      throw new HttpError(404, "Event not found");
    }
    if (user?.role === "ORGANIZER" && event.organizerId !== user.id) {
      throw new HttpError(404, "Event not found");
    }

    return event;
  },
};

export default EventService;
```

---

### 3. `src/modules/event/event.controller.ts`

```ts
import type { Request, Response } from "express";
import { eventSchema, updateEventSchema } from "./event.schema.js";
import { catchAsync } from "../../lib/catchAsync.js";
import { sendResponse } from "../../lib/sendResponse.js";
import { HttpError } from "../../middleware/error.js";
import EventService from "./event.service.js";

const EventController = {
  createEvent: catchAsync(async (req: Request, res: Response) => {
    const user = req.user;
    if (!user) throw new HttpError(401, "Unauthorized");

    const input = eventSchema.parse({ ...req.body, organizerId: user.id });
    const result = await EventService.createEvent(input);

    sendResponse(res, {
      statusCode: 201,
      message: "Event created successfully",
      data: result,
    });
  }),

  updateEvent: catchAsync(async (req: Request, res: Response) => {
    const user = req.user;
    if (!user) throw new HttpError(401, "Unauthorized");

    const { id } = req.params;
    const input = updateEventSchema.parse(req.body);
    const result = await EventService.updateEvent(id as string, user.id, input);

    sendResponse(res, {
      statusCode: 200,
      message: "Event updated successfully",
      data: result,
    });
  }),

  getEvents: catchAsync(async (req: Request, res: Response) => {
    const result = await EventService.getEvents(req.user);
    sendResponse(res, {
      statusCode: 200,
      message: "Events retrieved successfully",
      data: result,
    });
  }),

  getEventById: catchAsync(async (req: Request, res: Response) => {
    const { id } = req.params;
    const result = await EventService.getEventById(id as string, req.user);
    sendResponse(res, {
      statusCode: 200,
      message: "Event retrieved successfully",
      data: result,
    });
  }),
};

export default EventController;
```

---

### 4. `src/modules/event/event.routes.ts`

```ts
import { Router } from "express";
import EventController from "./event.controller.js";
import auth from "../../middleware/auth.js";

const eventRoutes = Router();

eventRoutes.post("/", auth("ORGANIZER"), EventController.createEvent);
eventRoutes.get("/", auth("CUSTOMER", "ORGANIZER"), EventController.getEvents);
eventRoutes.get(
  "/:id",
  auth("CUSTOMER", "ORGANIZER"),
  EventController.getEventById,
);
eventRoutes.patch("/:id", auth("ORGANIZER"), EventController.updateEvent);
eventRoutes.put("/:id", auth("ORGANIZER"), EventController.updateEvent);

export default eventRoutes;
```

---

## Part 2: Frontend (React + Vite + TypeScript)

### Project Structure

```text
frontend/
├── index.html
├── package.json
├── vite.config.ts
├── tsconfig.json
├── .env
└── src/
    ├── index.css
    ├── main.tsx
    ├── App.tsx
    ├── api/
    │   └── api.ts
    ├── store/
    │   └── auth.ts
    ├── types/
    │   └── event.ts
    ├── utils/
    │   └── format.ts
    ├── components/
    │   ├── Navbar.tsx
    │   └── ProtectedRoute.tsx
    └── pages/
        ├── SignInPage.tsx
        ├── EventsPage.tsx
        ├── EventDetailPage.tsx
        └── EventFormPage.tsx
```

### Setup Commands

```bash
npm create vite@latest frontend -- --template react-ts
cd frontend
npm install axios react-router-dom zustand
npm install -D tailwindcss @tailwindcss/vite
```

---

### `package.json`

```json
{
  "name": "concert-seats-frontend",
  "private": true,
  "version": "1.0.0",
  "type": "module",
  "scripts": {
    "dev": "vite",
    "build": "tsc -b && vite build",
    "preview": "vite preview"
  },
  "dependencies": {
    "axios": "^1.7.9",
    "react": "^19.0.0",
    "react-dom": "^19.0.0",
    "react-router-dom": "^7.1.1",
    "zustand": "^5.0.3"
  },
  "devDependencies": {
    "@tailwindcss/vite": "^4.0.0",
    "@types/react": "^19.0.0",
    "@types/react-dom": "^19.0.0",
    "tailwindcss": "^4.0.0",
    "typescript": "~5.7.2",
    "vite": "^6.0.5"
  }
}
```

### `vite.config.ts`

```ts
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
});
```

### `.env`

```env
VITE_API_URL=http://localhost:5000/api
```

### `index.html`

```html
<!doctype html>
<html lang="en" class="bg-slate-950 text-white antialiased">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Concert Seats</title>
  </head>
  <body class="min-h-screen bg-slate-950 text-white">
    <div id="root"></div>
    <script type="module" src="/src/main.tsx"></script>
  </body>
</html>
```

### `src/index.css`

```css
@import "tailwindcss";
```

---

### `src/store/auth.ts`

```ts
import { create } from "zustand";
import { persist } from "zustand/middleware";

export type UserRole = "CUSTOMER" | "ORGANIZER";

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
}

interface AuthState {
  token: string | null;
  user: AuthUser | null;
  setAuth: (token: string, user: AuthUser) => void;
  logout: () => void;
}

const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      token: null,
      user: null,
      setAuth: (token, user) => set({ token, user }),
      logout: () => set({ token: null, user: null }),
    }),
    {
      name: "concert-seats-auth",
    },
  ),
);

export default useAuthStore;
```

---

### `src/api/api.ts`

```ts
import axios from "axios";
import useAuthStore from "../store/auth";

export const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL ?? "http://localhost:5000/api",
  headers: {
    "Content-Type": "application/json",
  },
});

api.interceptors.request.use((config) => {
  const token = useAuthStore.getState().token;
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      useAuthStore.getState().logout();
    }
    return Promise.reject(error);
  },
);
```

---

### `src/types/event.ts`

```ts
export interface Seat {
  id: string;
  eventId: string;
  rowId: string;
  number: number;
}

export interface Row {
  id: string;
  sectionId: string;
  name: string;
  seats: Seat[];
}

export interface Section {
  id: string;
  eventId: string;
  name: string;
  pricePoisha: number;
  rows: Row[];
}

export interface EventSummary {
  id: string;
  name: string;
  startsAt: string;
  holdMinutes: number;
  maxSeats: number;
  organizerId?: string;
  sections?: {
    id: string;
    name: string;
    pricePoisha: number;
    rows: {
      id: string;
      _count: { seats: number };
    }[];
  }[];
}

export interface EventDetail {
  id: string;
  name: string;
  startsAt: string;
  holdMinutes: number;
  maxSeats: number;
  organizerId: string;
  createdAt: string;
  sections: Section[];
}

export interface RowInput {
  name: string;
  seats: number;
}

export interface SectionInput {
  name: string;
  pricePoisha: number;
  rows: RowInput[];
}

export interface EventFormPayload {
  name: string;
  startsAt: string;
  holdMinutes: number;
  maxSeats: number;
  sections: SectionInput[];
}
```

---

### `src/utils/format.ts`

```ts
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
```

---

### `src/components/Navbar.tsx`

```tsx
import { Link, useNavigate } from "react-router-dom";
import useAuthStore from "../store/auth";

export function Navbar() {
  const { user, token, logout } = useAuthStore();
  const navigate = useNavigate();

  function handleLogout() {
    logout();
    navigate("/signin", { replace: true });
  }

  return (
    <header className="sticky top-0 z-20 h-20 border-b border-white/10 bg-slate-950/90 backdrop-blur">
      <div className="mx-auto flex h-full max-w-6xl items-center justify-between px-4 sm:px-6">
        <Link to="/events" className="flex items-center gap-3">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-violet-600 text-sm font-bold text-white">
            CS
          </span>
          <div>
            <span className="block text-sm font-bold tracking-wide text-white">
              Concert Seats
            </span>
            <span className="block text-[11px] font-medium tracking-[0.15em] text-violet-300 uppercase">
              Live Ticketing
            </span>
          </div>
        </Link>

        <nav className="flex items-center gap-3 sm:gap-4">
          {token && user ? (
            <>
              <Link
                to="/events"
                className="rounded-xl px-3 py-2 text-sm font-medium text-slate-300 transition hover:bg-white/5 hover:text-white"
              >
                Events
              </Link>

              {user.role === "ORGANIZER" && (
                <Link
                  to="/events/new"
                  className="rounded-xl bg-violet-600 px-3.5 py-2 text-sm font-semibold text-white transition hover:bg-violet-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-300"
                >
                  + Create Event
                </Link>
              )}

              <div className="hidden items-center gap-2 rounded-xl border border-white/10 bg-slate-900/90 px-3 py-1.5 sm:flex">
                <span className="text-sm font-medium text-white">
                  {user.name}
                </span>
                <span className="rounded-md bg-violet-500/20 px-2 py-0.5 text-[11px] font-semibold tracking-wider text-violet-300 uppercase">
                  {user.role}
                </span>
              </div>

              <button
                type="button"
                onClick={handleLogout}
                className="cursor-pointer rounded-xl border border-white/10 px-3 py-2 text-sm font-medium text-slate-300 transition hover:border-white/20 hover:text-white"
              >
                Sign out
              </button>
            </>
          ) : (
            <>
              <Link
                to="/signin"
                className="rounded-xl px-3 py-2 text-sm font-medium text-slate-300 hover:text-white"
              >
                Sign in
              </Link>
              <Link
                to="/signin?mode=register"
                className="rounded-xl bg-violet-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-violet-700"
              >
                Register
              </Link>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}
```

---

### `src/components/ProtectedRoute.tsx`

```tsx
import type { ReactNode } from "react";
import { Navigate, useLocation } from "react-router-dom";
import useAuthStore, { type UserRole } from "../store/auth";

interface ProtectedRouteProps {
  children: ReactNode;
  allowedRoles?: UserRole[];
}

export function ProtectedRoute({
  children,
  allowedRoles,
}: ProtectedRouteProps) {
  const { token, user } = useAuthStore();
  const location = useLocation();

  if (!token || !user) {
    const returnTo = encodeURIComponent(location.pathname + location.search);
    return <Navigate to={`/signin?returnTo=${returnTo}`} replace />;
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return <Navigate to="/events" replace />;
  }

  return <>{children}</>;
}
```

---

### `src/pages/EventsPage.tsx`

Displays all events (for organizers: their own events with Edit/Create actions; for customers: all upcoming events with seat counts & price ranges).

```tsx
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api/api";
import useAuthStore from "../store/auth";
import type { EventSummary } from "../types/event";
import {
  extractApiError,
  formatDateTime,
  formatPoisha,
  unwrapApiData,
} from "../utils/format";

export function EventsPage() {
  const user = useAuthStore((s) => s.user);
  const isOrganizer = user?.role === "ORGANIZER";

  const [events, setEvents] = useState<EventSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setError("");
      try {
        const res = await api.get("/events");
        const list = unwrapApiData<EventSummary[]>(res.data);
        if (active) setEvents(Array.isArray(list) ? list : []);
      } catch (err) {
        if (active) setError(extractApiError(err, "Failed to load events."));
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, []);

  return (
    <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-semibold tracking-[0.2em] text-violet-300 uppercase">
            {isOrganizer ? "Organizer Console" : "Upcoming Shows"}
          </p>
          <h1 className="mt-2 text-3xl font-bold text-white">
            {isOrganizer ? "Your Concert Events" : "Browse Events"}
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            {isOrganizer
              ? "Create new events, configure sections and rows, or update existing layouts."
              : "Pick an event to inspect sections and seat availability."}
          </p>
        </div>

        {isOrganizer && (
          <Link
            to="/events/new"
            className="inline-flex items-center justify-center rounded-xl bg-violet-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-violet-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-300"
          >
            + New Event
          </Link>
        )}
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
        <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="h-56 animate-pulse rounded-3xl border border-white/10 bg-slate-900/60"
            />
          ))}
        </div>
      ) : events.length === 0 ? (
        <section className="mt-8 rounded-3xl border border-white/10 bg-slate-900/90 p-10 text-center">
          <h2 className="text-xl font-semibold text-white">No events yet</h2>
          <p className="mt-2 text-sm text-slate-400">
            {isOrganizer
              ? "Get started by creating your first concert event."
              : "Check back later for upcoming concerts."}
          </p>
          {isOrganizer && (
            <Link
              to="/events/new"
              className="mt-6 inline-block rounded-xl bg-violet-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-violet-700"
            >
              Create your first event
            </Link>
          )}
        </section>
      ) : (
        <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {events.map((ev) => {
            const totalSeats =
              ev.sections?.reduce(
                (acc, sec) =>
                  acc + sec.rows.reduce((rAcc, r) => rAcc + r._count.seats, 0),
                0,
              ) ?? 0;

            const prices = ev.sections?.map((s) => s.pricePoisha) ?? [];
            const minPrice = prices.length ? Math.min(...prices) : null;
            const maxPrice = prices.length ? Math.max(...prices) : null;

            return (
              <article
                key={ev.id}
                className="flex flex-col justify-between rounded-3xl border border-white/10 bg-slate-900/90 p-6 transition hover:border-violet-400/40"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <span className="rounded-lg bg-violet-500/15 px-2.5 py-1 text-xs font-semibold text-violet-300">
                      {formatDateTime(ev.startsAt)}
                    </span>
                    {minPrice !== null && maxPrice !== null && (
                      <span className="text-xs font-semibold text-slate-300">
                        {minPrice === maxPrice
                          ? formatPoisha(minPrice)
                          : `${formatPoisha(minPrice)} – ${formatPoisha(maxPrice)}`}
                      </span>
                    )}
                  </div>

                  <h2 className="mt-4 text-xl font-bold text-white">
                    {ev.name}
                  </h2>

                  <dl className="mt-4 grid grid-cols-3 gap-2 rounded-2xl border border-white/5 bg-slate-950/70 p-3 text-center">
                    <div>
                      <dt className="text-[11px] text-slate-400 uppercase">
                        Seats
                      </dt>
                      <dd className="mt-0.5 text-sm font-semibold text-white">
                        {totalSeats}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[11px] text-slate-400 uppercase">
                        Hold
                      </dt>
                      <dd className="mt-0.5 text-sm font-semibold text-white">
                        {ev.holdMinutes}m
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[11px] text-slate-400 uppercase">
                        Max/Order
                      </dt>
                      <dd className="mt-0.5 text-sm font-semibold text-white">
                        {ev.maxSeats}
                      </dd>
                    </div>
                  </dl>

                  {ev.sections && ev.sections.length > 0 && (
                    <div className="mt-4 flex flex-wrap gap-1.5">
                      {ev.sections.map((sec) => (
                        <span
                          key={sec.id}
                          className="rounded-lg border border-white/10 bg-slate-950 px-2.5 py-1 text-xs text-slate-300"
                        >
                          {sec.name} · {formatPoisha(sec.pricePoisha)}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div className="mt-6 flex items-center gap-3">
                  <Link
                    to={`/events/${ev.id}`}
                    className="flex-1 rounded-xl bg-violet-600 px-4 py-2.5 text-center text-sm font-semibold text-white transition hover:bg-violet-700"
                  >
                    View Layout
                  </Link>
                  {isOrganizer && (
                    <Link
                      to={`/events/${ev.id}/edit`}
                      className="rounded-xl border border-slate-600 px-4 py-2.5 text-sm font-semibold text-slate-200 transition hover:border-violet-400 hover:text-white"
                    >
                      Edit
                    </Link>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </main>
  );
}
```

---

### `src/pages/EventDetailPage.tsx`

Displays event metadata and the complete visual seat map grouped by `Section` and `Row`.

```tsx
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api } from "../api/api";
import useAuthStore from "../store/auth";
import type { EventDetail } from "../types/event";
import {
  extractApiError,
  formatDateTime,
  formatPoisha,
  unwrapApiData,
} from "../utils/format";

export function EventDetailPage() {
  const { id } = useParams<{ id: string }>();
  const user = useAuthStore((s) => s.user);

  const [event, setEvent] = useState<EventDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setError("");
      try {
        const res = await api.get(`/events/${id}`);
        const detail = unwrapApiData<EventDetail>(res.data);
        if (active) setEvent(detail);
      } catch (err) {
        if (active) setError(extractApiError(err, "Could not load event."));
      } finally {
        if (active) setLoading(false);
      }
    }
    if (id) load();
    return () => {
      active = false;
    };
  }, [id]);

  if (loading) {
    return (
      <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        <div className="h-64 animate-pulse rounded-3xl border border-white/10 bg-slate-900/60" />
      </main>
    );
  }

  if (error || !event) {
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

  return (
    <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <Link
          to="/events"
          className="text-sm font-medium text-violet-300 hover:text-violet-200"
        >
          ← Back to events
        </Link>

        {user?.role === "ORGANIZER" && user.id === event.organizerId && (
          <Link
            to={`/events/${event.id}/edit`}
            className="rounded-xl bg-violet-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-violet-700"
          >
            Edit Event & Layout
          </Link>
        )}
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
            <p className="text-xs text-slate-400 uppercase">Total Capacity</p>
            <p className="mt-1 text-sm font-semibold text-white">
              {totalSeats} seats
            </p>
          </div>
        </div>
      </section>

      <section className="mt-8 space-y-6">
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
                      {row.seats.map((seat) => (
                        <span
                          key={seat.id}
                          className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-600 bg-slate-950 text-xs font-medium text-slate-200"
                        >
                          {seat.number}
                        </span>
                      ))}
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
```

---

### `src/pages/EventFormPage.tsx`

Handles both **Create Event** (`/events/new`) and **Update Event** (`/events/:id/edit`), with a dynamic **Sections → Rows → Seats** builder and live Poisha-to-Taka preview.

```tsx
import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { api } from "../api/api";
import type { EventDetail, SectionInput } from "../types/event";
import {
  extractApiError,
  formatPoisha,
  toDateTimeLocalValue,
  unwrapApiData,
} from "../utils/format";

function createDefaultSection(): SectionInput {
  return {
    name: "",
    pricePoisha: 100000,
    rows: [{ name: "A", seats: 10 }],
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
    setSections((prev) => [...prev, createDefaultSection()]);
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
    setSections((prev) =>
      prev.map((sec, i) =>
        i === sectionIndex
          ? { ...sec, rows: [...sec.rows, { name: "", seats: 10 }] }
          : sec,
      ),
    );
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
                  {sections.length} section(s) · {totalSeats} total seats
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
              {sections.map((section, sIdx) => (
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
                          className="w-full rounded-xl border border-slate-500 bg-slate-950 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-400 focus:border-violet-400 focus:ring-2 focus:ring-violet-400/50 focus:outline-none"
                        />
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

                    {section.rows.map((row, rIdx) => (
                      <div key={rIdx} className="flex items-center gap-3">
                        <input
                          required
                          placeholder="Row (e.g. A)"
                          value={row.name}
                          onChange={(e) =>
                            updateRowField(sIdx, rIdx, "name", e.target.value)
                          }
                          className="w-full rounded-xl border border-slate-600 bg-slate-900 px-3 py-2 text-sm text-white placeholder:text-slate-400 focus:border-violet-400 focus:outline-none"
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
                    ))}
                  </div>
                </div>
              ))}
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
              disabled={saving}
              className="cursor-pointer rounded-xl bg-violet-600 px-6 py-3 font-semibold text-white transition hover:bg-violet-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-300 disabled:cursor-wait disabled:bg-slate-700"
            >
              {saving ? "Saving…" : isEdit ? "Update Event" : "Create Event"}
            </button>
          </div>
        </form>
      </section>
    </main>
  );
}
```

---

### `src/App.tsx` & `src/main.tsx`

`src/App.tsx`:

```tsx
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { Navbar } from "./components/Navbar";
import { ProtectedRoute } from "./components/ProtectedRoute";
import { SignInPage } from "./pages/SignInPage";
import { EventsPage } from "./pages/EventsPage";
import { EventDetailPage } from "./pages/EventDetailPage";
import { EventFormPage } from "./pages/EventFormPage";

export default function App() {
  return (
    <BrowserRouter>
      <div className="min-h-screen bg-slate-950 text-white">
        <Navbar />
        <Routes>
          <Route path="/signin" element={<SignInPage />} />

          <Route
            path="/events"
            element={
              <ProtectedRoute>
                <EventsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/events/new"
            element={
              <ProtectedRoute allowedRoles={["ORGANIZER"]}>
                <EventFormPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/events/:id"
            element={
              <ProtectedRoute>
                <EventDetailPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/events/:id/edit"
            element={
              <ProtectedRoute allowedRoles={["ORGANIZER"]}>
                <EventFormPage />
              </ProtectedRoute>
            }
          />

          <Route path="*" element={<Navigate to="/events" replace />} />
        </Routes>
      </div>
    </BrowserRouter>
  );
}
```

`src/main.tsx`:

```tsx
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import App from "./App";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
```

_(Keep your existing `src/pages/SignInPage.tsx` inside `src/pages/`.)_

---

## You

[Attachment: image.png]

see, vip and gorib both have row A common. means here we need validation. both in section name and row name

---

## AI Studio

Good catch—right now the schema only checks duplicate row names **within the same section**, so `VIP` and `GORIB` can both have `Row A`.

To enforce unique section names **and** unique row names across the entire event, update both the backend Zod schema and the frontend form.

---

### 1. Backend: `src/modules/event/event.schema.ts`

Move the row uniqueness check up to `sectionsArraySchema` so row names are tracked across **all sections** of the event (case-insensitive, trimmed):

```ts
import { z } from "zod";

const rowInputSchema = z.object({
  name: z.string().trim().min(1, "Row name is required").max(20),
  seats: z.number().int().min(1, "At least 1 seat per row").max(500),
});

const sectionInputSchema = z.object({
  name: z.string().trim().min(1, "Section name is required").max(50),
  pricePoisha: z.number().int().min(0, "Price must be 0 or greater"),
  rows: z.array(rowInputSchema).min(1, "Each section needs at least 1 row"),
});

const sectionsArraySchema = z
  .array(sectionInputSchema)
  .min(1, "At least 1 section is required")
  .superRefine((sections, ctx) => {
    const seenSections = new Map<string, string>();
    const seenRows = new Map<string, string>(); // rowKey -> first section name

    sections.forEach((section, sIdx) => {
      const secKey = section.name.trim().toLowerCase();
      if (seenSections.has(secKey)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `Duplicate section name "${section.name}"`,
          path: [sIdx, "name"],
        });
      } else {
        seenSections.set(secKey, section.name);
      }

      section.rows.forEach((row, rIdx) => {
        const rowKey = row.name.trim().toLowerCase();
        const usedInSection = seenRows.get(rowKey);

        if (usedInSection !== undefined) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message:
              usedInSection.toLowerCase() === secKey
                ? `Duplicate row name "${row.name}" in section "${section.name}"`
                : `Row name "${row.name}" is already used in section "${usedInSection}". Row names must be unique across the event.`,
            path: [sIdx, "rows", rIdx, "name"],
          });
        } else {
          seenRows.set(rowKey, section.name);
        }
      });
    });
  });

function normalizeStartField(val: unknown) {
  if (val && typeof val === "object" && !Array.isArray(val)) {
    const obj = val as Record<string, unknown>;
    if (obj.startsAt === undefined && obj.start !== undefined) {
      return { ...obj, startsAt: obj.start };
    }
  }
  return val;
}

export const eventSchema = z.preprocess(
  normalizeStartField,
  z.object({
    name: z.string().trim().min(1).max(100),
    startsAt: z.coerce.date(),
    holdMinutes: z.number().int().positive(),
    maxSeats: z.number().int().positive(),
    organizerId: z.string().min(1),
    sections: sectionsArraySchema,
  }),
);

export const updateEventSchema = z.preprocess(
  normalizeStartField,
  z
    .object({
      name: z.string().trim().min(1).max(100).optional(),
      startsAt: z.coerce.date().optional(),
      holdMinutes: z.number().int().positive().optional(),
      maxSeats: z.number().int().positive().optional(),
      sections: sectionsArraySchema.optional(),
    })
    .refine((data) => Object.values(data).some((v) => v !== undefined), {
      message: "At least one field must be provided to update",
    }),
);

export type EventInput = z.infer<typeof eventSchema>;
export type UpdateEventInput = z.infer<typeof updateEventSchema>;
```

---

### 2. Frontend: `src/pages/EventFormPage.tsx`

This adds:

- **Live duplicate highlighting & inline error messages** for both section names and row names (across all sections).
- **Submit blocking** if any duplicate section or row name exists.
- **Auto-incremented default row names** (`A`, `B`, `C`, ...) when adding a new section or row so new sections don't default back to `"A"`.

```tsx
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
```

---

## You

project requirement
02Part A - Seat holds (mandatory)

A signed-in customer selects seats and holds them for 8 minutes while paying. POST /holds takes the whole selection and either holds every seat or none.

    A booking has at most 6 seats, all from the same event.
    No lonely seat: a selection must not create a new single free seat, meaning a free seat whose neighbours on both sides are taken or a wall (the end of the row). Sold seats, active holds and the current selection all count as taken. A seat that was already lonely before the selection is not a violation, and it can be booked.
    Return all violations at once, each with a rule id, the seats concerned and a readable message. If seats are already taken, answer 409 and list exactly which ones.
    Two customers can press Hold at the same instant. The database must guarantee the result; a check in Python or JavaScript before the insert is not enough.
    A hold that has expired is free immediately, even if the background worker is stopped.
    The request carries an Idempotency-Key. A double click or a network retry returns the same hold.

03Part B - Pricing and refunds (mandatory)
Checkpoint C2. Before writing the engine: explain why money in a float is risky, and show by hand how the service fee and the VAT in TC-11 are rounded.

Write price_booking(seats, promotions, coupon, at) as a pure function: no database and no clock inside. All money is integer poisha (1 BDT = 100 poisha). at is the server time when the hold was created; the price is fixed at that moment. Apply in this exact order:
Step Rule
1 Gross = sum of the section price of each seat.
2 P1 Early bird (per seat): 12% off each GOLD and SILVER seat if at is before 1 January 2027, 00:00 (Asia/Dhaka). Subtotal = gross - early bird.
3 Booking discount, only one applies (pick the larger; on a tie pick P2). P2 Group: 8% of the subtotal for 4 or more seats. P3 coupon STAGE15: 15% of the subtotal, capped at 600 BDT, only if the subtotal is at least 5,000 BDT and at is before 10 January 2027, 00:00 (Asia/Dhaka).
4 Service fee = 2.5% of (subtotal - discount), at least 40 BDT and at most 150 BDT per booking.
5 VAT = 5% of (subtotal - discount + service fee).
6 Payable = subtotal - discount + service fee + VAT, rounded to whole BDT.

Rounding: every percentage step rounds half-up to the nearest poisha; only the payable is rounded half-up to whole BDT.

Net price per seat: split the booking discount over the seats in proportion to each seat's price after early bird. Round every share down to a poisha, then give the poisha left over, one each, to the seats with the largest remainders (tie: the earlier seat, by row then number). The net prices must add up to exactly subtotal - discount.

Refund: a customer may cancel some or all seats of a paid booking. Refund per seat = its net price x 90% if the event starts in 72 hours or more, 50% if in 24 hours or more, otherwise 0%. The service fee and VAT are not refunded. Cancelled seats go back on sale.

based on this requirement another ai written something earlier but not in the current project. i am sharing that with you. then rewrite for me for current project. and if you need any specific from earlier project ask for that

enum BookingStatus {
HELD
PAID
EXPIRED
CANCELLED
REFUND_REQUIRED
AMOUNT_MISMATCH
REFUNDED
}

model Booking {
id String @id @default(cuid())
eventId String
event Event @relation(fields: [eventId], references: [id])
customerId String
customer User @relation(fields: [customerId], references: [id])
status BookingStatus
holdExpiresAt DateTime?
holdCreatedAt DateTime?
idempotencyKey String?
couponCode String?
grossPoisha Int?
earlyBirdPoisha Int?
discountPoisha Int?
discountName String?
feePoisha Int?
vatPoisha Int?
payablePoisha Int?
mismatchReason String?
createdAt DateTime @default(now())
updatedAt DateTime @updatedAt
seats BookingSeat[]
payments Payment[]

@@unique([customerId, idempotencyKey])
@@index([eventId, status, createdAt])
@@index([customerId, createdAt])
}

model BookingSeat {
id String @id @default(cuid())
bookingId String
booking Booking @relation(fields: [bookingId], references: [id])
seatId String
seat Seat @relation(fields: [seatId], references: [id])
netPoisha Int?
cancelled Boolean @default(false)
taken Boolean @default(true)
refundedPoisha Int @default(0)
@@unique([bookingId, seatId])
@@index([seatId, cancelled])
}
model Event {
id String @id @default(cuid())
name String
startsAt DateTime
holdMinutes Int
maxSeats Int
organizerId String
organizer User @relation(fields: [organizerId], references: [id])
sections Section[]
bookings Booking[]
createdAt DateTime @default(now())

@@index([organizerId, startsAt])
}

model Section {
id String @id @default(cuid())
eventId String
name String
pricePoisha Int
event Event @relation(fields: [eventId], references: [id])
rows Row[]
@@unique([eventId, name])
}

model Row {
id String @id @default(cuid())
sectionId String
name String
section Section @relation(fields: [sectionId], references: [id])
seats Seat[]
@@unique([sectionId, name])
@@index([sectionId])
}

model Seat {
id String @id
eventId String
rowId String
number Int
row Row @relation(fields: [rowId], references: [id])
bookingSeats BookingSeat[]
@@unique([rowId, number])
@@index([eventId])
}

import { Router, Request, Response } from "express";
import { prisma } from "../../lib/prisma.js";
import { auth } from "../../middlewares/auth.js";
import { serverNow } from "../../lib/clock.js";

export const eventRoutes = Router();

eventRoutes.get("/", async (req: Request, res: Response) => {
const authorization = req.header("authorization");
let organizerId: string | undefined;
if (authorization?.startsWith("Bearer ")) {
try {
const payload = await import("jsonwebtoken").then((mod) => mod.default.verify(authorization.slice(7), process.env.JWT_SECRET!)) as { id: string; role: "CUSTOMER" | "ORGANIZER" };
if (payload.role === "ORGANIZER") organizerId = payload.id;
} catch {
// Public event list remains available when a stored token is stale.
}
}
const events = await prisma.event.findMany({
where: organizerId ? { organizerId } : undefined,
select: {
id: true,
name: true,
startsAt: true,
holdMinutes: true,
maxSeats: true,
sections: { select: { name: true, pricePoisha: true } }
},
orderBy: { startsAt: "asc" }
});
res.json(events);
});

eventRoutes.get("/:eventId/seats", auth(), async (req: Request, res: Response) => {
const eventId = req.params.eventId as string;
const event = await prisma.event.findUnique({
where: { id: eventId },
include: {
sections: { include: { rows: { include: { seats: true } } } }
}
});
if (!event) { res.status(404).json({ error: "Event not found" }); return; }
if (req.user!.role === "ORGANIZER" && event.organizerId !== req.user!.id) {
res.status(404).json({ error: "Event not found" }); return;
}
const now = serverNow();
await prisma.$executeRaw`UPDATE "Booking" SET "status"='EXPIRED',"updatedAt"=${now} WHERE "status"='HELD' AND "holdExpiresAt"<=${now}`;
  await prisma.$executeRaw`UPDATE "BookingSeat" SET "taken"=false WHERE "bookingId" IN (SELECT "id" FROM "Booking" WHERE "status"='EXPIRED') AND "taken"=true`;
const taken = await prisma.bookingSeat.findMany({
where: { taken: true, booking: { eventId } },
select: { seatId: true }
});
const takenSet = new Set(taken.map((seat) => seat.seatId));
res.json({
event,
seats: event.sections.flatMap((section) =>
section.rows.flatMap((row) =>
row.seats.map((seat) => ({ id: seat.id, section: section.name, pricePoisha: section.pricePoisha, row: row.name, number: seat.number, taken: takenSet.has(seat.id) }))
)
),
serverTime: now.toISOString()
});
});

holds
import { Request, Response } from "express";
import { holdSchema } from "./schema.js";
import { createHold, deleteHold, getHold, checkoutHold } from "./service.js";
import { HttpError } from "../../middlewares/error.js";

export async function createHoldController(req: Request, res: Response) {
const key = req.header("Idempotency-Key");
if (!key) throw new HttpError(400, "Idempotency-Key is required");
const input = holdSchema.parse(req.body);
res.status(201).json(await createHold(req.user!.id, input.eventId, input.seatIds, key));
}

export async function getHoldController(req: Request, res: Response) {
res.json(await getHold(req.user!.id, typeof req.query.eventId === "string" ? req.query.eventId : undefined));
}

export async function deleteHoldController(req: Request, res: Response) {
const holdId = typeof req.params.holdId === "string" ? req.params.holdId : "";
res.json(await deleteHold(req.user!.id, holdId));
}

export async function checkoutHoldController(req: Request, res: Response) {
res.json(await checkoutHold(req.user!.id, req.params.holdId as string, typeof req.body.couponCode === "string" ? req.body.couponCode : undefined));
}
import { NextFunction, Request, Response } from "express";
import { HttpError } from "../../middlewares/error.js";

const accountAttempts = new Map<string, { count: number; resetAt: number }>();

export function holdRateLimit(req: Request, \_res: Response, next: NextFunction) {
const key = req.user!.id;
const now = Date.now();
const limit = Number(process.env.HOLD_RATE_LIMIT_MAX ?? 10);
const windowMs = Number(process.env.HOLD_RATE_LIMIT_WINDOW_MS ?? 60000);
let entry = accountAttempts.get(key);
if (!entry || entry.resetAt <= now) entry = { count: 0, resetAt: now + windowMs };
entry.count += 1;
accountAttempts.set(key, entry);
if (entry.count > limit) throw new HttpError(429, "Too many hold requests");
next();
}
import { Router } from "express";
import { auth } from "../../middlewares/auth.js";
import { checkoutHoldController, createHoldController, deleteHoldController, getHoldController } from "./controller.js";
import { holdRateLimit } from "./rateLimit.js";

export const holdRoutes = Router();
holdRoutes.post("/", auth("CUSTOMER"), holdRateLimit, createHoldController);
holdRoutes.get("/current", auth("CUSTOMER"), getHoldController);
holdRoutes.delete("/:holdId", auth("CUSTOMER"), deleteHoldController);
holdRoutes.post("/:holdId/checkout", auth("CUSTOMER"), checkoutHoldController);
import { z } from "zod";

export const holdSchema = z.object({
eventId: z.string().min(1),
seatIds: z.array(z.string().min(1)).min(1)
});
import { prisma } from "../../lib/prisma.js";
import { serverNow } from "../../lib/clock.js";
import { HttpError } from "../../middlewares/error.js";
import { Prisma } from "../../generated/prisma/client.js";
import { priceBooking } from "../pricing/service.js";
import { publishSeatChange } from "../../lib/realtime.js";

type SeatGeometry = { id: string; rowId: string; number: number };

export async function createHold(userId: string, eventId: string, seatIds: string[], idempotencyKey: string) {
for (let attempt = 0; attempt < 3; attempt += 1) {
try {
return await createHoldAttempt(userId, eventId, seatIds, idempotencyKey);
} catch (error: unknown) {
const code = (error as { code?: string }).code;
if (code !== "P2034" && code !== "P2028") throw error;
}
}
return createHoldAttempt(userId, eventId, seatIds, idempotencyKey);
}

async function createHoldAttempt(userId: string, eventId: string, seatIds: string[], idempotencyKey: string) {
const uniqueIds = [...new Set(seatIds)];
if (uniqueIds.length !== seatIds.length) {
throw new HttpError(422, "Duplicate seat selection", [{ rule: "duplicate", seats: uniqueIds, message: "A seat cannot be selected twice." }]);
}

return prisma.$transaction(async (tx) => {
const event = await tx.event.findUnique({ where: { id: eventId } });
if (!event) throw new HttpError(404, "Event not found");
if (seatIds.length > event.maxSeats) {
throw new HttpError(422, "Too many seats", [{ rule: "maxSeats", seats: seatIds, message: `Maximum ${event.maxSeats} seats per booking.` }]);
}

    await tx.$queryRaw(Prisma.sql`SELECT "id" FROM "Seat" WHERE "eventId" = ${eventId} ORDER BY "id" FOR UPDATE`);

    await tx.$executeRaw`
      UPDATE "Booking"
      SET "status" = 'EXPIRED', "updatedAt" = ${serverNow()}
      WHERE "status" = 'HELD' AND "holdExpiresAt" <= ${serverNow()}
    `;
    await tx.$executeRaw`
      UPDATE "BookingSeat"
      SET "taken" = false
      WHERE "bookingId" IN (
        SELECT "id" FROM "Booking" WHERE "status" = 'EXPIRED'
      ) AND "taken" = true
    `;

    const existing = await tx.booking.findFirst({
      where: { customerId: userId, idempotencyKey }
    });
    if (existing) {
      const heldSeats = await tx.bookingSeat.findMany({
        where: { bookingId: existing.id },
        select: { seatId: true }
      });
      const existingIds = heldSeats.map((seat) => seat.seatId).sort();
      if (JSON.stringify(existingIds) !== JSON.stringify([...seatIds].sort())) {
        throw new HttpError(422, "Idempotency key reused with a different selection");
      }
      return holdBody(existing.id, existing.holdExpiresAt!, heldSeats.map((seat) => seat.seatId), existing.holdCreatedAt ?? serverNow());
    }

    const seats = await tx.seat.findMany({
      where: { id: { in: seatIds }, eventId },
      select: { id: true, rowId: true, number: true }
    });
    if (seats.length !== seatIds.length) {
      throw new HttpError(422, "All seats must belong to the event");
    }

    const active = await tx.bookingSeat.findMany({
      where: { seatId: { in: seatIds }, taken: true },
      select: { seatId: true }
    });
    if (active.length) {
      const taken = [...new Set(active.map((seat) => seat.seatId))].sort();
      throw new HttpError(409, "Seats already taken", taken.map((seatId) => ({ rule: "taken", seats: [seatId], message: `${seatId} is already taken.` })));
    }

    const violations: Array<{ rule: string; seats: string[]; message: string }> = [];
    const allSeats = await tx.$queryRaw<SeatGeometry[]>(Prisma.sql`
      SELECT "id", "rowId", "number" FROM "Seat" WHERE "eventId" = ${eventId} ORDER BY "rowId", "number"
    `);
    const takenRows = await tx.bookingSeat.findMany({
      where: { taken: true, booking: { eventId } },
      select: { seatId: true }
    });
    const takenSet = new Set(takenRows.map((seat) => seat.seatId));
    const freeBefore = allSeats.filter((seat) => !takenSet.has(seat.id));
    const freeAfterSelection = new Set(freeBefore.filter((seat) => !seatIds.includes(seat.id)).map((seat) => seat.id));

    if (freeBefore.length !== 2) {
      const wasLonely = new Set<string>();
      for (const geometry of allSeats) {
        if (takenSet.has(geometry.id) || seatIds.includes(geometry.id)) continue;
        const neighbours = allSeats
          .filter((seat) => seat.rowId === geometry.rowId)
          .sort((a, b) => a.number - b.number);
        const left = neighbours.find((seat) => seat.number === geometry.number - 1);
        const right = neighbours.find((seat) => seat.number === geometry.number + 1);
        if ((!left || takenSet.has(left.id)) && (!right || takenSet.has(right.id))) wasLonely.add(geometry.id);
      }

      for (const freeSeatId of freeAfterSelection) {
        if (wasLonely.has(freeSeatId)) continue;
        const geometry = allSeats.find((seat) => seat.id === freeSeatId);
        if (!geometry) continue;
        const neighbours = allSeats
          .filter((seat) => seat.rowId === geometry.rowId)
          .sort((a, b) => a.number - b.number);
        const left = neighbours.find((seat) => seat.number === geometry.number - 1);
        const right = neighbours.find((seat) => seat.number === geometry.number + 1);
        const leftTaken = !left || takenSet.has(left.id) || seatIds.includes(left.id);
        const rightTaken = !right || takenSet.has(right.id) || seatIds.includes(right.id);
        if (leftTaken && rightTaken) {
          violations.push({ rule: "lonelySeat", seats: [freeSeatId], message: `${freeSeatId} would be a new lonely seat.` });
        }
      }
    }
    if (violations.length) throw new HttpError(422, "Seat selection violates booking rules", violations);

    const now = serverNow();
    const holdExpiresAt = new Date(now.getTime() + event.holdMinutes * 60 * 1000);
    const booking = await tx.booking.create({
      data: {
        eventId,
        customerId: userId,
        status: "HELD",
        holdCreatedAt: now,
        holdExpiresAt,
        idempotencyKey,
        seats: { create: seatIds.map((seatId) => ({ seatId, taken: true })) }
      }
    });
    await publishSeatChange(eventId, { type: "held", seatIds });
    return holdBody(booking.id, holdExpiresAt, seatIds, now);

}, { isolationLevel: "Serializable", maxWait: 5000, timeout: 10000 });
}

function holdBody(id: string, expiresAt: Date, seatIds: string[], now: Date) {
return { holdId: id, seatIds, expiresAt: expiresAt.toISOString(), serverTime: now.toISOString() };
}

export async function getHold(userId: string, eventId?: string) {
const now = serverNow();
const booking = await prisma.booking.findFirst({
where: {
customerId: userId,
status: "HELD",
holdExpiresAt: { gt: now },
...(eventId ? { eventId } : {})
},
include: { seats: true },
orderBy: { holdCreatedAt: "desc" }
});
if (!booking) throw new HttpError(404, "No active hold");
return holdBody(booking.id, booking.holdExpiresAt!, booking.seats.map((seat) => seat.seatId), now);
}

export async function deleteHold(userId: string, holdId: string) {
let eventId = "";
await prisma.$transaction(async (tx) => {
const booking = await tx.booking.findFirst({ where: { id: holdId, customerId: userId, status: "HELD" } });
if (!booking) throw new HttpError(404, "Hold not found");
eventId = booking.eventId;
await tx.booking.update({ where: { id: holdId }, data: { status: "CANCELLED", updatedAt: serverNow() } });
await tx.bookingSeat.updateMany({ where: { bookingId: holdId }, data: { taken: false, cancelled: true } });
});
await publishSeatChange(eventId, { type: "released", holdId });
return { released: true };
}

export async function checkoutHold(userId: string, holdId: string, couponCode?: string) {
const booking = await prisma.booking.findFirst({
where: { id: holdId, customerId: userId, status: "HELD" },
include: { seats: { include: { seat: { include: { row: { include: { section: true } } } } } }, event: true }
});
if (!booking) throw new HttpError(404, "Hold not found");
const at = booking.holdCreatedAt ?? serverNow();
const promotions = await prisma.promotion.findMany({ where: { eventId: booking.eventId } });
const coupon = couponCode ? await prisma.coupon.findUnique({ where: { eventId_code: { eventId: booking.eventId, code: couponCode } } }) : null;
const fee = await prisma.feeRule.findUnique({ where: { eventId: booking.eventId } });
const vat = await prisma.vatRule.findUnique({ where: { eventId: booking.eventId } });
if (!fee || !vat) throw new HttpError(500, "Pricing rules not configured");
const priceSeats = booking.seats.map((seat) => ({
id: seat.seatId,
rowName: seat.seat.row.name,
number: seat.seat.number,
sectionName: seat.seat.row.section.name,
pricePoisha: seat.seat.row.section.pricePoisha
}));
const priced = priceBooking(
priceSeats,
promotions.map((item) => ({ name: item.name, percent: item.percent, cutoffAt: item.cutoffAt, sectionNames: item.sectionNames })),
coupon ? { code: coupon.code, percent: coupon.percent, capPoisha: coupon.capPoisha, thresholdPoisha: coupon.thresholdPoisha, cutoffAt: coupon.cutoffAt } : null,
at,
{ percent: fee.percent, minPoisha: fee.minPoisha, maxPoisha: fee.maxPoisha },
{ percent: vat.percent },
couponCode
);
await prisma.$transaction(async (tx) => {
await tx.booking.update({
where: { id: holdId },
data: {
couponCode: couponCode ?? null,
grossPoisha: priced.grossPoisha,
earlyBirdPoisha: priced.earlyBirdPoisha,
discountPoisha: priced.discountPoisha,
discountName: priced.discountName || null,
feePoisha: priced.feePoisha,
vatPoisha: priced.vatPoisha,
payablePoisha: priced.payablePoisha
}
});
for (const [seatId, netPoisha] of Object.entries(priced.netPoishaBySeat)) {
await tx.bookingSeat.updateMany({ where: { bookingId: holdId, seatId }, data: { netPoisha } });
}
});
return priced;
}
bookings
import { Router } from "express";
import { auth } from "../../middlewares/auth.js";
import { myBookings, refundConfirm, refundPreview } from "./service.js";
import { Request, Response } from "express";

export const bookingRoutes = Router();
bookingRoutes.get("/", auth("CUSTOMER"), async (req: Request, res: Response) => res.json(await myBookings(req.user!.id)));
bookingRoutes.post("/:bookingId/refund/preview", auth("CUSTOMER"), async (req: Request, res: Response) => {
res.json(await refundPreview(req.user!.id, req.params.bookingId as string, req.body.seatIds ?? []));
});
bookingRoutes.post("/:bookingId/refund", auth("CUSTOMER"), async (req: Request, res: Response) => {
res.json(await refundConfirm(req.user!.id, req.params.bookingId as string, req.body.seatIds ?? []));
});
import { prisma } from "../../lib/prisma.js";
import { HttpError } from "../../middlewares/error.js";
import { serverNow } from "../../lib/clock.js";
import { refundPerSeat } from "../pricing/refund.js";
import { publishSeatChange } from "../../lib/realtime.js";

export async function myBookings(customerId: string) {
return prisma.booking.findMany({
where: { customerId },
include: { event: true, seats: { include: { seat: true } }, payments: true },
orderBy: { createdAt: "desc" }
});
}

export async function refundPreview(customerId: string, bookingId: string, seatIds: string[]) {
const booking = await prisma.booking.findFirst({
where: { id: bookingId, customerId },
include: { event: true, seats: true }
});
if (!booking) throw new HttpError(404, "Booking not found");
if (booking.status !== "PAID") throw new HttpError(409, "Only paid bookings can be cancelled");
const selected = booking.seats.filter((seat) => seatIds.includes(seat.seatId) && !seat.cancelled);
if (selected.length !== seatIds.length) throw new HttpError(409, "Seat cannot be refunded twice");
const tiers = await prisma.refundTier.findMany({ where: { eventId: booking.eventId }, orderBy: { hours: "desc" } });
const now = serverNow();
const seats = selected.map((seat) => ({
seatId: seat.seatId,
refundPoisha: refundPerSeat(seat.netPoisha ?? 0, booking.event.startsAt, now, tiers)
}));
return { bookingId, seatIds: seats.map((seat) => seat.seatId), refundPoisha: seats.reduce((sum, seat) => sum + seat.refundPoisha, 0), seats };
}

export async function refundConfirm(customerId: string, bookingId: string, seatIds: string[]) {
const result = await prisma.$transaction(async (tx) => {
    const preview = await refundPreview(customerId, bookingId, seatIds);
    await tx.$queryRaw`SELECT "id" FROM "Seat" WHERE "eventId" = (SELECT "eventId" FROM "Booking" WHERE "id" = ${bookingId}) ORDER BY "id" FOR UPDATE`;
for (const seat of preview.seats) {
const result = await tx.bookingSeat.updateMany({
where: { bookingId, seatId: seat.seatId, cancelled: false },
data: { cancelled: true, taken: false, refundedPoisha: seat.refundPoisha }
});
if (result.count !== 1) throw new HttpError(409, "Seat cannot be refunded twice");
}
const remaining = await tx.bookingSeat.count({ where: { bookingId, cancelled: false } });
await tx.booking.update({
where: { id: bookingId },
data: { status: remaining === 0 ? "REFUNDED" : "PAID", updatedAt: serverNow() }
});
return { ...preview, status: remaining === 0 ? "REFUNDED" : "PAID" };
}, { isolationLevel: "Serializable" });
const booking = await prisma.booking.findUnique({ where: { id: bookingId }, select: { eventId: true } });
if (booking) await publishSeatChange(booking.eventId, { type: "refunded", seatIds });
return result;
}
import { Prisma } from "../../generated/prisma/client.js";
import { HttpError } from "../../middlewares/error.js";
import { $Enums } from "../../generated/prisma/client.js";

export async function transition(
tx: Prisma.TransactionClient,
bookingId: string,
from: $Enums.BookingStatus[],
to: $Enums.BookingStatus,
data: Record<string, unknown> = {}
) {
const result = await tx.booking.updateMany({
where: { id: bookingId, status: { in: from } },
data: { status: to, updatedAt: new Date(), ...data }
});
if (result.count !== 1) throw new HttpError(409, "Booking state changed concurrently");
}

---

## AI Studio

Before wiring everything end-to-end, here is what I need from the **earlier project** and **current project**, followed by the **Checkpoint C2** explanation, the bugs fixed from the earlier AI's code, and the **rewritten modules adapted to your current project**.

---

### What I Still Need From You

From the **earlier project**:

1. **`prisma/schema.prisma`** models for `Promotion`, `Coupon`, `FeeRule`, `VatRule`, `RefundTier`, and `Payment` (the earlier `holds` & `bookings` code queries `prisma.promotion`, `prisma.coupon`, `prisma.feeRule`, `prisma.vatRule`, `prisma.refundTier`, and `Booking.payments`).
2. **`src/modules/payments/*`** (if you also want payment/webhook & `AMOUNT_MISMATCH` / `REFUND_REQUIRED` flows rewritten).
3. **`src/lib/realtime.ts`** (if you have SSE/WebSocket broadcasting configured for `publishSeatChange`) and **`src/lib/clock.ts`** (if it supports a mocked test clock via env/header).
4. **TC-11 inputs** (seat prices, coupon, timestamp) if you want me to show the exact hand calculation for Checkpoint C2.

From your **current project**: 5. **`src/middleware/error.ts`** and **`src/app.ts`** (so `HttpError` returns the `violations` array on `409`/`422` and routes mount at the exact prefixes your frontend expects).

---

### Checkpoint C2: Why Float Money Is Risky

- **Binary representation inaccuracy:** IEEE-754 floats (`number` in JS for decimals) cannot represent many base-10 fractions exactly (e.g., `0.1 + 0.2 === 0.30000000000000004`, `19.99 * 100 === 1998.9999999999998`). Truncating or rounding those drifts by 1 poisha.
- **Accumulation across steps:** Sequential percentage steps (early bird → discount → fee → VAT → seat-split) amplify tiny binary rounding errors so seat net prices fail to sum back to `subtotal - discount`, or `payable` disagrees with a payment gateway by 1 BDT/poisha.
- **Fix:** Store and compute everything as **integer poisha**, convert percentages to integer basis points (`2.5%` → `250 / 10000`), and perform **half-up** / **largest-remainder** division using integer remainders only.

_(Share the seat list, coupon, and `at` timestamp for **TC-11** and I will write out the exact step-by-step hand rounding for its service fee and VAT.)_

---

### Fixes Made Over the Earlier AI's Code

1. **Removed `if (freeBefore.length !== 2)` bug** in the lonely-seat check (when 2 adjacent seats are left, selecting 1 _does_ create a new lonely seat and must be blocked; if the 2 seats were already lonely in separate rows, `wasLonely` already permits them).
2. **Aggregates all 422 violations at once** (`duplicate`, `maxSeats`, `lonelySeat`) instead of throwing on the first rule hit.
3. **Checks `holdExpiresAt > now`** inside `checkoutHold` and `deleteHold` (plus expires stale holds lazily) so an expired hold can never be checked out even if no background worker ran.
4. **Verifies `eventId` on `Idempotency-Key` replay** so reusing a key with a different event is rejected cleanly.
5. **DB-level concurrency guarantee:** Pairs `SELECT ... FOR UPDATE` + `Serializable` transaction with a PostgreSQL partial unique index on `"BookingSeat"("seatId") WHERE "taken" = true`.
6. **Adapted to your current project's conventions:** `catchAsync`, `sendResponse`, `middleware/auth.js` (default export), `middleware/error.js`, and `lib/prisma.js`.

---

### Rewritten Modules for Your Current Project

#### 1. `prisma/schema.prisma` additions

Add `BookingStatus`, `Booking`, `BookingSeat` (plus your `Promotion`, `Coupon`, `FeeRule`, `VatRule`, `RefundTier`, `Payment` models once shared), and run a custom migration adding the partial unique index so PostgreSQL itself rejects concurrent double-holds:

```sql
CREATE UNIQUE INDEX "BookingSeat_active_seat_idx"
ON "BookingSeat" ("seatId")
WHERE "taken" = true;
```

#### 2. `src/middleware/error.ts` (support structured violations on `HttpError`)

Ensure `HttpError` accepts an optional `violations` / `details` payload and your error handler includes it in JSON responses:

```ts
export interface RuleViolation {
  rule: string;
  seats: string[];
  message: string;
}

export class HttpError extends Error {
  statusCode: number;
  violations?: RuleViolation[];

  constructor(
    statusCode: number,
    message: string,
    violations?: RuleViolation[],
  ) {
    super(message);
    this.statusCode = statusCode;
    this.violations = violations;
  }
}
```

#### 3. `src/lib/clock.ts`

```ts
export function serverNow(): Date {
  return new Date();
}
```

---

#### 4. Part B — Pure Pricing & Refund Engine

`src/modules/pricing/pricing.service.ts` (zero DB calls, zero clock reads, zero floats):

```ts
export interface PriceableSeat {
  id: string;
  rowName: string;
  number: number;
  sectionName: string;
  pricePoisha: number;
}

export interface PromotionRule {
  name: string;
  percent: number; // e.g. 12
  cutoffAt: Date;
  sectionNames: string[];
}

export interface CouponRule {
  code: string;
  percent: number; // e.g. 15
  capPoisha: number; // 60000 (600 BDT)
  thresholdPoisha: number; // 500000 (5000 BDT)
  cutoffAt: Date;
}

export interface FeeRuleInput {
  percent: number; // e.g. 2.5
  minPoisha: number; // 4000 (40 BDT)
  maxPoisha: number; // 15000 (150 BDT)
}

export interface VatRuleInput {
  percent: number; // e.g. 5
}

export interface PricedBooking {
  grossPoisha: number;
  earlyBirdPoisha: number;
  subtotalPoisha: number;
  discountPoisha: number;
  discountName: string;
  feePoisha: number;
  vatPoisha: number;
  payablePoisha: number;
  netPoishaBySeat: Record<string, number>;
}

const EARLY_BIRD_CUTOFF = new Date("2027-01-01T00:00:00+06:00");
const STAGE15_CUTOFF = new Date("2027-01-10T00:00:00+06:00");

function roundHalfUp(numerator: number, denominator: number): number {
  const quotient = Math.trunc(numerator / denominator);
  const remainder = numerator % denominator;
  return remainder * 2 >= denominator ? quotient + 1 : quotient;
}

function roundPercentHalfUp(amountPoisha: number, percent: number): number {
  // Convert up to 2 decimal places of percent (e.g. 2.5% -> 250 / 10_000)
  const basisPoints = Math.round(percent * 100);
  return roundHalfUp(amountPoisha * basisPoints, 10_000);
}

export function priceBooking(
  seats: PriceableSeat[],
  promotions: PromotionRule[],
  coupon: CouponRule | null,
  at: Date,
  feeRule: FeeRuleInput = { percent: 2.5, minPoisha: 4_000, maxPoisha: 15_000 },
  vatRule: VatRuleInput = { percent: 5 },
  couponCode?: string,
): PricedBooking {
  // Step 1: Gross
  const grossPoisha = seats.reduce((sum, s) => sum + s.pricePoisha, 0);

  // Step 2: P1 Early bird (per seat)
  const earlyBirdRule = promotions.find((p) => p.name === "P1") ?? {
    name: "P1",
    percent: 12,
    cutoffAt: EARLY_BIRD_CUTOFF,
    sectionNames: ["GOLD", "SILVER"],
  };

  let earlyBirdPoisha = 0;
  const afterEarlyBird = seats.map((seat) => {
    const eligible =
      at.getTime() < earlyBirdRule.cutoffAt.getTime() &&
      earlyBirdRule.sectionNames
        .map((n) => n.toUpperCase())
        .includes(seat.sectionName.toUpperCase());

    const eb = eligible
      ? roundPercentHalfUp(seat.pricePoisha, earlyBirdRule.percent)
      : 0;
    earlyBirdPoisha += eb;
    return { seat, afterEb: seat.pricePoisha - eb };
  });

  const subtotalPoisha = grossPoisha - earlyBirdPoisha;

  // Step 3: Booking discount (pick larger; tie -> P2)
  const p2Discount =
    seats.length >= 4 ? roundPercentHalfUp(subtotalPoisha, 8) : 0;

  let p3Discount = 0;
  const activeCoupon =
    coupon ??
    (couponCode?.trim().toUpperCase() === "STAGE15"
      ? {
          code: "STAGE15",
          percent: 15,
          capPoisha: 60_000,
          thresholdPoisha: 500_000,
          cutoffAt: STAGE15_CUTOFF,
        }
      : null);

  if (
    activeCoupon &&
    couponCode?.trim().toUpperCase() === activeCoupon.code.toUpperCase() &&
    subtotalPoisha >= activeCoupon.thresholdPoisha &&
    at.getTime() < activeCoupon.cutoffAt.getTime()
  ) {
    const rawP3 = roundPercentHalfUp(subtotalPoisha, activeCoupon.percent);
    p3Discount = Math.min(rawP3, activeCoupon.capPoisha);
  }

  let discountPoisha = 0;
  let discountName = "";
  if (p2Discount >= p3Discount && p2Discount > 0) {
    discountPoisha = p2Discount;
    discountName = "P2";
  } else if (p3Discount > p2Discount) {
    discountPoisha = p3Discount;
    discountName = "P3";
  }

  const discountedSubtotal = subtotalPoisha - discountPoisha;

  // Step 4: Service fee (2.5%, min 40 BDT, max 150 BDT)
  const rawFee = roundPercentHalfUp(discountedSubtotal, feeRule.percent);
  const feePoisha = Math.min(
    Math.max(rawFee, feeRule.minPoisha),
    feeRule.maxPoisha,
  );

  // Step 5: VAT (5% of subtotal - discount + service fee)
  const vatPoisha = roundPercentHalfUp(
    discountedSubtotal + feePoisha,
    vatRule.percent,
  );

  // Step 6: Payable rounded half-up to whole BDT (100 poisha)
  const rawPayable = discountedSubtotal + feePoisha + vatPoisha;
  const payablePoisha = roundHalfUp(rawPayable, 100) * 100;

  // Net price per seat (largest remainder, tie -> rowName asc, then number asc)
  const netPoishaBySeat: Record<string, number> = {};

  if (discountPoisha === 0 || subtotalPoisha === 0) {
    for (const item of afterEarlyBird) {
      netPoishaBySeat[item.seat.id] = item.afterEb;
    }
  } else {
    const allocations = afterEarlyBird.map(({ seat, afterEb }) => {
      const numerator = discountPoisha * afterEb;
      const floorShare = Math.trunc(numerator / subtotalPoisha);
      const remainder = numerator % subtotalPoisha;
      return { seat, afterEb, floorShare, remainder };
    });

    const allocatedSum = allocations.reduce((s, a) => s + a.floorShare, 0);
    const leftover = discountPoisha - allocatedSum;

    const ranked = [...allocations].sort((a, b) => {
      if (b.remainder !== a.remainder) return b.remainder - a.remainder;
      const rowCmp = a.seat.rowName.localeCompare(b.seat.rowName);
      if (rowCmp !== 0) return rowCmp;
      return a.seat.number - b.seat.number;
    });

    const bonusSeatIds = new Set(
      ranked.slice(0, leftover).map((a) => a.seat.id),
    );

    for (const item of allocations) {
      const seatDiscount =
        item.floorShare + (bonusSeatIds.has(item.seat.id) ? 1 : 0);
      netPoishaBySeat[item.seat.id] = item.afterEb - seatDiscount;
    }
  }

  return {
    grossPoisha,
    earlyBirdPoisha,
    subtotalPoisha,
    discountPoisha,
    discountName,
    feePoisha,
    vatPoisha,
    payablePoisha,
    netPoishaBySeat,
  };
}
```

`src/modules/pricing/refund.ts`:

```ts
export interface RefundTierInput {
  hours: number;
  percent: number;
}

const DEFAULT_REFUND_TIERS: RefundTierInput[] = [
  { hours: 72, percent: 90 },
  { hours: 24, percent: 50 },
];

export function refundPerSeat(
  netPoisha: number,
  startsAt: Date,
  at: Date,
  tiers: RefundTierInput[] = DEFAULT_REFUND_TIERS,
): number {
  const msUntilStart = startsAt.getTime() - at.getTime();
  const sortedTiers = [...tiers].sort((a, b) => b.hours - a.hours);

  for (const tier of sortedTiers) {
    if (msUntilStart >= tier.hours * 3_600_000) {
      const basisPoints = Math.round(tier.percent * 100);
      const numerator = netPoisha * basisPoints;
      const quotient = Math.trunc(numerator / 10_000);
      const remainder = numerator % 10_000;
      return remainder * 2 >= 10_000 ? quotient + 1 : quotient;
    }
  }
  return 0;
}
```

---

#### 5. Seat Availability on `event` (`src/modules/event/*`)

Add `getEventSeats` to `EventService`, `EventController`, and `eventRoutes` (`GET /events/:id/seats`) so expired holds are freed lazily and the seat map returns `taken`:

```ts
// Inside EventService
getEventSeats: async (eventId: string, user?: AuthUser) => {
  const event = await prisma.event.findUnique({
    where: { id: eventId },
    include: {
      sections: {
        orderBy: { pricePoisha: "desc" },
        include: {
          rows: {
            orderBy: { name: "asc" },
            include: { seats: { orderBy: { number: "asc" } } },
          },
        },
      },
    },
  });

  if (!event) throw new HttpError(404, "Event not found");
  if (user?.role === "ORGANIZER" && event.organizerId !== user.id) {
    throw new HttpError(404, "Event not found");
  }

  const now = serverNow();
  await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`
      UPDATE "Booking"
      SET "status" = 'EXPIRED', "updatedAt" = ${now}
      WHERE "status" = 'HELD' AND "holdExpiresAt" <= ${now}
    `;
    await tx.$executeRaw`
      UPDATE "BookingSeat"
      SET "taken" = false
      WHERE "bookingId" IN (
        SELECT "id" FROM "Booking" WHERE "status" = 'EXPIRED'
      ) AND "taken" = true
    `;
  });

  const takenRows = await prisma.bookingSeat.findMany({
    where: { taken: true, booking: { eventId } },
    select: { seatId: true },
  });
  const takenSet = new Set(takenRows.map((s) => s.seatId));

  return {
    event,
    seats: event.sections.flatMap((section) =>
      section.rows.flatMap((row) =>
        row.seats.map((seat) => ({
          id: seat.id,
          section: section.name,
          pricePoisha: section.pricePoisha,
          row: row.name,
          number: seat.number,
          taken: takenSet.has(seat.id),
        })),
      ),
    ),
    serverTime: now.toISOString(),
  };
};
```

---

#### 6. Part A — Holds Module (`src/modules/hold/*`)

`src/modules/hold/hold.schema.ts`:

```ts
import { z } from "zod";

export const holdSchema = z.object({
  eventId: z.string().min(1),
  seatIds: z.array(z.string().min(1)).min(1),
});

export const checkoutHoldSchema = z.object({
  couponCode: z.string().trim().min(1).optional(),
});
```

`src/modules/hold/hold.rateLimit.ts`:

```ts
import type { NextFunction, Request, Response } from "express";
import { HttpError } from "../../middleware/error.js";

const accountAttempts = new Map<string, { count: number; resetAt: number }>();

export function holdRateLimit(
  req: Request,
  _res: Response,
  next: NextFunction,
) {
  const key = req.user!.id;
  const now = Date.now();
  const limit = Number(process.env.HOLD_RATE_LIMIT_MAX ?? 10);
  const windowMs = Number(process.env.HOLD_RATE_LIMIT_WINDOW_MS ?? 60_000);

  let entry = accountAttempts.get(key);
  if (!entry || entry.resetAt <= now) {
    entry = { count: 0, resetAt: now + windowMs };
  }
  entry.count += 1;
  accountAttempts.set(key, entry);

  if (entry.count > limit) {
    throw new HttpError(429, "Too many hold requests");
  }
  next();
}
```

`src/modules/hold/hold.service.ts`:

```ts
import { Prisma } from "@prisma/client"; // adjust to your generated client path if customized
import { prisma } from "../../lib/prisma.js";
import { serverNow } from "../../lib/clock.js";
import { HttpError, type RuleViolation } from "../../middleware/error.js";
import { priceBooking } from "../pricing/pricing.service.js";

type SeatGeometry = { id: string; rowId: string; number: number };

function holdBody(id: string, expiresAt: Date, seatIds: string[], now: Date) {
  return {
    holdId: id,
    seatIds,
    expiresAt: expiresAt.toISOString(),
    serverTime: now.toISOString(),
  };
}

async function expireStaleHolds(tx: Prisma.TransactionClient, now: Date) {
  await tx.$executeRaw`
    UPDATE "Booking"
    SET "status" = 'EXPIRED', "updatedAt" = ${now}
    WHERE "status" = 'HELD' AND "holdExpiresAt" <= ${now}
  `;
  await tx.$executeRaw`
    UPDATE "BookingSeat"
    SET "taken" = false
    WHERE "bookingId" IN (
      SELECT "id" FROM "Booking" WHERE "status" = 'EXPIRED'
    ) AND "taken" = true
  `;
}

export async function createHold(
  userId: string,
  eventId: string,
  seatIds: string[],
  idempotencyKey: string,
) {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      return await createHoldAttempt(userId, eventId, seatIds, idempotencyKey);
    } catch (error: unknown) {
      const code = (error as { code?: string }).code;
      if (code !== "P2034" && code !== "P2028") throw error;
    }
  }
  return createHoldAttempt(userId, eventId, seatIds, idempotencyKey);
}

async function createHoldAttempt(
  userId: string,
  eventId: string,
  seatIds: string[],
  idempotencyKey: string,
) {
  return prisma.$transaction(
    async (tx) => {
      const now = serverNow();

      // Lock all event seats to serialize concurrent hold & lonely-seat checks
      await tx.$queryRaw(
        Prisma.sql`SELECT "id" FROM "Seat" WHERE "eventId" = ${eventId} ORDER BY "id" FOR UPDATE`,
      );

      await expireStaleHolds(tx, now);

      // Idempotency replay check
      const existing = await tx.booking.findFirst({
        where: { customerId: userId, idempotencyKey },
        include: { seats: { select: { seatId: true } } },
      });
      if (existing) {
        const existingIds = existing.seats.map((s) => s.seatId).sort();
        const requestedIds = [...seatIds].sort();
        if (
          existing.eventId !== eventId ||
          JSON.stringify(existingIds) !== JSON.stringify(requestedIds)
        ) {
          throw new HttpError(
            422,
            "Idempotency key reused with a different selection",
          );
        }
        return holdBody(
          existing.id,
          existing.holdExpiresAt!,
          existing.seats.map((s) => s.seatId),
          now,
        );
      }

      const event = await tx.event.findUnique({ where: { id: eventId } });
      if (!event) throw new HttpError(404, "Event not found");

      const uniqueIds = [...new Set(seatIds)];
      const seats = await tx.seat.findMany({
        where: { id: { in: uniqueIds }, eventId },
        select: { id: true, rowId: true, number: true },
      });
      if (seats.length !== uniqueIds.length) {
        throw new HttpError(422, "All seats must belong to the event", [
          {
            rule: "invalidSeat",
            seats: uniqueIds.filter((id) => !seats.some((s) => s.id === id)),
            message: "All selected seats must belong to this event.",
          },
        ]);
      }

      // 409 if any requested seat is currently taken
      const active = await tx.bookingSeat.findMany({
        where: { seatId: { in: uniqueIds }, taken: true },
        select: { seatId: true },
      });
      if (active.length > 0) {
        const taken = [...new Set(active.map((s) => s.seatId))].sort();
        throw new HttpError(
          409,
          "Seats already taken",
          taken.map((seatId) => ({
            rule: "taken",
            seats: [seatId],
            message: `${seatId} is already taken.`,
          })),
        );
      }

      // Collect ALL 422 rule violations at once
      const violations: RuleViolation[] = [];

      if (uniqueIds.length !== seatIds.length) {
        violations.push({
          rule: "duplicate",
          seats: uniqueIds,
          message: "A seat cannot be selected twice.",
        });
      }

      if (seatIds.length > event.maxSeats) {
        violations.push({
          rule: "maxSeats",
          seats: seatIds,
          message: `Maximum ${event.maxSeats} seats per booking.`,
        });
      }

      // Lonely seat check
      const allSeats = await tx.$queryRaw<SeatGeometry[]>(Prisma.sql`
        SELECT "id", "rowId", "number"
        FROM "Seat"
        WHERE "eventId" = ${eventId}
        ORDER BY "rowId", "number"
      `);

      const takenRows = await tx.bookingSeat.findMany({
        where: { taken: true, booking: { eventId } },
        select: { seatId: true },
      });
      const takenSet = new Set(takenRows.map((s) => s.seatId));
      const selectionSet = new Set(uniqueIds);

      const seatsByRow = new Map<string, SeatGeometry[]>();
      for (const s of allSeats) {
        const list = seatsByRow.get(s.rowId) ?? [];
        list.push(s);
        seatsByRow.set(s.rowId, list);
      }

      const newlyLonelySeats: string[] = [];
      for (const rowSeats of seatsByRow.values()) {
        for (let i = 0; i < rowSeats.length; i++) {
          const seat = rowSeats[i];
          if (takenSet.has(seat.id) || selectionSet.has(seat.id)) continue;

          const left = i > 0 ? rowSeats[i - 1] : undefined;
          const right = i < rowSeats.length - 1 ? rowSeats[i + 1] : undefined;

          const wasLonelyBefore =
            (!left || takenSet.has(left.id)) &&
            (!right || takenSet.has(right.id));
          if (wasLonelyBefore) continue;

          const leftTakenAfter =
            !left || takenSet.has(left.id) || selectionSet.has(left.id);
          const rightTakenAfter =
            !right || takenSet.has(right.id) || selectionSet.has(right.id);

          if (leftTakenAfter && rightTakenAfter) {
            newlyLonelySeats.push(seat.id);
          }
        }
      }

      if (newlyLonelySeats.length > 0) {
        violations.push({
          rule: "lonelySeat",
          seats: newlyLonelySeats,
          message: `Selection creates lonely seat(s): ${newlyLonelySeats.join(", ")}.`,
        });
      }

      if (violations.length > 0) {
        throw new HttpError(
          422,
          "Seat selection violates booking rules",
          violations,
        );
      }

      const holdExpiresAt = new Date(
        now.getTime() + event.holdMinutes * 60 * 1000,
      );
      const booking = await tx.booking.create({
        data: {
          eventId,
          customerId: userId,
          status: "HELD",
          holdCreatedAt: now,
          holdExpiresAt,
          idempotencyKey,
          seats: {
            create: uniqueIds.map((seatId) => ({ seatId, taken: true })),
          },
        },
      });

      return holdBody(booking.id, holdExpiresAt, uniqueIds, now);
    },
    { isolationLevel: "Serializable", maxWait: 5000, timeout: 10000 },
  );
}

export async function getHold(userId: string, eventId?: string) {
  const now = serverNow();
  const booking = await prisma.booking.findFirst({
    where: {
      customerId: userId,
      status: "HELD",
      holdExpiresAt: { gt: now },
      ...(eventId ? { eventId } : {}),
    },
    include: { seats: true },
    orderBy: { holdCreatedAt: "desc" },
  });
  if (!booking) throw new HttpError(404, "No active hold");
  return holdBody(
    booking.id,
    booking.holdExpiresAt!,
    booking.seats.map((s) => s.seatId),
    now,
  );
}

export async function deleteHold(userId: string, holdId: string) {
  await prisma.$transaction(async (tx) => {
    const now = serverNow();
    await expireStaleHolds(tx, now);

    const booking = await tx.booking.findFirst({
      where: {
        id: holdId,
        customerId: userId,
        status: "HELD",
        holdExpiresAt: { gt: now },
      },
    });
    if (!booking) throw new HttpError(404, "Hold not found or already expired");

    await tx.booking.update({
      where: { id: holdId },
      data: { status: "CANCELLED", updatedAt: now },
    });
    await tx.bookingSeat.updateMany({
      where: { bookingId: holdId },
      data: { taken: false, cancelled: true },
    });
  });

  return { released: true };
}

export async function checkoutHold(
  userId: string,
  holdId: string,
  couponCode?: string,
) {
  const now = serverNow();
  const booking = await prisma.booking.findFirst({
    where: {
      id: holdId,
      customerId: userId,
      status: "HELD",
      holdExpiresAt: { gt: now },
    },
    include: {
      seats: {
        include: {
          seat: { include: { row: { include: { section: true } } } },
        },
      },
      event: true,
    },
  });

  if (!booking) throw new HttpError(404, "Hold not found or expired");

  const at = booking.holdCreatedAt ?? now;
  const priceSeats = booking.seats.map((bs) => ({
    id: bs.seatId,
    rowName: bs.seat.row.name,
    number: bs.seat.number,
    sectionName: bs.seat.row.section.name,
    pricePoisha: bs.seat.row.section.pricePoisha,
  }));

  // Once you share your Promotion/Coupon/FeeRule/VatRule schema, we can load those from DB here
  const priced = priceBooking(
    priceSeats,
    [],
    null,
    at,
    undefined,
    undefined,
    couponCode,
  );

  await prisma.$transaction(async (tx) => {
    await tx.booking.update({
      where: { id: holdId },
      data: {
        couponCode: couponCode ?? null,
        grossPoisha: priced.grossPoisha,
        earlyBirdPoisha: priced.earlyBirdPoisha,
        discountPoisha: priced.discountPoisha,
        discountName: priced.discountName || null,
        feePoisha: priced.feePoisha,
        vatPoisha: priced.vatPoisha,
        payablePoisha: priced.payablePoisha,
      },
    });
    for (const [seatId, netPoisha] of Object.entries(priced.netPoishaBySeat)) {
      await tx.bookingSeat.updateMany({
        where: { bookingId: holdId, seatId },
        data: { netPoisha },
      });
    }
  });

  return priced;
}
```

`src/modules/hold/hold.controller.ts` & `src/modules/hold/hold.routes.ts`:

```ts
// hold.controller.ts
import type { Request, Response } from "express";
import { catchAsync } from "../../lib/catchAsync.js";
import { sendResponse } from "../../lib/sendResponse.js";
import { HttpError } from "../../middleware/error.js";
import { checkoutHoldSchema, holdSchema } from "./hold.schema.js";
import {
  checkoutHold,
  createHold,
  deleteHold,
  getHold,
} from "./hold.service.js";

const HoldController = {
  createHold: catchAsync(async (req: Request, res: Response) => {
    const key = req.header("Idempotency-Key");
    if (!key) throw new HttpError(400, "Idempotency-Key is required");
    const input = holdSchema.parse(req.body);
    const data = await createHold(
      req.user!.id,
      input.eventId,
      input.seatIds,
      key,
    );
    sendResponse(res, { statusCode: 201, message: "Seats held", data });
  }),

  getHold: catchAsync(async (req: Request, res: Response) => {
    const eventId =
      typeof req.query.eventId === "string" ? req.query.eventId : undefined;
    const data = await getHold(req.user!.id, eventId);
    sendResponse(res, { statusCode: 200, message: "Hold retrieved", data });
  }),

  deleteHold: catchAsync(async (req: Request, res: Response) => {
    const data = await deleteHold(req.user!.id, req.params.holdId as string);
    sendResponse(res, { statusCode: 200, message: "Hold released", data });
  }),

  checkoutHold: catchAsync(async (req: Request, res: Response) => {
    const { couponCode } = checkoutHoldSchema.parse(req.body ?? {});
    const data = await checkoutHold(
      req.user!.id,
      req.params.holdId as string,
      couponCode,
    );
    sendResponse(res, { statusCode: 200, message: "Hold priced", data });
  }),
};

export default HoldController;
```

```ts
// hold.routes.ts
import { Router } from "express";
import auth from "../../middleware/auth.js";
import HoldController from "./hold.controller.js";
import { holdRateLimit } from "./hold.rateLimit.js";

const holdRoutes = Router();

holdRoutes.post(
  "/",
  auth("CUSTOMER"),
  holdRateLimit,
  HoldController.createHold,
);
holdRoutes.get("/current", auth("CUSTOMER"), HoldController.getHold);
holdRoutes.delete("/:holdId", auth("CUSTOMER"), HoldController.deleteHold);
holdRoutes.post(
  "/:holdId/checkout",
  auth("CUSTOMER"),
  HoldController.checkoutHold,
);

export default holdRoutes;
```

---

#### 7. Bookings & Refunds (`src/modules/booking/*`)

`src/modules/booking/booking.service.ts`:

```ts
import { prisma } from "../../lib/prisma.js";
import { HttpError } from "../../middleware/error.js";
import { serverNow } from "../../lib/clock.js";
import { refundPerSeat } from "../pricing/refund.js";

export async function myBookings(customerId: string) {
  return prisma.booking.findMany({
    where: { customerId },
    include: {
      event: true,
      seats: { include: { seat: true } },
      payments: true,
    },
    orderBy: { createdAt: "desc" },
  });
}

export async function refundPreview(
  customerId: string,
  bookingId: string,
  seatIds: string[],
) {
  if (seatIds.length === 0) {
    throw new HttpError(400, "Select at least one seat to refund");
  }
  const uniqueSeatIds = [...new Set(seatIds)];

  const booking = await prisma.booking.findFirst({
    where: { id: bookingId, customerId },
    include: { event: true, seats: true },
  });
  if (!booking) throw new HttpError(404, "Booking not found");
  if (booking.status !== "PAID") {
    throw new HttpError(409, "Only paid bookings can be cancelled");
  }

  const selected = booking.seats.filter(
    (s) => uniqueSeatIds.includes(s.seatId) && !s.cancelled,
  );
  if (selected.length !== uniqueSeatIds.length) {
    throw new HttpError(409, "Seat cannot be refunded twice");
  }

  const now = serverNow();
  const seats = selected.map((seat) => ({
    seatId: seat.seatId,
    refundPoisha: refundPerSeat(
      seat.netPoisha ?? 0,
      booking.event.startsAt,
      now,
    ),
  }));

  return {
    bookingId,
    seatIds: seats.map((s) => s.seatId),
    refundPoisha: seats.reduce((sum, s) => sum + s.refundPoisha, 0),
    seats,
  };
}

export async function refundConfirm(
  customerId: string,
  bookingId: string,
  seatIds: string[],
) {
  return prisma.$transaction(
    async (tx) => {
      const preview = await refundPreview(customerId, bookingId, seatIds);

      await tx.$queryRaw`
        SELECT "id" FROM "Seat"
        WHERE "eventId" = (SELECT "eventId" FROM "Booking" WHERE "id" = ${bookingId})
        ORDER BY "id"
        FOR UPDATE
      `;

      for (const seat of preview.seats) {
        const updated = await tx.bookingSeat.updateMany({
          where: { bookingId, seatId: seat.seatId, cancelled: false },
          data: {
            cancelled: true,
            taken: false,
            refundedPoisha: seat.refundPoisha,
          },
        });
        if (updated.count !== 1) {
          throw new HttpError(409, "Seat cannot be refunded twice");
        }
      }

      const remaining = await tx.bookingSeat.count({
        where: { bookingId, cancelled: false },
      });
      const nextStatus = remaining === 0 ? "REFUNDED" : "PAID";

      await tx.booking.update({
        where: { id: bookingId },
        data: { status: nextStatus, updatedAt: serverNow() },
      });

      return { ...preview, status: nextStatus };
    },
    { isolationLevel: "Serializable" },
  );
}
```

`src/modules/booking/booking.routes.ts`:

```ts
import { Router, type Request, type Response } from "express";
import auth from "../../middleware/auth.js";
import { catchAsync } from "../../lib/catchAsync.js";
import { sendResponse } from "../../lib/sendResponse.js";
import { myBookings, refundConfirm, refundPreview } from "./booking.service.js";

const bookingRoutes = Router();

bookingRoutes.get(
  "/",
  auth("CUSTOMER"),
  catchAsync(async (req: Request, res: Response) => {
    const data = await myBookings(req.user!.id);
    sendResponse(res, { statusCode: 200, message: "Bookings retrieved", data });
  }),
);

bookingRoutes.post(
  "/:bookingId/refund/preview",
  auth("CUSTOMER"),
  catchAsync(async (req: Request, res: Response) => {
    const data = await refundPreview(
      req.user!.id,
      req.params.bookingId as string,
      req.body?.seatIds ?? [],
    );
    sendResponse(res, { statusCode: 200, message: "Refund preview", data });
  }),
);

bookingRoutes.post(
  "/:bookingId/refund",
  auth("CUSTOMER"),
  catchAsync(async (req: Request, res: Response) => {
    const data = await refundConfirm(
      req.user!.id,
      req.params.bookingId as string,
      req.body?.seatIds ?? [],
    );
    sendResponse(res, { statusCode: 200, message: "Refund processed", data });
  }),
);

export default bookingRoutes;
```

Share the `Promotion`/`Coupon`/`FeeRule`/`VatRule`/`RefundTier`/`Payment` Prisma models and `src/middleware/error.ts` when ready so we can finalize DB-driven rule loading and payment confirmation.

---

## You

model Promotion {
id String @id @default(cuid())
eventId String
name String
percent Int
cutoffAt DateTime
sectionNames String[]
@@index([eventId])
}

model Coupon {
id String @id @default(cuid())
eventId String
code String
percent Int
capPoisha Int
thresholdPoisha Int
cutoffAt DateTime
@@unique([eventId, code])
}

model FeeRule {
id String @id @default(cuid())
eventId String @unique
percent Int
minPoisha Int
maxPoisha Int
}

model VatRule {
id String @id @default(cuid())
eventId String @unique
percent Int
}

model RefundTier {
id String @id @default(cuid())
eventId String
hours Int
percent Int
@@index([eventId, hours])
}
model Payment {
id String @id @default(cuid())
bookingId String
booking Booking @relation(fields: [bookingId], references: [id])
paymentRef String
amountBdt Int
succeeded Boolean
createdAt DateTime @default(now())
@@index([bookingId, createdAt])
}

model WebhookEvent {
id String @id @default(cuid())
eventId String
type String
paymentRef String
amountBdt Int
accepted Boolean
reason String?
rawBody String
receivedAt DateTime @default(now())
@@index([eventId, receivedAt])
}

model Ticket {
id String @id @default(cuid())
bookingSeatId String @unique
code String @unique
createdAt DateTime @default(now())
}
skip bookings for now, only do the hold logic, then we will move to bookings
realtime.ts
import { Redis } from "ioredis";
import { required } from "../config/env.js";

const sequences = new Map<string, number>();
const publisher = new Redis(process.env.REDIS_URL ?? "redis://redis:6379", { maxRetriesPerRequest: null });

export async function publishSeatChange(eventId: string, payload: Record<string, unknown>) {
const sequence = (sequences.get(eventId) ?? 0) + 1;
sequences.set(eventId, sequence);
await publisher.publish(`event:${eventId}`, JSON.stringify({ eventId, sequence, ...payload }));
}

export function createRealtimeRedis() {
return new Redis(process.env.REDIS_URL ?? "redis://redis:6379", { maxRetriesPerRequest: null });
}
no tc needed, just do the logical things for holds

import type { NextFunction, Request, Response } from "express";
import { ZodError } from "zod";

export class HttpError extends Error {
constructor(
public status: number,
message: string,
public details?: unknown,
) {
super(message);
}
}

from current project
export function errorHandler(
error: unknown,
\_req: Request,
res: Response,
\_next: NextFunction,
) {
if (error instanceof ZodError) {
res
.status(400)
.json({ message: "Invalid request", details: error.flatten() });
return;
}
if (error instanceof HttpError) {
res
.status(error.status)
.json({ message: error.message, details: error.details });
return;
}
console.error(error);
res.status(500).json({ error: "Internal server error" });
}

app.ts
import express, { type Application } from "express";
import { env } from "./config/env.js";
import { errorHandler } from "./middleware/error.js";
import authRoutes from "./modules/auth/auth.route.js";
import auth from "./middleware/auth.js";
import eventRoutes from "./modules/event/event.route.js";

const app: Application = express();

app.use(express.json());
app.get("/api/health", (\_req, res) =>
res.json({ ok: true, serverTime: new Date().toISOString() }),
);

app.use("/api/auth", authRoutes);
app.use("/api/events", eventRoutes);

app.use(errorHandler);

export default app;

again, only perform the holds, booking and payment later. make sure realtime works as well. besides do the frontend also

---

## AI Studio

Here is the complete **Seat Holds + Realtime (Redis SSE)** implementation adapted to your current project (`HttpError(status, message, details)`, `catchAsync`, `sendResponse`, `middleware/auth.js`, `app.ts`), skipping bookings/payments for now, followed by the updated **Frontend** with interactive seat selection, `Idempotency-Key` retries, countdown timer, and live SSE updates.

---

## Part 1: Backend (Holds + Realtime)

### 1. `prisma/schema.prisma`

Add `BookingStatus`, `Booking`, and `BookingSeat` (and connect `bookings Booking[]` on `User` and `Event`, plus `bookingSeats BookingSeat[]` on `Seat`).

```prisma
enum BookingStatus {
  HELD
  PAID
  EXPIRED
  CANCELLED
  REFUND_REQUIRED
  AMOUNT_MISMATCH
  REFUNDED
}

model Booking {
  id              String        @id @default(cuid())
  eventId         String
  event           Event         @relation(fields: [eventId], references: [id])
  customerId      String
  customer        User          @relation(fields: [customerId], references: [id])
  status          BookingStatus
  holdExpiresAt   DateTime?
  holdCreatedAt   DateTime?
  idempotencyKey  String?
  couponCode      String?
  grossPoisha     Int?
  earlyBirdPoisha Int?
  discountPoisha  Int?
  discountName    String?
  feePoisha       Int?
  vatPoisha       Int?
  payablePoisha   Int?
  mismatchReason  String?
  createdAt       DateTime      @default(now())
  updatedAt       DateTime      @updatedAt
  seats           BookingSeat[]
  payments        Payment[]

  @@unique([customerId, idempotencyKey])
  @@index([eventId, status, createdAt])
  @@index([customerId, createdAt])
}

model BookingSeat {
  id             String  @id @default(cuid())
  bookingId      String
  booking        Booking @relation(fields: [bookingId], references: [id])
  seatId         String
  seat           Seat    @relation(fields: [seatId], references: [id])
  netPoisha      Int?
  cancelled      Boolean @default(false)
  taken          Boolean @default(true)
  refundedPoisha Int     @default(0)

  @@unique([bookingId, seatId])
  @@index([seatId, cancelled])
}
```

> **Mandatory DB constraint (create an empty Prisma migration with `--create-only` and add this SQL):**
> This guarantees at the PostgreSQL level that two concurrent requests can never hold the same seat even if application code races.

```sql
CREATE UNIQUE INDEX "BookingSeat_active_seat_idx"
ON "BookingSeat" ("seatId")
WHERE "taken" = true;
```

---

### 2. `src/lib/clock.ts` & `src/lib/realtime.ts`

`src/lib/clock.ts`:

```ts
export function serverNow(): Date {
  return new Date();
}
```

`src/lib/realtime.ts`:

```ts
import { Redis } from "ioredis";

const redisUrl = process.env.REDIS_URL ?? "redis://localhost:6379";
const sequences = new Map<string, number>();

const publisher = new Redis(redisUrl, { maxRetriesPerRequest: null });
publisher.on("error", (err) => {
  console.error("Redis publisher error:", err.message);
});

export async function publishSeatChange(
  eventId: string,
  payload: Record<string, unknown>,
) {
  const sequence = (sequences.get(eventId) ?? 0) + 1;
  sequences.set(eventId, sequence);

  try {
    await publisher.publish(
      `event:${eventId}`,
      JSON.stringify({ eventId, sequence, ...payload }),
    );
  } catch (err) {
    console.error("Failed to publish seat change:", err);
  }
}

export function createRealtimeRedis() {
  const client = new Redis(redisUrl, { maxRetriesPerRequest: null });
  client.on("error", (err) => {
    console.error("Redis subscriber error:", err.message);
  });
  return client;
}
```

---

### 3. Holds Module (`src/modules/hold/*`)

`src/modules/hold/hold.schema.ts`:

```ts
import { z } from "zod";

export const holdSchema = z.object({
  eventId: z.string().min(1),
  seatIds: z.array(z.string().min(1)).min(1),
});
```

`src/modules/hold/hold.rateLimit.ts`:

```ts
import type { NextFunction, Request, Response } from "express";
import { HttpError } from "../../middleware/error.js";

const accountAttempts = new Map<string, { count: number; resetAt: number }>();

export function holdRateLimit(
  req: Request,
  _res: Response,
  next: NextFunction,
) {
  const key = req.user!.id;
  const now = Date.now();
  const limit = Number(process.env.HOLD_RATE_LIMIT_MAX ?? 10);
  const windowMs = Number(process.env.HOLD_RATE_LIMIT_WINDOW_MS ?? 60_000);

  let entry = accountAttempts.get(key);
  if (!entry || entry.resetAt <= now) {
    entry = { count: 0, resetAt: now + windowMs };
  }
  entry.count += 1;
  accountAttempts.set(key, entry);

  if (entry.count > limit) {
    throw new HttpError(429, "Too many hold requests");
  }
  next();
}
```

`src/modules/hold/hold.service.ts`:

```ts
import { Prisma } from "@prisma/client"; // update if using a custom Prisma output path
import { prisma } from "../../lib/prisma.js";
import { serverNow } from "../../lib/clock.js";
import { HttpError } from "../../middleware/error.js";
import { publishSeatChange } from "../../lib/realtime.js";

type SeatGeometry = { id: string; rowId: string; number: number };

export interface HoldViolation {
  rule: string;
  seats: string[];
  message: string;
}

function holdBody(
  id: string,
  eventId: string,
  expiresAt: Date,
  seatIds: string[],
  now: Date,
) {
  return {
    holdId: id,
    eventId,
    seatIds,
    expiresAt: expiresAt.toISOString(),
    serverTime: now.toISOString(),
  };
}

export async function expireStaleHolds(
  tx: Prisma.TransactionClient,
  now: Date,
  targetEventId?: string,
) {
  const expiredSeats = await tx.$queryRaw<
    Array<{ eventId: string; seatId: string }>
  >(Prisma.sql`
    WITH expired_bookings AS (
      UPDATE "Booking"
      SET "status" = 'EXPIRED', "updatedAt" = ${now}
      WHERE "status" = 'HELD'
        AND "holdExpiresAt" <= ${now}
        ${targetEventId ? Prisma.sql`AND "eventId" = ${targetEventId}` : Prisma.empty}
      RETURNING "id", "eventId"
    ),
    released_seats AS (
      UPDATE "BookingSeat"
      SET "taken" = false
      WHERE "taken" = true
        AND "bookingId" IN (SELECT "id" FROM expired_bookings)
      RETURNING "bookingId", "seatId"
    )
    SELECT eb."eventId", rs."seatId"
    FROM released_seats rs
    JOIN expired_bookings eb ON eb."id" = rs."bookingId"
  `);

  const byEvent = new Map<string, string[]>();
  for (const row of expiredSeats) {
    const list = byEvent.get(row.eventId) ?? [];
    list.push(row.seatId);
    byEvent.set(row.eventId, list);
  }
  return byEvent;
}

async function publishExpiredMap(byEvent: Map<string, string[]>) {
  for (const [eventId, seatIds] of byEvent.entries()) {
    if (seatIds.length > 0) {
      await publishSeatChange(eventId, { type: "expired", seatIds });
    }
  }
}

export async function createHold(
  userId: string,
  eventId: string,
  seatIds: string[],
  idempotencyKey: string,
) {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      return await createHoldAttempt(userId, eventId, seatIds, idempotencyKey);
    } catch (error: unknown) {
      const code = (error as { code?: string }).code;
      if (code !== "P2034" && code !== "P2028") throw error;
    }
  }
  return createHoldAttempt(userId, eventId, seatIds, idempotencyKey);
}

async function createHoldAttempt(
  userId: string,
  eventId: string,
  seatIds: string[],
  idempotencyKey: string,
) {
  let expiredByEvent = new Map<string, string[]>();
  let createdHold: ReturnType<typeof holdBody> | null = null;

  try {
    await prisma.$transaction(
      async (tx) => {
        const now = serverNow();

        // Lock all seats for this event to serialize concurrent holds & lonely-seat checks
        await tx.$queryRaw(
          Prisma.sql`SELECT "id" FROM "Seat" WHERE "eventId" = ${eventId} ORDER BY "id" FOR UPDATE`,
        );

        // Lazy expiry (works immediately even with no background worker)
        expiredByEvent = await expireStaleHolds(tx, now, eventId);

        // Idempotency replay check
        const existing = await tx.booking.findFirst({
          where: { customerId: userId, idempotencyKey },
          include: { seats: { select: { seatId: true } } },
        });
        if (existing) {
          const existingIds = existing.seats.map((s) => s.seatId).sort();
          const requestedIds = [...seatIds].sort();
          if (
            existing.eventId !== eventId ||
            JSON.stringify(existingIds) !== JSON.stringify(requestedIds)
          ) {
            throw new HttpError(
              422,
              "Idempotency key reused with a different selection",
            );
          }
          createdHold = holdBody(
            existing.id,
            existing.eventId,
            existing.holdExpiresAt!,
            existing.seats.map((s) => s.seatId),
            now,
          );
          return;
        }

        const event = await tx.event.findUnique({ where: { id: eventId } });
        if (!event) throw new HttpError(404, "Event not found");

        const uniqueIds = [...new Set(seatIds)];

        // Ensure all seats belong to the same event
        const seats = await tx.seat.findMany({
          where: { id: { in: uniqueIds }, eventId },
          select: { id: true, rowId: true, number: true },
        });
        if (seats.length !== uniqueIds.length) {
          const foundSet = new Set(seats.map((s) => s.id));
          const invalid = uniqueIds.filter((id) => !foundSet.has(id));
          throw new HttpError(422, "All seats must belong to the event", [
            {
              rule: "sameEvent",
              seats: invalid,
              message: "All selected seats must belong to this event.",
            },
          ]);
        }

        // Check taken seats -> 409 listing exact taken seatIds
        const active = await tx.bookingSeat.findMany({
          where: { seatId: { in: uniqueIds }, taken: true },
          select: { seatId: true },
        });
        if (active.length > 0) {
          const taken = [...new Set(active.map((s) => s.seatId))].sort();
          throw new HttpError(
            409,
            "Seats already taken",
            taken.map((seatId) => ({
              rule: "taken",
              seats: [seatId],
              message: `${seatId} is already taken.`,
            })),
          );
        }

        // Aggregate ALL 422 violations at once
        const violations: HoldViolation[] = [];

        if (uniqueIds.length !== seatIds.length) {
          violations.push({
            rule: "duplicate",
            seats: uniqueIds,
            message: "A seat cannot be selected twice.",
          });
        }

        if (seatIds.length > event.maxSeats) {
          violations.push({
            rule: "maxSeats",
            seats: seatIds,
            message: `Maximum ${event.maxSeats} seats per booking.`,
          });
        }

        // Lonely seat check across every row in the event
        const allSeats = await tx.$queryRaw<SeatGeometry[]>(Prisma.sql`
          SELECT "id", "rowId", "number"
          FROM "Seat"
          WHERE "eventId" = ${eventId}
          ORDER BY "rowId", "number"
        `);

        const takenRows = await tx.bookingSeat.findMany({
          where: { taken: true, booking: { eventId } },
          select: { seatId: true },
        });
        const takenSet = new Set(takenRows.map((s) => s.seatId));
        const selectionSet = new Set(uniqueIds);

        const seatsByRow = new Map<string, SeatGeometry[]>();
        for (const s of allSeats) {
          const list = seatsByRow.get(s.rowId) ?? [];
          list.push(s);
          seatsByRow.set(s.rowId, list);
        }

        const newLonelySeats: string[] = [];
        for (const rowSeats of seatsByRow.values()) {
          for (let i = 0; i < rowSeats.length; i++) {
            const seat = rowSeats[i];
            if (takenSet.has(seat.id) || selectionSet.has(seat.id)) continue;

            const left = i > 0 ? rowSeats[i - 1] : undefined;
            const right = i < rowSeats.length - 1 ? rowSeats[i + 1] : undefined;

            const wasLonelyBefore =
              (!left || takenSet.has(left.id)) &&
              (!right || takenSet.has(right.id));
            if (wasLonelyBefore) continue;

            const leftTakenAfter =
              !left || takenSet.has(left.id) || selectionSet.has(left.id);
            const rightTakenAfter =
              !right || takenSet.has(right.id) || selectionSet.has(right.id);

            if (leftTakenAfter && rightTakenAfter) {
              newLonelySeats.push(seat.id);
            }
          }
        }

        if (newLonelySeats.length > 0) {
          violations.push({
            rule: "lonelySeat",
            seats: newLonelySeats,
            message: `${newLonelySeats.join(", ")} would become a new lonely seat.`,
          });
        }

        if (violations.length > 0) {
          throw new HttpError(
            422,
            "Seat selection violates booking rules",
            violations,
          );
        }

        const holdExpiresAt = new Date(
          now.getTime() + event.holdMinutes * 60 * 1000,
        );

        const booking = await tx.booking.create({
          data: {
            eventId,
            customerId: userId,
            status: "HELD",
            holdCreatedAt: now,
            holdExpiresAt,
            idempotencyKey,
            seats: {
              create: uniqueIds.map((seatId) => ({ seatId, taken: true })),
            },
          },
        });

        createdHold = holdBody(
          booking.id,
          eventId,
          holdExpiresAt,
          uniqueIds,
          now,
        );
      },
      { isolationLevel: "Serializable", maxWait: 5000, timeout: 10000 },
    );
  } catch (err: unknown) {
    // Fallback if partial unique index catches a simultaneous race
    const code = (err as { code?: string }).code;
    if (code === "P2002") {
      const taken = await prisma.bookingSeat.findMany({
        where: { seatId: { in: seatIds }, taken: true },
        select: { seatId: true },
      });
      const takenIds = [...new Set(taken.map((s) => s.seatId))].sort();
      throw new HttpError(
        409,
        "Seats already taken",
        takenIds.map((seatId) => ({
          rule: "taken",
          seats: [seatId],
          message: `${seatId} is already taken.`,
        })),
      );
    }
    throw err;
  }

  // Publish realtime updates AFTER transaction commits
  await publishExpiredMap(expiredByEvent);
  if (createdHold) {
    await publishSeatChange(eventId, {
      type: "held",
      seatIds: (createdHold as ReturnType<typeof holdBody>).seatIds,
    });
  }

  return createdHold!;
}

export async function getHold(userId: string, eventId?: string) {
  const now = serverNow();

  const expiredByEvent = await prisma.$transaction((tx) =>
    expireStaleHolds(tx, now, eventId),
  );
  await publishExpiredMap(expiredByEvent);

  const booking = await prisma.booking.findFirst({
    where: {
      customerId: userId,
      status: "HELD",
      holdExpiresAt: { gt: now },
      ...(eventId ? { eventId } : {}),
    },
    include: { seats: { select: { seatId: true } } },
    orderBy: { holdCreatedAt: "desc" },
  });

  if (!booking) throw new HttpError(404, "No active hold");

  return holdBody(
    booking.id,
    booking.eventId,
    booking.holdExpiresAt!,
    booking.seats.map((s) => s.seatId),
    now,
  );
}

export async function deleteHold(userId: string, holdId: string) {
  let eventId = "";
  let releasedSeatIds: string[] = [];
  let expiredByEvent = new Map<string, string[]>();

  await prisma.$transaction(async (tx) => {
    const now = serverNow();
    expiredByEvent = await expireStaleHolds(tx, now);

    const booking = await tx.booking.findFirst({
      where: {
        id: holdId,
        customerId: userId,
        status: "HELD",
        holdExpiresAt: { gt: now },
      },
      include: { seats: { select: { seatId: true } } },
    });

    if (!booking) {
      throw new HttpError(404, "Hold not found or already expired");
    }

    eventId = booking.eventId;
    releasedSeatIds = booking.seats.map((s) => s.seatId);

    await tx.booking.update({
      where: { id: holdId },
      data: { status: "CANCELLED", updatedAt: now },
    });
    await tx.bookingSeat.updateMany({
      where: { bookingId: holdId },
      data: { taken: false, cancelled: true },
    });
  });

  await publishExpiredMap(expiredByEvent);
  await publishSeatChange(eventId, {
    type: "released",
    holdId,
    seatIds: releasedSeatIds,
  });

  return { released: true };
}
```

`src/modules/hold/hold.controller.ts`:

```ts
import type { Request, Response } from "express";
import { catchAsync } from "../../lib/catchAsync.js";
import { sendResponse } from "../../lib/sendResponse.js";
import { HttpError } from "../../middleware/error.js";
import { holdSchema } from "./hold.schema.js";
import { createHold, deleteHold, getHold } from "./hold.service.js";

const HoldController = {
  createHold: catchAsync(async (req: Request, res: Response) => {
    const key = req.header("Idempotency-Key");
    if (!key) throw new HttpError(400, "Idempotency-Key is required");

    const input = holdSchema.parse(req.body);
    const result = await createHold(
      req.user!.id,
      input.eventId,
      input.seatIds,
      key,
    );

    sendResponse(res, {
      statusCode: 201,
      message: "Seats held successfully",
      data: result,
    });
  }),

  getHold: catchAsync(async (req: Request, res: Response) => {
    const eventId =
      typeof req.query.eventId === "string" ? req.query.eventId : undefined;
    const result = await getHold(req.user!.id, eventId);

    sendResponse(res, {
      statusCode: 200,
      message: "Active hold retrieved",
      data: result,
    });
  }),

  deleteHold: catchAsync(async (req: Request, res: Response) => {
    const result = await deleteHold(req.user!.id, req.params.holdId as string);

    sendResponse(res, {
      statusCode: 200,
      message: "Hold released successfully",
      data: result,
    });
  }),
};

export default HoldController;
```

`src/modules/hold/hold.route.ts`:

```ts
import { Router } from "express";
import auth from "../../middleware/auth.js";
import HoldController from "./hold.controller.js";
import { holdRateLimit } from "./hold.rateLimit.js";

const holdRoutes = Router();

holdRoutes.post(
  "/",
  auth("CUSTOMER"),
  holdRateLimit,
  HoldController.createHold,
);
holdRoutes.get("/current", auth("CUSTOMER"), HoldController.getHold);
holdRoutes.delete("/:holdId", auth("CUSTOMER"), HoldController.deleteHold);

export default holdRoutes;
```

---

### 4. Event Seats + Realtime SSE Stream (`src/modules/event/*`)

Add `getEventSeats` to `EventService` (`src/modules/event/event.service.ts`):

```ts
getEventSeats: async (eventId: string, user?: AuthUser) => {
  const event = await prisma.event.findUnique({
    where: { id: eventId },
    include: {
      sections: {
        orderBy: { pricePoisha: "desc" },
        include: {
          rows: {
            orderBy: { name: "asc" },
            include: { seats: { orderBy: { number: "asc" } } },
          },
        },
      },
    },
  });

  if (!event) throw new HttpError(404, "Event not found");
  if (user?.role === "ORGANIZER" && event.organizerId !== user.id) {
    throw new HttpError(404, "Event not found");
  }

  const now = serverNow();
  const expiredByEvent = await prisma.$transaction((tx) =>
    expireStaleHolds(tx, now, eventId),
  );
  for (const [evId, seatIds] of expiredByEvent.entries()) {
    if (seatIds.length > 0) {
      await publishSeatChange(evId, { type: "expired", seatIds });
    }
  }

  const takenRows = await prisma.bookingSeat.findMany({
    where: { taken: true, booking: { eventId } },
    select: { seatId: true },
  });
  const takenSet = new Set(takenRows.map((s) => s.seatId));

  return {
    event,
    seats: event.sections.flatMap((section) =>
      section.rows.flatMap((row) =>
        row.seats.map((seat) => ({
          id: seat.id,
          section: section.name,
          pricePoisha: section.pricePoisha,
          row: row.name,
          number: seat.number,
          taken: takenSet.has(seat.id),
        })),
      ),
    ),
    serverTime: now.toISOString(),
  };
},
```

Add `getEventSeats` and `streamEventSeats` (SSE via `createRealtimeRedis()`) to `src/modules/event/event.controller.ts`:

```ts
// Add imports at top:
import jwt from "jsonwebtoken";
import { createRealtimeRedis } from "../../lib/realtime.js";

// Inside EventController:
getEventSeats: catchAsync(async (req: Request, res: Response) => {
  const result = await EventService.getEventSeats(
    req.params.id as string,
    req.user,
  );
  sendResponse(res, {
    statusCode: 200,
    message: "Event seats retrieved successfully",
    data: result,
  });
}),

streamEventSeats: async (req: Request, res: Response) => {
  const eventId = req.params.id as string;
  const rawToken =
    req.header("authorization")?.replace(/^Bearer\s+/i, "") ||
    (typeof req.query.token === "string" ? req.query.token : "");

  if (!rawToken) {
    res.status(401).json({ message: "Unauthorized" });
    return;
  }

  try {
    jwt.verify(rawToken, process.env.JWT_SECRET!);
  } catch {
    res.status(401).json({ message: "Invalid token" });
    return;
  }

  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  res.flushHeaders?.();

  res.write(`event: connected\ndata: ${JSON.stringify({ eventId })}\n\n`);

  const subscriber = createRealtimeRedis();
  const channel = `event:${eventId}`;

  await subscriber.subscribe(channel);

  const onMessage = (ch: string, message: string) => {
    if (ch !== channel) return;
    res.write(`event: seatChange\ndata: ${message}\n\n`);
  };
  subscriber.on("message", onMessage);

  const heartbeat = setInterval(() => {
    res.write(`: heartbeat\n\n`);
  }, 20_000);

  req.on("close", async () => {
    clearInterval(heartbeat);
    subscriber.off("message", onMessage);
    try {
      await subscriber.unsubscribe(channel);
      await subscriber.quit();
    } catch {
      subscriber.disconnect();
    }
    res.end();
  });
},
```

Mount the two endpoints in `src/modules/event/event.route.ts`:

```ts
eventRoutes.get(
  "/:id/seats",
  auth("CUSTOMER", "ORGANIZER"),
  EventController.getEventSeats,
);
eventRoutes.get("/:id/stream", EventController.streamEventSeats);
```

And mount holds in `src/app.ts`:

```ts
import holdRoutes from "./modules/hold/hold.route.js";
// ...
app.use("/api/auth", authRoutes);
app.use("/api/events", eventRoutes);
app.use("/api/holds", holdRoutes);
```

---

## Part 2: Frontend Updates (Interactive Holds + Realtime SSE)

### 1. `src/types/event.ts`

Add these types to your existing `src/types/event.ts`:

```ts
export interface SeatAvailability {
  id: string;
  section: string;
  pricePoisha: number;
  row: string;
  number: number;
  taken: boolean;
}

export interface EventSeatsResponse {
  event: EventDetail;
  seats: SeatAvailability[];
  serverTime: string;
}

export interface HoldResponse {
  holdId: string;
  eventId: string;
  seatIds: string[];
  expiresAt: string;
  serverTime: string;
}

export interface RuleViolation {
  rule: string;
  seats: string[];
  message: string;
}
```

---

### 2. `src/utils/format.ts`

Add `extractApiViolations` and `formatCountdown`:

```ts
import type { RuleViolation } from "../types/event";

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
```

---

### 3. `src/pages/EventDetailPage.tsx`

Updates the seat map so:

- It loads live availability from `GET /events/:id/seats` and active hold from `GET /holds/current?eventId=:id`.
- Subscribes to `GET /events/:id/stream?token=...` via `EventSource` so holds, releases, and expirations from any user update the UI immediately.
- Customers can select seats, submit `POST /holds` with an `Idempotency-Key` (reused on double-clicks/retries for the same selection), see all `409` / `422` rule violations highlighted directly on the seats, watch a server-synced countdown timer, and release their hold via `DELETE /holds/:holdId`.

```tsx
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api } from "../api/api";
import useAuthStore from "../store/auth";
import type {
  EventDetail,
  EventSeatsResponse,
  HoldResponse,
  RuleViolation,
} from "../types/event";
import {
  extractApiError,
  extractApiViolations,
  formatCountdown,
  formatDateTime,
  formatPoisha,
  unwrapApiData,
} from "../utils/format";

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

  const [realtimeConnected, setRealtimeConnected] = useState(false);
  const [loading, setLoading] = useState(true);
  const [submittingHold, setSubmittingHold] = useState(false);
  const [releasingHold, setReleasingHold] = useState(false);
  const [error, setError] = useState("");
  const [violations, setViolations] = useState<RuleViolation[]>([]);

  // Reuse the same Idempotency-Key across retries/double-clicks for the same selection
  const idempotencyKeyRef = useRef<string | null>(null);

  const loadSeats = useCallback(async () => {
    if (!id) return;
    const res = await api.get(`/events/${id}/seats`);
    const data = unwrapApiData<EventSeatsResponse>(res.data);

    setEvent(data.event);
    const serverMs = new Date(data.serverTime).getTime();
    setClockOffsetMs(serverMs - Date.now());

    const taken = new Set(data.seats.filter((s) => s.taken).map((s) => s.id));
    setTakenSeatIds(taken);

    // Drop any selected seats that became taken elsewhere
    setSelectedSeatIds((prev) => prev.filter((seatId) => !taken.has(seatId)));
  }, [id]);

  const loadCurrentHold = useCallback(async () => {
    if (!id || !isCustomer) return;
    try {
      const res = await api.get(`/holds/current`, {
        params: { eventId: id },
      });
      const hold = unwrapApiData<HoldResponse>(res.data);
      const serverMs = new Date(hold.serverTime).getTime();
      setClockOffsetMs(serverMs - Date.now());
      setActiveHold(hold);
    } catch (err: unknown) {
      const status = (err as { response?: { status?: number } })?.response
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
      } catch (err) {
        if (active) setError(extractApiError(err, "Could not load event."));
      } finally {
        if (active) setLoading(false);
      }
    }
    init();
    return () => {
      active = false;
    };
  }, [loadSeats, loadCurrentHold]);

  // Realtime SSE stream
  useEffect(() => {
    if (!id || !token) return;
    const baseUrl =
      api.defaults.baseURL ??
      import.meta.env.VITE_API_URL ??
      "http://localhost:5000/api";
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

  // Server-synced hold countdown timer
  useEffect(() => {
    if (!activeHold) {
      setRemainingMs(0);
      return;
    }

    const expiresAtMs = new Date(activeHold.expiresAt).getTime();

    function tick() {
      const serverNowMs = Date.now() + clockOffsetMs;
      const left = expiresAtMs - serverNowMs;
      if (left <= 0) {
        setRemainingMs(0);
        setActiveHold(null);
        loadSeats().catch(() => {});
        return;
      }
      setRemainingMs(left);
    }

    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [activeHold, clockOffsetMs, loadSeats]);

  // Reset Idempotency-Key whenever selection changes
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
    setSelectedSeatIds((prev) =>
      prev.includes(seatId)
        ? prev.filter((id) => id !== seatId)
        : [...prev, seatId],
    );
  }

  async function handleHoldSeats() {
    if (!id || selectedSeatIds.length === 0) return;
    setError("");
    setViolations([]);
    setSubmittingHold(true);

    if (!idempotencyKeyRef.current) {
      idempotencyKeyRef.current = crypto.randomUUID();
    }

    try {
      const res = await api.post(
        "/holds",
        { eventId: id, seatIds: selectedSeatIds },
        { headers: { "Idempotency-Key": idempotencyKeyRef.current } },
      );
      const hold = unwrapApiData<HoldResponse>(res.data);
      const serverMs = new Date(hold.serverTime).getTime();
      setClockOffsetMs(serverMs - Date.now());
      setActiveHold(hold);
      setSelectedSeatIds([]);
      idempotencyKeyRef.current = null;
      await loadSeats();
    } catch (err) {
      const parsedViolations = extractApiViolations(err);
      setViolations(parsedViolations);
      setError(extractApiError(err, "Could not hold selected seats."));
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
    } catch (err) {
      setError(extractApiError(err, "Could not release hold."));
    } finally {
      setReleasingHold(false);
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

      {/* Active Hold Banner (Customer) */}
      {isCustomer && activeHold && (
        <section className="mt-6 rounded-3xl border border-emerald-400/30 bg-emerald-500/10 p-6">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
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
              <p className="mt-1 text-xs text-slate-300">
                {activeHold.seatIds
                  .map((sid) => seatLookup.get(sid)?.label ?? sid)
                  .join(" • ")}
              </p>
            </div>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={handleReleaseHold}
                disabled={releasingHold}
                className="cursor-pointer rounded-xl border border-red-400/40 bg-red-500/10 px-4 py-2.5 text-sm font-semibold text-red-200 transition hover:bg-red-500/20 disabled:cursor-wait"
              >
                {releasingHold ? "Releasing…" : "Release Hold"}
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Selection Action Bar (Customer, when no active hold) */}
      {isCustomer && !activeHold && (
        <section className="mt-6 rounded-3xl border border-white/10 bg-slate-900/90 p-5">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div>
              <p className="text-sm font-semibold text-white">
                {selectedSeatIds.length === 0
                  ? `Select up to ${event.maxSeats} seats below to hold them for ${event.holdMinutes} minutes.`
                  : `${selectedSeatIds.length} seat(s) selected · Gross ${formatPoisha(selectedGrossPoisha)}`}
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

      {/* Rule Violations & Errors */}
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

      {/* Seat Legend */}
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

      {/* Seat Map */}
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
```

---

### Next Step

Once you test creating, releasing, expiring, and concurrent/realtime holds, share your confirmation (and let me know whether `FeeRule.percent` in your DB stores whole percent or basis points) and we will plug in **Part B (Pricing, Checkout, Bookings, Payments & Refunds)**.

---

## You

import type { Request, Response } from "express";
import { eventSchema, updateEventSchema } from "./event.schema.js";
import { catchAsync } from "../../lib/catchAsync.js";
import { sendResponse } from "../../lib/sendResponse.js";
import { HttpError } from "../../middleware/error.js";
import EventService from "./event.service.js";
import { createRealtimeRedis } from "../../lib/realtime.js";
import jwt from "jsonwebtoken";
import { env } from "../../config/env.js";

const EventController = {
createEvent: catchAsync(async (req: Request, res: Response) => {
const user = req.user;
if (!user) throw new HttpError(401, "Unauthorized");

    const input = eventSchema.parse({ ...req.body, organizerId: user.id });
    const result = await EventService.createEvent(input);

    sendResponse(res, {
      statusCode: 201,
      message: "Event created successfully",
      data: result,
    });

}),

updateEvent: catchAsync(async (req: Request, res: Response) => {
const user = req.user;
if (!user) throw new HttpError(401, "Unauthorized");

    const { id } = req.params;
    const input = updateEventSchema.parse(req.body);
    const result = await EventService.updateEvent(id as string, user.id, input);

    sendResponse(res, {
      statusCode: 200,
      message: "Event updated successfully",
      data: result,
    });

}),

getEvents: catchAsync(async (req: Request, res: Response) => {
const result = await EventService.getEvents(req.user);
sendResponse(res, {
statusCode: 200,
message: "Events retrieved successfully",
data: result,
});
}),

getEventById: catchAsync(async (req: Request, res: Response) => {
const { id } = req.params;
const result = await EventService.getEventById(id as string, req.user);
sendResponse(res, {
statusCode: 200,
message: "Event retrieved successfully",
data: result,
});
}),
getEventSeats: catchAsync(async (req: Request, res: Response) => {
const result = await EventService.getEventSeats(
req.params.id as string,
req.user,
);
sendResponse(res, {
statusCode: 200,
message: "Event seats retrieved successfully",
data: result,
});
}),

streamEventSeats: async (req: Request, res: Response) => {
const eventId = req.params.id as string;
const rawToken =
req.header("authorization")?.replace(/^Bearer\s+/i, "") ||
(typeof req.query.token === "string" ? req.query.token : "");

if (!rawToken) {
res.status(401).json({ message: "Unauthorized" });
return;
}

try {
jwt.verify(rawToken, env.JWT_SECRET!);
} catch {
res.status(401).json({ message: "Invalid token" });
return;
}

res.setHeader("Content-Type", "text/event-stream");
res.setHeader("Cache-Control", "no-cache");
res.setHeader("Connection", "keep-alive");
res.flushHeaders?.();

res.write(`event: connected\ndata: ${JSON.stringify({ eventId })}\n\n`);

const subscriber = createRealtimeRedis();
const channel = `event:${eventId}`;

await subscriber.subscribe(channel);

const onMessage = (ch: string, message: string) => {
if (ch !== channel) return;
res.write(`event: seatChange\ndata: ${message}\n\n`);
};
subscriber.on("message", onMessage);

const heartbeat = setInterval(() => {
res.write(`: heartbeat\n\n`);
}, 20_000);

req.on("close", async () => {
clearInterval(heartbeat);
subscriber.off("message", onMessage);
try {
await subscriber.unsubscribe(channel);
await subscriber.quit();
} catch {
subscriber.disconnect();
}
res.end();
});
},
};

export default EventController;

see code structure are not matching as earlier code, fix it.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api } from "../api/api";
import useAuthStore from "../store/auth";
import type {
EventDetail,
EventSeatsResponse,
HoldResponse,
RuleViolation,
} from "../types/event";
import {
extractApiError,
extractApiViolations,
formatCountdown,
formatDateTime,
formatPoisha,
unwrapApiData,
} from "../utils/format";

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

const [realtimeConnected, setRealtimeConnected] = useState(false);
const [loading, setLoading] = useState(true);
const [submittingHold, setSubmittingHold] = useState(false);
const [releasingHold, setReleasingHold] = useState(false);
const [error, setError] = useState("");
const [violations, setViolations] = useState<RuleViolation[]>([]);

// Reuse the same Idempotency-Key across retries/double-clicks for the same selection
const idempotencyKeyRef = useRef<string | null>(null);

const loadSeats = useCallback(async () => {
if (!id) return;
const res = await api.get(`/events/${id}/seats`);
const data = unwrapApiData<EventSeatsResponse>(res.data);

    setEvent(data.event);
    const serverMs = new Date(data.serverTime).getTime();
    setClockOffsetMs(serverMs - Date.now());

    const taken = new Set(
      data.seats.filter((s) => s.taken).map((s) => s.id),
    );
    setTakenSeatIds(taken);

    // Drop any selected seats that became taken elsewhere
    setSelectedSeatIds((prev) => prev.filter((seatId) => !taken.has(seatId)));

}, [id]);

const loadCurrentHold = useCallback(async () => {
if (!id || !isCustomer) return;
try {
const res = await api.get(`/holds/current`, {
params: { eventId: id },
});
const hold = unwrapApiData<HoldResponse>(res.data);
const serverMs = new Date(hold.serverTime).getTime();
setClockOffsetMs(serverMs - Date.now());
setActiveHold(hold);
} catch (err: unknown) {
const status = (err as { response?: { status?: number } })?.response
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
} catch (err) {
if (active) setError(extractApiError(err, "Could not load event."));
} finally {
if (active) setLoading(false);
}
}
init();
return () => {
active = false;
};
}, [loadSeats, loadCurrentHold]);

// Realtime SSE stream
useEffect(() => {
if (!id || !token) return;
const baseUrl =
api.defaults.baseURL ??
import.meta.env.VITE_API_URL ??
"http://localhost:5000/api";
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

// Server-synced hold countdown timer
useEffect(() => {
if (!activeHold) {
setRemainingMs(0);
return;
}

    const expiresAtMs = new Date(activeHold.expiresAt).getTime();

    function tick() {
      const serverNowMs = Date.now() + clockOffsetMs;
      const left = expiresAtMs - serverNowMs;
      if (left <= 0) {
        setRemainingMs(0);
        setActiveHold(null);
        loadSeats().catch(() => {});
        return;
      }
      setRemainingMs(left);
    }

    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);

}, [activeHold, clockOffsetMs, loadSeats]);

// Reset Idempotency-Key whenever selection changes
useEffect(() => {
idempotencyKeyRef.current = null;
}, [selectedSeatIds]);

const seatLookup = useMemo(() => {
const map = new Map<
string,
{ label: string; section: string; pricePoisha: number } >();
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
setSelectedSeatIds((prev) =>
prev.includes(seatId)
? prev.filter((id) => id !== seatId)
: [...prev, seatId],
);
}

async function handleHoldSeats() {
if (!id || selectedSeatIds.length === 0) return;
setError("");
setViolations([]);
setSubmittingHold(true);

    if (!idempotencyKeyRef.current) {
      idempotencyKeyRef.current = crypto.randomUUID();
    }

    try {
      const res = await api.post(
        "/holds",
        { eventId: id, seatIds: selectedSeatIds },
        { headers: { "Idempotency-Key": idempotencyKeyRef.current } },
      );
      const hold = unwrapApiData<HoldResponse>(res.data);
      const serverMs = new Date(hold.serverTime).getTime();
      setClockOffsetMs(serverMs - Date.now());
      setActiveHold(hold);
      setSelectedSeatIds([]);
      idempotencyKeyRef.current = null;
      await loadSeats();
    } catch (err) {
      const parsedViolations = extractApiViolations(err);
      setViolations(parsedViolations);
      setError(extractApiError(err, "Could not hold selected seats."));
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
} catch (err) {
setError(extractApiError(err, "Could not release hold."));
} finally {
setReleasingHold(false);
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

      {/* Active Hold Banner (Customer) */}
      {isCustomer && activeHold && (
        <section className="mt-6 rounded-3xl border border-emerald-400/30 bg-emerald-500/10 p-6">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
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
              <p className="mt-1 text-xs text-slate-300">
                {activeHold.seatIds
                  .map((sid) => seatLookup.get(sid)?.label ?? sid)
                  .join(" • ")}
              </p>
            </div>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={handleReleaseHold}
                disabled={releasingHold}
                className="cursor-pointer rounded-xl border border-red-400/40 bg-red-500/10 px-4 py-2.5 text-sm font-semibold text-red-200 transition hover:bg-red-500/20 disabled:cursor-wait"
              >
                {releasingHold ? "Releasing…" : "Release Hold"}
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Selection Action Bar (Customer, when no active hold) */}
      {isCustomer && !activeHold && (
        <section className="mt-6 rounded-3xl border border-white/10 bg-slate-900/90 p-5">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div>
              <p className="text-sm font-semibold text-white">
                {selectedSeatIds.length === 0
                  ? `Select up to ${event.maxSeats} seats below to hold them for ${event.holdMinutes} minutes.`
                  : `${selectedSeatIds.length} seat(s) selected · Gross ${formatPoisha(selectedGrossPoisha)}`}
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

      {/* Rule Violations & Errors */}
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

      {/* Seat Legend */}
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

      {/* Seat Map */}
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
                            disabled={!isCustomer || Boolean(activeHold) || isTaken}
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
this is my eventdetailspage, but in your one, you change entire api calling system. fix that

---

## AI Studio

You are right—there were two structure mismatches:

1. **Backend (`EventController` / `HoldService`)**: `streamEventSeats` bypassed `catchAsync`, `HttpError`, and `EventService` (putting `jwt` and `Redis` directly inside the controller), and `HoldService` used named exports instead of the `Service` object pattern used by `EventService`.
2. **Frontend (`EventDetailPage`)**: It introduced wrapper helpers (`unwrapApiData`, `extractApiError`, `extractApiViolations`, `formatCountdown`) instead of calling `api.get`/`api.post`/`api.delete` and reading `response.data` + `err.response?.data` directly like `SignInPage`.

Below are the aligned versions.

---

### 1. Backend: Aligned `EventService`, `EventController`, and `HoldService`

#### `src/modules/event/event.service.ts` (additions)

Move JWT verification, event access check, and Redis SSE subscription into `EventService`:

```ts
import jwt from "jsonwebtoken";
import type { Request, Response } from "express";
import { env } from "../../config/env.js";
import { serverNow } from "../../lib/clock.js";
import { createRealtimeRedis, publishSeatChange } from "../../lib/realtime.js";
import HoldService from "../hold/hold.service.js";
// ...existing imports (prisma, HttpError, EventInput, UpdateEventInput, AuthUser)

// Add inside EventService = { ... }:

  getEventSeats: async (eventId: string, user?: AuthUser) => {
    const event = await prisma.event.findUnique({
      where: { id: eventId },
      include: eventDetailInclude,
    });

    if (!event) {
      throw new HttpError(404, "Event not found");
    }
    if (user?.role === "ORGANIZER" && event.organizerId !== user.id) {
      throw new HttpError(404, "Event not found");
    }

    const now = serverNow();
    const expiredByEvent = await prisma.$transaction((tx) =>
      HoldService.expireStaleHolds(tx, now, eventId),
    );
    await HoldService.publishExpiredMap(expiredByEvent);

    const takenRows = await prisma.bookingSeat.findMany({
      where: { taken: true, booking: { eventId } },
      select: { seatId: true },
    });
    const takenSet = new Set(takenRows.map((s) => s.seatId));

    return {
      event,
      seats: event.sections.flatMap((section) =>
        section.rows.flatMap((row) =>
          row.seats.map((seat) => ({
            id: seat.id,
            section: section.name,
            pricePoisha: section.pricePoisha,
            row: row.name,
            number: seat.number,
            taken: takenSet.has(seat.id),
          })),
        ),
      ),
      serverTime: now.toISOString(),
    };
  },

  verifyStreamAccess: async (eventId: string, rawToken?: string) => {
    if (!rawToken) {
      throw new HttpError(401, "Unauthorized");
    }

    let payload: AuthUser;
    try {
      payload = jwt.verify(rawToken, env.JWT_SECRET!) as AuthUser;
    } catch {
      throw new HttpError(401, "Invalid token");
    }

    const event = await prisma.event.findUnique({
      where: { id: eventId },
      select: { id: true, organizerId: true },
    });
    if (!event) {
      throw new HttpError(404, "Event not found");
    }
    if (payload.role === "ORGANIZER" && event.organizerId !== payload.id) {
      throw new HttpError(404, "Event not found");
    }
  },

  subscribeSeatStream: async (eventId: string, req: Request, res: Response) => {
    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("Connection", "keep-alive");
    res.flushHeaders?.();

    res.write(`event: connected\ndata: ${JSON.stringify({ eventId })}\n\n`);

    const subscriber = createRealtimeRedis();
    const channel = `event:${eventId}`;

    const onMessage = (ch: string, message: string) => {
      if (ch !== channel) return;
      res.write(`event: seatChange\ndata: ${message}\n\n`);
    };

    const heartbeat = setInterval(() => {
      res.write(`: heartbeat\n\n`);
    }, 20_000);

    const cleanup = async () => {
      clearInterval(heartbeat);
      subscriber.off("message", onMessage);
      try {
        await subscriber.unsubscribe(channel);
        await subscriber.quit();
      } catch {
        subscriber.disconnect();
      }
      if (!res.writableEnded) {
        res.end();
      }
    };

    req.on("close", () => {
      void cleanup();
    });

    try {
      subscriber.on("message", onMessage);
      await subscriber.subscribe(channel);
    } catch (err) {
      console.error("SSE subscribe error:", err);
      await cleanup();
    }
  },
```

---

#### `src/modules/event/event.controller.ts`

Clean, uniform, thin controller using `catchAsync`, `HttpError`, `sendResponse`, and `EventService` across every handler:

```ts
import type { Request, Response } from "express";
import { eventSchema, updateEventSchema } from "./event.schema.js";
import { catchAsync } from "../../lib/catchAsync.js";
import { sendResponse } from "../../lib/sendResponse.js";
import { HttpError } from "../../middleware/error.js";
import EventService from "./event.service.js";

const EventController = {
  createEvent: catchAsync(async (req: Request, res: Response) => {
    const user = req.user;
    if (!user) throw new HttpError(401, "Unauthorized");

    const input = eventSchema.parse({ ...req.body, organizerId: user.id });
    const result = await EventService.createEvent(input);

    sendResponse(res, {
      statusCode: 201,
      message: "Event created successfully",
      data: result,
    });
  }),

  updateEvent: catchAsync(async (req: Request, res: Response) => {
    const user = req.user;
    if (!user) throw new HttpError(401, "Unauthorized");

    const { id } = req.params;
    const input = updateEventSchema.parse(req.body);
    const result = await EventService.updateEvent(id as string, user.id, input);

    sendResponse(res, {
      statusCode: 200,
      message: "Event updated successfully",
      data: result,
    });
  }),

  getEvents: catchAsync(async (req: Request, res: Response) => {
    const result = await EventService.getEvents(req.user);
    sendResponse(res, {
      statusCode: 200,
      message: "Events retrieved successfully",
      data: result,
    });
  }),

  getEventById: catchAsync(async (req: Request, res: Response) => {
    const { id } = req.params;
    const result = await EventService.getEventById(id as string, req.user);
    sendResponse(res, {
      statusCode: 200,
      message: "Event retrieved successfully",
      data: result,
    });
  }),

  getEventSeats: catchAsync(async (req: Request, res: Response) => {
    const { id } = req.params;
    const result = await EventService.getEventSeats(id as string, req.user);
    sendResponse(res, {
      statusCode: 200,
      message: "Event seats retrieved successfully",
      data: result,
    });
  }),

  streamEventSeats: catchAsync(async (req: Request, res: Response) => {
    const eventId = req.params.id as string;
    const rawToken =
      req.header("authorization")?.replace(/^Bearer\s+/i, "") ||
      (typeof req.query.token === "string" ? req.query.token : undefined);

    await EventService.verifyStreamAccess(eventId, rawToken);
    await EventService.subscribeSeatStream(eventId, req, res);
  }),
};

export default EventController;
```

---

#### `src/modules/hold/hold.service.ts` & `src/modules/hold/hold.controller.ts`

Export `HoldService` as a default service object to match `EventService`:

```ts
// src/modules/hold/hold.service.ts
// (Keep the same implementation inside createHoldAttempt, just wrap exports in HoldService)

const HoldService = {
  expireStaleHolds,
  publishExpiredMap,
  createHold,
  getHold,
  deleteHold,
};

export default HoldService;
```

```ts
// src/modules/hold/hold.controller.ts
import type { Request, Response } from "express";
import { catchAsync } from "../../lib/catchAsync.js";
import { sendResponse } from "../../lib/sendResponse.js";
import { HttpError } from "../../middleware/error.js";
import { holdSchema } from "./hold.schema.js";
import HoldService from "./hold.service.js";

const HoldController = {
  createHold: catchAsync(async (req: Request, res: Response) => {
    const key = req.header("Idempotency-Key");
    if (!key) throw new HttpError(400, "Idempotency-Key is required");

    const input = holdSchema.parse(req.body);
    const result = await HoldService.createHold(
      req.user!.id,
      input.eventId,
      input.seatIds,
      key,
    );

    sendResponse(res, {
      statusCode: 201,
      message: "Seats held successfully",
      data: result,
    });
  }),

  getHold: catchAsync(async (req: Request, res: Response) => {
    const eventId =
      typeof req.query.eventId === "string" ? req.query.eventId : undefined;
    const result = await HoldService.getHold(req.user!.id, eventId);

    sendResponse(res, {
      statusCode: 200,
      message: "Active hold retrieved",
      data: result,
    });
  }),

  deleteHold: catchAsync(async (req: Request, res: Response) => {
    const result = await HoldService.deleteHold(
      req.user!.id,
      req.params.holdId as string,
    );

    sendResponse(res, {
      statusCode: 200,
      message: "Hold released successfully",
      data: result,
    });
  }),
};

export default HoldController;
```

---

### 2. Frontend: `src/pages/EventDetailPage.tsx` (Aligned to `SignInPage` API Style)

No `unwrapApiData`, `extractApiError`, `extractApiViolations`, or `formatCountdown` helper imports—uses direct `api.get` / `api.post` / `api.delete` and the exact `err.response?.data` error extraction pattern from `SignInPage`.

```tsx
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api } from "../api/api";
import useAuthStore from "../store/auth";
import type {
  EventDetail,
  EventSeatsResponse,
  HoldResponse,
  RuleViolation,
} from "../types/event";
import { formatDateTime, formatPoisha } from "../utils/format";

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

  const [realtimeConnected, setRealtimeConnected] = useState(false);
  const [loading, setLoading] = useState(true);
  const [submittingHold, setSubmittingHold] = useState(false);
  const [releasingHold, setReleasingHold] = useState(false);
  const [error, setError] = useState("");
  const [violations, setViolations] = useState<RuleViolation[]>([]);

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
      setError(
        data?.error ??
          data?.message ??
          "Could not reach the server. Try again.",
      );
    } finally {
      setReleasingHold(false);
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

      {isCustomer && activeHold && (
        <section className="mt-6 rounded-3xl border border-emerald-400/30 bg-emerald-500/10 p-6">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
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
              <p className="mt-1 text-xs text-slate-300">
                {activeHold.seatIds
                  .map((sid) => seatLookup.get(sid)?.label ?? sid)
                  .join(" • ")}
              </p>
            </div>

            <button
              type="button"
              onClick={handleReleaseHold}
              disabled={releasingHold}
              className="cursor-pointer rounded-xl border border-red-400/40 bg-red-500/10 px-4 py-2.5 text-sm font-semibold text-red-200 transition hover:bg-red-500/20 disabled:cursor-wait"
            >
              {releasingHold ? "Releasing…" : "Release Hold"}
            </button>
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
                  : `${selectedSeatIds.length} seat(s) selected · Gross ${formatPoisha(selectedGrossPoisha)}`}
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
```

---

## You

now let's come to booking without payment. means currently we can hold now. and when click release not hold moved out. now i want booking. After selecting seat and then clicking Hold Selected Seats, Release hold shows, besides that add a button called pay. when we click pay it will automatically turn into paid booking. after completing this we might move to payment gategay

---

## AI Studio

Here is the **Booking (without payment gateway)** implementation that converts an active hold directly into a `PAID` booking with pricing calculation and ticket generation, plus the **Pay** button and **My Bookings** page in the frontend.

---

## Part 1: Backend

### 1. `prisma/schema.prisma` (Ticket relation)

Ensure `BookingSeat` and `Ticket` have the relation connected so bookings can include tickets cleanly:

```prisma
model BookingSeat {
  id             String  @id @default(cuid())
  bookingId      String
  booking        Booking @relation(fields: [bookingId], references: [id])
  seatId         String
  seat           Seat    @relation(fields: [seatId], references: [id])
  netPoisha      Int?
  cancelled      Boolean @default(false)
  taken          Boolean @default(true)
  refundedPoisha Int     @default(0)
  ticket         Ticket?

  @@unique([bookingId, seatId])
  @@index([seatId, cancelled])
}

model Ticket {
  id            String      @id @default(cuid())
  bookingSeatId String      @unique
  bookingSeat   BookingSeat @relation(fields: [bookingSeatId], references: [id])
  code          String      @unique
  createdAt     DateTime    @default(now())
}
```

Run `npx prisma migrate dev --name add_ticket_relation` (or `npx prisma generate` if already migrated).

---

### 2. `src/modules/pricing/pricing.service.ts`

Pure pricing function (integer poisha, half-up rounding, largest-remainder seat split):

```ts
export interface PriceableSeat {
  id: string;
  rowName: string;
  number: number;
  sectionName: string;
  pricePoisha: number;
}

export interface PromotionRule {
  name: string;
  percent: number;
  cutoffAt: Date;
  sectionNames: string[];
}

export interface CouponRule {
  code: string;
  percent: number;
  capPoisha: number;
  thresholdPoisha: number;
  cutoffAt: Date;
}

export interface FeeRuleInput {
  percent: number;
  minPoisha: number;
  maxPoisha: number;
}

export interface VatRuleInput {
  percent: number;
}

export interface PricedBooking {
  grossPoisha: number;
  earlyBirdPoisha: number;
  subtotalPoisha: number;
  discountPoisha: number;
  discountName: string;
  feePoisha: number;
  vatPoisha: number;
  payablePoisha: number;
  netPoishaBySeat: Record<string, number>;
}

const EARLY_BIRD_CUTOFF = new Date("2027-01-01T00:00:00+06:00");
const STAGE15_CUTOFF = new Date("2027-01-10T00:00:00+06:00");

function roundHalfUp(numerator: number, denominator: number): number {
  const quotient = Math.trunc(numerator / denominator);
  const remainder = numerator % denominator;
  return remainder * 2 >= denominator ? quotient + 1 : quotient;
}

function roundPercentHalfUp(amountPoisha: number, percent: number): number {
  const basisPoints = Math.round(percent * 100);
  return roundHalfUp(amountPoisha * basisPoints, 10_000);
}

export function priceBooking(
  seats: PriceableSeat[],
  promotions: PromotionRule[],
  coupon: CouponRule | null,
  at: Date,
  feeRule: FeeRuleInput = { percent: 2.5, minPoisha: 4_000, maxPoisha: 15_000 },
  vatRule: VatRuleInput = { percent: 5 },
  couponCode?: string,
): PricedBooking {
  const grossPoisha = seats.reduce((sum, s) => sum + s.pricePoisha, 0);

  const earlyBirdRule = promotions.find((p) => p.name === "P1") ?? {
    name: "P1",
    percent: 12,
    cutoffAt: EARLY_BIRD_CUTOFF,
    sectionNames: ["GOLD", "SILVER"],
  };

  let earlyBirdPoisha = 0;
  const afterEarlyBird = seats.map((seat) => {
    const eligible =
      at.getTime() < earlyBirdRule.cutoffAt.getTime() &&
      earlyBirdRule.sectionNames
        .map((n) => n.toUpperCase())
        .includes(seat.sectionName.toUpperCase());

    const eb = eligible
      ? roundPercentHalfUp(seat.pricePoisha, earlyBirdRule.percent)
      : 0;
    earlyBirdPoisha += eb;
    return { seat, afterEb: seat.pricePoisha - eb };
  });

  const subtotalPoisha = grossPoisha - earlyBirdPoisha;

  const p2Discount =
    seats.length >= 4 ? roundPercentHalfUp(subtotalPoisha, 8) : 0;

  let p3Discount = 0;
  const activeCoupon =
    coupon ??
    (couponCode?.trim().toUpperCase() === "STAGE15"
      ? {
          code: "STAGE15",
          percent: 15,
          capPoisha: 60_000,
          thresholdPoisha: 500_000,
          cutoffAt: STAGE15_CUTOFF,
        }
      : null);

  if (
    activeCoupon &&
    couponCode?.trim().toUpperCase() === activeCoupon.code.toUpperCase() &&
    subtotalPoisha >= activeCoupon.thresholdPoisha &&
    at.getTime() < activeCoupon.cutoffAt.getTime()
  ) {
    const rawP3 = roundPercentHalfUp(subtotalPoisha, activeCoupon.percent);
    p3Discount = Math.min(rawP3, activeCoupon.capPoisha);
  }

  let discountPoisha = 0;
  let discountName = "";
  if (p2Discount >= p3Discount && p2Discount > 0) {
    discountPoisha = p2Discount;
    discountName = "P2";
  } else if (p3Discount > p2Discount) {
    discountPoisha = p3Discount;
    discountName = "P3";
  }

  const discountedSubtotal = subtotalPoisha - discountPoisha;

  const rawFee = roundPercentHalfUp(discountedSubtotal, feeRule.percent);
  const feePoisha = Math.min(
    Math.max(rawFee, feeRule.minPoisha),
    feeRule.maxPoisha,
  );

  const vatPoisha = roundPercentHalfUp(
    discountedSubtotal + feePoisha,
    vatRule.percent,
  );

  const rawPayable = discountedSubtotal + feePoisha + vatPoisha;
  const payablePoisha = roundHalfUp(rawPayable, 100) * 100;

  const netPoishaBySeat: Record<string, number> = {};
  if (discountPoisha === 0 || subtotalPoisha === 0) {
    for (const item of afterEarlyBird) {
      netPoishaBySeat[item.seat.id] = item.afterEb;
    }
  } else {
    const allocations = afterEarlyBird.map(({ seat, afterEb }) => {
      const numerator = discountPoisha * afterEb;
      const floorShare = Math.trunc(numerator / subtotalPoisha);
      const remainder = numerator % subtotalPoisha;
      return { seat, afterEb, floorShare, remainder };
    });

    const allocatedSum = allocations.reduce((s, a) => s + a.floorShare, 0);
    const leftover = discountPoisha - allocatedSum;

    const ranked = [...allocations].sort((a, b) => {
      if (b.remainder !== a.remainder) return b.remainder - a.remainder;
      const rowCmp = a.seat.rowName.localeCompare(b.seat.rowName);
      if (rowCmp !== 0) return rowCmp;
      return a.seat.number - b.seat.number;
    });

    const bonusSeatIds = new Set(
      ranked.slice(0, leftover).map((a) => a.seat.id),
    );

    for (const item of allocations) {
      const seatDiscount =
        item.floorShare + (bonusSeatIds.has(item.seat.id) ? 1 : 0);
      netPoishaBySeat[item.seat.id] = item.afterEb - seatDiscount;
    }
  }

  return {
    grossPoisha,
    earlyBirdPoisha,
    subtotalPoisha,
    discountPoisha,
    discountName,
    feePoisha,
    vatPoisha,
    payablePoisha,
    netPoishaBySeat,
  };
}
```

---

### 3. Bookings Module (`src/modules/booking/*`)

`src/modules/booking/booking.schema.ts`:

```ts
import { z } from "zod";

export const createBookingSchema = z.object({
  holdId: z.string().min(1, "holdId is required"),
  couponCode: z.string().trim().min(1).optional(),
});
```

`src/modules/booking/booking.service.ts`:

```ts
import { randomBytes } from "node:crypto";
import { Prisma } from "@prisma/client"; // update if using a custom Prisma output path
import { prisma } from "../../lib/prisma.js";
import { serverNow } from "../../lib/clock.js";
import { publishSeatChange } from "../../lib/realtime.js";
import { HttpError } from "../../middleware/error.js";
import HoldService from "../hold/hold.service.js";
import { priceBooking } from "../pricing/pricing.service.js";

const bookingDetailInclude = {
  event: {
    select: {
      id: true,
      name: true,
      startsAt: true,
    },
  },
  seats: {
    include: {
      ticket: true,
      seat: {
        include: {
          row: {
            include: {
              section: true,
            },
          },
        },
      },
    },
  },
};

function generateTicketCode(): string {
  return `TKT-${randomBytes(4).toString("hex").toUpperCase()}`;
}

const BookingService = {
  payHold: async (customerId: string, holdId: string, couponCode?: string) => {
    const now = serverNow();

    // Lazily expire stale holds first so expired holds never stay stuck
    const expiredByEvent = await prisma.$transaction((tx) =>
      HoldService.expireStaleHolds(tx, now),
    );
    await HoldService.publishExpiredMap(expiredByEvent);

    const paidBooking = await prisma.$transaction(
      async (tx) => {
        // Lock the booking row to prevent concurrent pay/release races
        await tx.$queryRaw(
          Prisma.sql`SELECT "id" FROM "Booking" WHERE "id" = ${holdId} FOR UPDATE`,
        );

        const booking = await tx.booking.findUnique({
          where: { id: holdId },
          include: {
            seats: {
              include: {
                seat: {
                  include: {
                    row: { include: { section: true } },
                  },
                },
              },
            },
          },
        });

        if (!booking || booking.customerId !== customerId) {
          throw new HttpError(404, "Hold not found");
        }
        if (
          booking.status === "EXPIRED" ||
          !booking.holdExpiresAt ||
          booking.holdExpiresAt <= now
        ) {
          throw new HttpError(
            409,
            "Hold has expired. Please select seats again.",
          );
        }
        if (booking.status === "CANCELLED") {
          throw new HttpError(409, "Hold was cancelled");
        }
        if (booking.status === "PAID") {
          throw new HttpError(409, "Booking is already paid");
        }
        if (booking.status !== "HELD") {
          throw new HttpError(
            409,
            `Cannot pay booking in ${booking.status} state`,
          );
        }

        const promotions = await tx.promotion.findMany({
          where: { eventId: booking.eventId },
        });
        const normalizedCoupon = couponCode?.trim().toUpperCase();
        const coupon = normalizedCoupon
          ? await tx.coupon.findUnique({
              where: {
                eventId_code: {
                  eventId: booking.eventId,
                  code: normalizedCoupon,
                },
              },
            })
          : null;

        const at = booking.holdCreatedAt ?? now;
        const priceSeats = booking.seats.map((bs) => ({
          id: bs.seatId,
          rowName: bs.seat.row.name,
          number: bs.seat.number,
          sectionName: bs.seat.row.section.name,
          pricePoisha: bs.seat.row.section.pricePoisha,
        }));

        const priced = priceBooking(
          priceSeats,
          promotions.map((p) => ({
            name: p.name,
            percent: p.percent,
            cutoffAt: p.cutoffAt,
            sectionNames: p.sectionNames,
          })),
          coupon
            ? {
                code: coupon.code,
                percent: coupon.percent,
                capPoisha: coupon.capPoisha,
                thresholdPoisha: coupon.thresholdPoisha,
                cutoffAt: coupon.cutoffAt,
              }
            : null,
          at,
          undefined,
          undefined,
          couponCode,
        );

        const updated = await tx.booking.updateMany({
          where: {
            id: holdId,
            customerId,
            status: "HELD",
            holdExpiresAt: { gt: now },
          },
          data: {
            status: "PAID",
            couponCode: normalizedCoupon ?? null,
            grossPoisha: priced.grossPoisha,
            earlyBirdPoisha: priced.earlyBirdPoisha,
            discountPoisha: priced.discountPoisha,
            discountName: priced.discountName || null,
            feePoisha: priced.feePoisha,
            vatPoisha: priced.vatPoisha,
            payablePoisha: priced.payablePoisha,
            updatedAt: now,
          },
        });

        if (updated.count !== 1) {
          throw new HttpError(409, "Hold state changed concurrently");
        }

        for (const bs of booking.seats) {
          await tx.bookingSeat.update({
            where: { id: bs.id },
            data: {
              netPoisha: priced.netPoishaBySeat[bs.seatId] ?? 0,
              taken: true,
              cancelled: false,
            },
          });

          await tx.ticket.create({
            data: {
              bookingSeatId: bs.id,
              code: generateTicketCode(),
            },
          });
        }

        return tx.booking.findUniqueOrThrow({
          where: { id: holdId },
          include: bookingDetailInclude,
        });
      },
      { isolationLevel: "Serializable", maxWait: 5000, timeout: 10000 },
    );

    await publishSeatChange(paidBooking.eventId, {
      type: "paid",
      bookingId: paidBooking.id,
      seatIds: paidBooking.seats.map((s) => s.seatId),
    });

    return paidBooking;
  },

  getMyBookings: async (customerId: string) => {
    return prisma.booking.findMany({
      where: {
        customerId,
        status: {
          in: ["PAID", "REFUNDED", "REFUND_REQUIRED", "AMOUNT_MISMATCH"],
        },
      },
      include: bookingDetailInclude,
      orderBy: { createdAt: "desc" },
    });
  },

  getBookingById: async (customerId: string, bookingId: string) => {
    const booking = await prisma.booking.findFirst({
      where: { id: bookingId, customerId },
      include: bookingDetailInclude,
    });
    if (!booking) {
      throw new HttpError(404, "Booking not found");
    }
    return booking;
  },
};

export default BookingService;
```

`src/modules/booking/booking.controller.ts`:

```ts
import type { Request, Response } from "express";
import { catchAsync } from "../../lib/catchAsync.js";
import { sendResponse } from "../../lib/sendResponse.js";
import { createBookingSchema } from "./booking.schema.js";
import BookingService from "./booking.service.js";

const BookingController = {
  createBooking: catchAsync(async (req: Request, res: Response) => {
    const input = createBookingSchema.parse(req.body);
    const result = await BookingService.payHold(
      req.user!.id,
      input.holdId,
      input.couponCode,
    );

    sendResponse(res, {
      statusCode: 201,
      message: "Booking confirmed and paid",
      data: result,
    });
  }),

  getMyBookings: catchAsync(async (req: Request, res: Response) => {
    const result = await BookingService.getMyBookings(req.user!.id);

    sendResponse(res, {
      statusCode: 200,
      message: "Bookings retrieved successfully",
      data: result,
    });
  }),

  getBookingById: catchAsync(async (req: Request, res: Response) => {
    const result = await BookingService.getBookingById(
      req.user!.id,
      req.params.bookingId as string,
    );

    sendResponse(res, {
      statusCode: 200,
      message: "Booking retrieved successfully",
      data: result,
    });
  }),
};

export default BookingController;
```

`src/modules/booking/booking.route.ts`:

```ts
import { Router } from "express";
import auth from "../../middleware/auth.js";
import BookingController from "./booking.controller.js";

const bookingRoutes = Router();

bookingRoutes.post("/", auth("CUSTOMER"), BookingController.createBooking);
bookingRoutes.get("/", auth("CUSTOMER"), BookingController.getMyBookings);
bookingRoutes.get(
  "/:bookingId",
  auth("CUSTOMER"),
  BookingController.getBookingById,
);

export default bookingRoutes;
```

Mount it in `src/app.ts`:

```ts
import bookingRoutes from "./modules/booking/booking.route.js";
// ...
app.use("/api/bookings", bookingRoutes);
```

---

## Part 2: Frontend Updates

### 1. `src/types/event.ts` (add Booking types)

```ts
export interface BookingTicket {
  id: string;
  bookingSeatId: string;
  code: string;
  createdAt: string;
}

export interface BookingSeatRecord {
  id: string;
  bookingId: string;
  seatId: string;
  netPoisha: number | null;
  cancelled: boolean;
  taken: boolean;
  refundedPoisha: number;
  ticket: BookingTicket | null;
  seat: {
    id: string;
    number: number;
    row: {
      id: string;
      name: string;
      section: {
        id: string;
        name: string;
        pricePoisha: number;
      };
    };
  };
}

export interface BookingRecord {
  id: string;
  eventId: string;
  customerId: string;
  status:
    | "HELD"
    | "PAID"
    | "EXPIRED"
    | "CANCELLED"
    | "REFUND_REQUIRED"
    | "AMOUNT_MISMATCH"
    | "REFUNDED";
  couponCode: string | null;
  grossPoisha: number | null;
  earlyBirdPoisha: number | null;
  discountPoisha: number | null;
  discountName: string | null;
  feePoisha: number | null;
  vatPoisha: number | null;
  payablePoisha: number | null;
  createdAt: string;
  event: {
    id: string;
    name: string;
    startsAt: string;
  };
  seats: BookingSeatRecord[];
}
```

---

### 2. `src/pages/EventDetailPage.tsx` (add **Pay** button + Paid Booking confirmation)

Add `paying` + `confirmedBooking` state and `handlePayHold`, and render **Pay** next to **Release Hold**:

1. Add imports & state in `EventDetailPage.tsx`:

```tsx
import type {
  BookingRecord,
  EventDetail,
  EventSeatsResponse,
  HoldResponse,
  RuleViolation,
} from "../types/event";

// Inside EventDetailPage():
const [paying, setPaying] = useState(false);
const [confirmedBooking, setConfirmedBooking] = useState<BookingRecord | null>(
  null,
);
```

2. Add `handlePayHold` right below `handleReleaseHold`:

```tsx
async function handlePayHold() {
  if (!activeHold) return;
  setPaying(true);
  setError("");
  try {
    const response = await api.post("/bookings", {
      holdId: activeHold.holdId,
    });
    const booking = (response.data.data ?? response.data) as BookingRecord;
    setActiveHold(null);
    setConfirmedBooking(booking);
    await loadSeats();
  } catch (err: unknown) {
    const data = (
      err as { response?: { data?: { error?: string; message?: string } } }
    ).response?.data;
    setError(
      data?.error ?? data?.message ?? "Could not reach the server. Try again.",
    );
    await Promise.all([loadSeats(), loadCurrentHold()]).catch(() => {});
  } finally {
    setPaying(false);
  }
}
```

3. Update the **Active Hold Banner** to place **Pay** beside **Release Hold**, and show the **Confirmed Paid Booking** banner right below it:

```tsx
{
  isCustomer && activeHold && (
    <section className="mt-6 rounded-3xl border border-emerald-400/30 bg-emerald-500/10 p-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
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
          <p className="mt-1 text-xs text-slate-300">
            {activeHold.seatIds
              .map((sid) => seatLookup.get(sid)?.label ?? sid)
              .join(" • ")}
          </p>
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
            {paying ? "Paying…" : "Pay"}
          </button>
        </div>
      </div>
    </section>
  );
}

{
  isCustomer && confirmedBooking && !activeHold && (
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
  );
}
```

_(Also clear `setConfirmedBooking(null)` inside `toggleSeat` when selecting new seats.)_

---

### 3. `src/pages/BookingsPage.tsx` (My Bookings)

```tsx
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api/api";
import type { BookingRecord } from "../types/event";
import { formatDateTime, formatPoisha } from "../utils/format";

export function BookingsPage() {
  const [bookings, setBookings] = useState<BookingRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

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
          {bookings.map((booking) => (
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
                  <p className="text-xs text-slate-400 uppercase">Total Paid</p>
                  <p className="mt-0.5 text-2xl font-bold text-violet-300">
                    {formatPoisha(booking.payablePoisha ?? 0)}
                  </p>
                </div>
              </div>

              <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {booking.seats.map((bs) => (
                  <div
                    key={bs.id}
                    className="flex items-center justify-between rounded-2xl border border-white/10 bg-slate-950 px-4 py-3"
                  >
                    <div>
                      <p className="text-sm font-semibold text-white">
                        {bs.seat.row.section.name} · Row {bs.seat.row.name} ·
                        Seat {bs.seat.number}
                      </p>
                      <p className="mt-0.5 font-mono text-xs text-violet-300">
                        {bs.ticket?.code ?? "—"}
                      </p>
                    </div>
                    <span className="text-xs font-medium text-slate-300">
                      {formatPoisha(bs.netPoisha ?? 0)}
                    </span>
                  </div>
                ))}
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-white/5 pt-4 text-xs text-slate-400">
                <div className="flex flex-wrap gap-4">
                  <span>Gross: {formatPoisha(booking.grossPoisha ?? 0)}</span>
                  {(booking.earlyBirdPoisha ?? 0) > 0 && (
                    <span>
                      Early Bird: -{formatPoisha(booking.earlyBirdPoisha ?? 0)}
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
          ))}
        </div>
      )}
    </main>
  );
}
```

---

### 4. `src/components/Navbar.tsx` & `src/App.tsx`

In `Navbar.tsx`, add the **My Bookings** link for customers right after the `Events` link:

```tsx
{
  user.role === "CUSTOMER" && (
    <Link
      to="/bookings"
      className="rounded-xl px-3 py-2 text-sm font-medium text-slate-300 transition hover:bg-white/5 hover:text-white"
    >
      My Bookings
    </Link>
  );
}
```

In `App.tsx`, mount `/bookings`:

```tsx
import { BookingsPage } from "./pages/BookingsPage";

// Inside <Routes>:
<Route
  path="/bookings"
  element={
    <ProtectedRoute allowedRoles={["CUSTOMER"]}>
      <BookingsPage />
    </ProtectedRoute>
  }
/>;
```

Once you confirm the hold → Pay → paid booking flow works as expected, we can plug in the payment gateway, webhook verification, and refund flow next.

---

## You

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api } from "../api/api";
import useAuthStore from "../store/auth";
import { formatDateTime, formatPoisha } from "../utils/format";
import type {
BookingRecord,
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

const [realtimeConnected, setRealtimeConnected] = useState(false);
const [loading, setLoading] = useState(true);
const [submittingHold, setSubmittingHold] = useState(false);
const [releasingHold, setReleasingHold] = useState(false);
const [error, setError] = useState("");
const [violations, setViolations] = useState<RuleViolation[]>([]);

const [paying, setPaying] = useState(false);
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
{ label: string; section: string; pricePoisha: number } >();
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
});
const booking = (response.data.data ?? response.data) as BookingRecord;
setActiveHold(null);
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

      {isCustomer && activeHold && (
        <section className="mt-6 rounded-3xl border border-emerald-400/30 bg-emerald-500/10 p-6">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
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
              <p className="mt-1 text-xs text-slate-300">
                {activeHold.seatIds
                  .map((sid) => seatLookup.get(sid)?.label ?? sid)
                  .join(" • ")}
              </p>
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
                {paying ? "Paying…" : "Pay"}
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
                const readableSeats = v.seats.map((sid) => {
                  console.log(sid);
                  return seatLookup.get(sid)?.label ?? sid;
                });
                return (
                  <li key={`${v.rule}-${idx}`}>
                    <span className="font-semibold uppercase">[{v.rule}]</span>{" "}
                    {readableSeats.join(", ")}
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
in the event details page, their are many unused things, remove them or use them if needed and then provide full updated component

---

## AI Studio

The unused variables (`submittingHold`, `handleHoldSeats`, `selectedGrossPoisha`) happened because the **Selection Action Bar** (with the **Hold Selected Seats** button) was missing from the JSX—which also meant customers had no button to hold seats.

Here is the complete, cleaned-up `src/pages/EventDetailPage.tsx` with that section restored, `console.log` removed, and zero unused variables:

```tsx
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api } from "../api/api";
import useAuthStore from "../store/auth";
import { formatDateTime, formatPoisha } from "../utils/format";
import type {
  BookingRecord,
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
      });
      const booking = (response.data.data ?? response.data) as BookingRecord;
      setActiveHold(null);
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

      {isCustomer && activeHold && (
        <section className="mt-6 rounded-3xl border border-emerald-400/30 bg-emerald-500/10 p-6">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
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
              <p className="mt-1 text-xs text-slate-300">
                {activeHold.seatIds
                  .map((sid) => seatLookup.get(sid)?.label ?? sid)
                  .join(" • ")}
              </p>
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
                {paying ? "Paying…" : "Pay"}
              </button>
            </div>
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
                  : `${selectedSeatIds.length} seat(s) selected · Gross ${formatPoisha(selectedGrossPoisha)}`}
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
```

---

## You

Cannot replace seating layout because tickets or holds exist for this event.

updateEvent: async (
id: string,
organizerId: string,
input: UpdateEventInput,
) => {
const existing = await prisma.event.findUnique({ where: { id } });
if (!existing) {
throw new HttpError(404, "Event not found");
}
if (existing.organizerId !== organizerId) {
throw new HttpError(403, "You are not allowed to update this event");
}

    const { sections, ...eventUpdates } = input;

    try {
      return await prisma.$transaction(async (tx) => {
        if (Object.keys(eventUpdates).length > 0) {
          await tx.event.update({
            where: { id },
            data: {
              ...(eventUpdates.name !== undefined && {
                name: eventUpdates.name,
              }),
              ...(eventUpdates.startsAt !== undefined && {
                startsAt: eventUpdates.startsAt,
              }),
              ...(eventUpdates.holdMinutes !== undefined && {
                holdMinutes: eventUpdates.holdMinutes,
              }),
              ...(eventUpdates.maxSeats !== undefined && {
                maxSeats: eventUpdates.maxSeats,
              }),
            },
          });
        }

        if (sections !== undefined) {
          await tx.seat.deleteMany({ where: { eventId: id } });
          await tx.row.deleteMany({ where: { section: { eventId: id } } });
          await tx.section.deleteMany({ where: { eventId: id } });
          await createSeatingTree(tx, id, sections);
        }

        return tx.event.findUniqueOrThrow({
          where: { id },
          include: eventDetailInclude,
        });
      });
    } catch (err: unknown) {
      const code = (err as { code?: string }).code;
      if (code === "P2003") {
        throw new HttpError(
          409,
          "Cannot replace seating layout because tickets or holds exist for this event",
        );
      }
      throw err;
    }

},

no seats are booked of hold. then why showing this?

---

## AI Studio

This happens for two reasons:

1. **Released or expired holds leave `BookingSeat` rows in the database.**  
   When a customer holds a seat and either clicks **Release Hold** (`CANCELLED`) or lets the timer expire (`EXPIRED`), `taken` becomes `false` so the seat looks free on the map—but the `BookingSeat` row still exists and references `Seat.id`. Because `BookingSeat.seat` has no `onDelete: Cascade`, `tx.seat.deleteMany(...)` throws `P2003`.
2. **The edit form always submits `sections`.**  
   Even if you only change the event name, time, or `holdMinutes`, `updateEvent` was deleting and recreating all sections/rows/seats.

### Fix in `src/modules/event/event.service.ts`

Update `updateEvent` to:

1. **Skip touching `Section`/`Row`/`Seat`** if the submitted seating layout matches the existing one (so editing event metadata works even after bookings exist).
2. **Expire stale holds**, check if any **active** holds or non-cancelled/non-expired bookings (`HELD`, `PAID`, `REFUNDED`, `REFUND_REQUIRED`, `AMOUNT_MISMATCH`) exist, and if only `EXPIRED`/`CANCELLED` hold rows remain, clean up those `BookingSeat` rows before replacing the layout.

```ts
function isSameSeatingLayout(
  existingSections: Array<{
    name: string;
    pricePoisha: number;
    rows: Array<{ name: string; seats: Array<{ id: string }> }>;
  }>,
  nextSections: UpdateEventInput["sections"],
): boolean {
  if (!nextSections || existingSections.length !== nextSections.length) {
    return false;
  }

  const normalize = (
    secs: Array<{
      name: string;
      pricePoisha: number;
      rows: Array<{ name: string; seatCount: number }>;
    }>,
  ) =>
    [...secs]
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((s) => ({
        name: s.name,
        pricePoisha: s.pricePoisha,
        rows: [...s.rows]
          .sort((a, b) => a.name.localeCompare(b.name))
          .map((r) => ({ name: r.name, seatCount: r.seatCount })),
      }));

  const currentNorm = normalize(
    existingSections.map((s) => ({
      name: s.name,
      pricePoisha: s.pricePoisha,
      rows: s.rows.map((r) => ({ name: r.name, seatCount: r.seats.length })),
    })),
  );

  const nextNorm = normalize(
    nextSections.map((s) => ({
      name: s.name,
      pricePoisha: s.pricePoisha,
      rows: s.rows.map((r) => ({ name: r.name, seatCount: r.seats })),
    })),
  );

  return JSON.stringify(currentNorm) === JSON.stringify(nextNorm);
}
```

And replace `updateEvent` inside `EventService`:

```ts
  updateEvent: async (
    id: string,
    organizerId: string,
    input: UpdateEventInput,
  ) => {
    const existing = await prisma.event.findUnique({
      where: { id },
      include: eventDetailInclude,
    });
    if (!existing) {
      throw new HttpError(404, "Event not found");
    }
    if (existing.organizerId !== organizerId) {
      throw new HttpError(403, "You are not allowed to update this event");
    }

    const { sections, ...eventUpdates } = input;
    const layoutChanged =
      sections !== undefined &&
      !isSameSeatingLayout(existing.sections, sections);

    try {
      return await prisma.$transaction(async (tx) => {
        if (Object.keys(eventUpdates).length > 0) {
          await tx.event.update({
            where: { id },
            data: {
              ...(eventUpdates.name !== undefined && {
                name: eventUpdates.name,
              }),
              ...(eventUpdates.startsAt !== undefined && {
                startsAt: eventUpdates.startsAt,
              }),
              ...(eventUpdates.holdMinutes !== undefined && {
                holdMinutes: eventUpdates.holdMinutes,
              }),
              ...(eventUpdates.maxSeats !== undefined && {
                maxSeats: eventUpdates.maxSeats,
              }),
            },
          });
        }

        if (layoutChanged && sections) {
          const now = serverNow();
          await HoldService.expireStaleHolds(tx, now, id);

          const blockingBookings = await tx.booking.count({
            where: {
              eventId: id,
              status: { notIn: ["EXPIRED", "CANCELLED"] },
            },
          });

          if (blockingBookings > 0) {
            throw new HttpError(
              409,
              "Cannot replace seating layout because active holds or bookings exist for this event",
            );
          }

          // Remove stale BookingSeat rows from EXPIRED/CANCELLED holds before deleting seats
          await tx.bookingSeat.deleteMany({
            where: {
              seat: {
                OR: [{ eventId: id }, { row: { section: { eventId: id } } }],
              },
              booking: { status: { in: ["EXPIRED", "CANCELLED"] } },
            },
          });

          await tx.seat.deleteMany({
            where: {
              OR: [{ eventId: id }, { row: { section: { eventId: id } } }],
            },
          });
          await tx.row.deleteMany({ where: { section: { eventId: id } } });
          await tx.section.deleteMany({ where: { eventId: id } });
          await createSeatingTree(tx, id, sections);
        }

        return tx.event.findUniqueOrThrow({
          where: { id },
          include: eventDetailInclude,
        });
      });
    } catch (err: unknown) {
      if (err instanceof HttpError) throw err;
      const code = (err as { code?: string }).code;
      if (code === "P2003") {
        console.error("Update event FK error:", err);
        throw new HttpError(
          409,
          "Cannot replace seating layout because tickets or holds exist for this event",
        );
      }
      throw err;
    }
  },
```

---

## You

bookings has some issues i think.
in frontend when we hold, all price should show like early bird, coupon, discount etc but it's showing only gross.

---

## AI Studio

You are right—`POST /holds` and `GET /holds/current` were only returning `{ holdId, seatIds, expiresAt, serverTime }` without computing or returning the pricing breakdown, so the frontend only knew the raw `Gross` total.

Here is the fix so that **holding seats immediately calculates and returns the full Part B pricing breakdown** (`gross`, `earlyBird`, `subtotal`, `discount`, `fee`, `vat`, `payable`, and `netPoishaBySeat`) and lets the customer **apply a coupon (`STAGE15`)** on the active hold before clicking **Pay**.

---

## Part 1: Backend Updates

### 1. `src/modules/hold/hold.schema.ts`

Add `checkoutHoldSchema` for applying/clearing a coupon on an active hold:

```ts
import { z } from "zod";

export const holdSchema = z.object({
  eventId: z.string().min(1),
  seatIds: z.array(z.string().min(1)).min(1),
});

export const checkoutHoldSchema = z.object({
  couponCode: z.string().trim().optional(),
});
```

---

### 2. `src/modules/hold/hold.service.ts`

Compute `priceBooking(...)` using `at = booking.holdCreatedAt` on `createHold`, `getHold`, and `checkoutHold`, and persist the priced fields on the hold:

```ts
import { Prisma } from "@prisma/client"; // update if using a custom Prisma output path
import { prisma } from "../../lib/prisma.js";
import { serverNow } from "../../lib/clock.js";
import { HttpError } from "../../middleware/error.js";
import { publishSeatChange } from "../../lib/realtime.js";
import {
  priceBooking,
  type PricedBooking,
} from "../pricing/pricing.service.js";

type SeatGeometry = { id: string; rowId: string; number: number };

export interface HoldViolation {
  rule: string;
  seats: string[];
  message: string;
}

export interface CouponFeedback {
  applied: boolean;
  code: string | null;
  reason?: string;
}

const bookingWithSeatsInclude = {
  seats: {
    include: {
      seat: {
        include: {
          row: {
            include: {
              section: true,
            },
          },
        },
      },
    },
  },
};

function holdBody(
  id: string,
  eventId: string,
  expiresAt: Date,
  seatIds: string[],
  now: Date,
  pricing: PricedBooking,
  couponCode: string | null = null,
  couponFeedback?: CouponFeedback,
) {
  return {
    holdId: id,
    eventId,
    seatIds,
    expiresAt: expiresAt.toISOString(),
    serverTime: now.toISOString(),
    couponCode,
    pricing,
    ...(couponFeedback ? { couponFeedback } : {}),
  };
}

async function computePricingForBooking(
  tx: Prisma.TransactionClient,
  booking: Prisma.BookingGetPayload<{
    include: typeof bookingWithSeatsInclude;
  }>,
  at: Date,
  couponCode?: string,
): Promise<{
  pricing: PricedBooking;
  effectiveCouponCode: string | null;
  couponFeedback?: CouponFeedback;
}> {
  const promotions = await tx.promotion.findMany({
    where: { eventId: booking.eventId },
  });

  const normalizedCoupon = couponCode?.trim().toUpperCase() || undefined;
  const dbCoupon = normalizedCoupon
    ? await tx.coupon.findUnique({
        where: {
          eventId_code: {
            eventId: booking.eventId,
            code: normalizedCoupon,
          },
        },
      })
    : null;

  const priceSeats = booking.seats.map((bs) => ({
    id: bs.seatId,
    rowName: bs.seat.row.name,
    number: bs.seat.number,
    sectionName: bs.seat.row.section.name,
    pricePoisha: bs.seat.row.section.pricePoisha,
  }));

  const pricing = priceBooking(
    priceSeats,
    promotions.map((p) => ({
      name: p.name,
      percent: p.percent,
      cutoffAt: p.cutoffAt,
      sectionNames: p.sectionNames,
    })),
    dbCoupon
      ? {
          code: dbCoupon.code,
          percent: dbCoupon.percent,
          capPoisha: dbCoupon.capPoisha,
          thresholdPoisha: dbCoupon.thresholdPoisha,
          cutoffAt: dbCoupon.cutoffAt,
        }
      : null,
    at,
    undefined,
    undefined,
    normalizedCoupon,
  );

  let couponFeedback: CouponFeedback | undefined;
  let effectiveCouponCode: string | null = null;

  if (normalizedCoupon) {
    const fallbackStage15 =
      !dbCoupon && normalizedCoupon === "STAGE15"
        ? {
            code: "STAGE15",
            thresholdPoisha: 500_000,
            cutoffAt: new Date("2027-01-10T00:00:00+06:00"),
          }
        : null;

    const rule = dbCoupon ?? fallbackStage15;

    if (!rule) {
      couponFeedback = {
        applied: false,
        code: normalizedCoupon,
        reason: `Coupon "${normalizedCoupon}" is not valid for this event.`,
      };
    } else if (at.getTime() >= rule.cutoffAt.getTime()) {
      couponFeedback = {
        applied: false,
        code: normalizedCoupon,
        reason: `Coupon "${normalizedCoupon}" has expired.`,
      };
    } else if (pricing.subtotalPoisha < rule.thresholdPoisha) {
      const minBdt = (rule.thresholdPoisha / 100).toLocaleString("en-BD");
      couponFeedback = {
        applied: false,
        code: normalizedCoupon,
        reason: `Coupon "${normalizedCoupon}" requires a subtotal of at least ৳${minBdt}.`,
      };
    } else if (pricing.discountName === "P3") {
      effectiveCouponCode = normalizedCoupon;
      couponFeedback = {
        applied: true,
        code: normalizedCoupon,
        reason: `Coupon "${normalizedCoupon}" applied.`,
      };
    } else {
      couponFeedback = {
        applied: false,
        code: normalizedCoupon,
        reason: `Group discount (P2) gives a larger or equal discount, so P2 was applied instead.`,
      };
    }
  }

  return { pricing, effectiveCouponCode, couponFeedback };
}

async function persistHoldPricing(
  tx: Prisma.TransactionClient,
  booking: Prisma.BookingGetPayload<{
    include: typeof bookingWithSeatsInclude;
  }>,
  pricing: PricedBooking,
  couponCode: string | null,
) {
  await tx.booking.update({
    where: { id: booking.id },
    data: {
      couponCode,
      grossPoisha: pricing.grossPoisha,
      earlyBirdPoisha: pricing.earlyBirdPoisha,
      discountPoisha: pricing.discountPoisha,
      discountName: pricing.discountName || null,
      feePoisha: pricing.feePoisha,
      vatPoisha: pricing.vatPoisha,
      payablePoisha: pricing.payablePoisha,
    },
  });

  for (const bs of booking.seats) {
    await tx.bookingSeat.update({
      where: { id: bs.id },
      data: { netPoisha: pricing.netPoishaBySeat[bs.seatId] ?? 0 },
    });
  }
}

async function expireStaleHolds(
  tx: Prisma.TransactionClient,
  now: Date,
  targetEventId?: string,
) {
  const expiredSeats = await tx.$queryRaw<
    Array<{ eventId: string; seatId: string }>
  >(Prisma.sql`
    WITH expired_bookings AS (
      UPDATE "Booking"
      SET "status" = 'EXPIRED', "updatedAt" = ${now}
      WHERE "status" = 'HELD'
        AND "holdExpiresAt" <= ${now}
        ${targetEventId ? Prisma.sql`AND "eventId" = ${targetEventId}` : Prisma.empty}
      RETURNING "id", "eventId"
    ),
    released_seats AS (
      UPDATE "BookingSeat"
      SET "taken" = false
      WHERE "taken" = true
        AND "bookingId" IN (SELECT "id" FROM expired_bookings)
      RETURNING "bookingId", "seatId"
    )
    SELECT eb."eventId", rs."seatId"
    FROM released_seats rs
    JOIN expired_bookings eb ON eb."id" = rs."bookingId"
  `);

  const byEvent = new Map<string, string[]>();
  for (const row of expiredSeats) {
    const list = byEvent.get(row.eventId) ?? [];
    list.push(row.seatId);
    byEvent.set(row.eventId, list);
  }
  return byEvent;
}

async function publishExpiredMap(byEvent: Map<string, string[]>) {
  for (const [eventId, seatIds] of byEvent.entries()) {
    if (seatIds.length > 0) {
      await publishSeatChange(eventId, { type: "expired", seatIds });
    }
  }
}

async function createHold(
  userId: string,
  eventId: string,
  seatIds: string[],
  idempotencyKey: string,
) {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      return await createHoldAttempt(userId, eventId, seatIds, idempotencyKey);
    } catch (error: unknown) {
      const code = (error as { code?: string }).code;
      if (code !== "P2034" && code !== "P2028") throw error;
    }
  }
  return createHoldAttempt(userId, eventId, seatIds, idempotencyKey);
}

async function createHoldAttempt(
  userId: string,
  eventId: string,
  seatIds: string[],
  idempotencyKey: string,
) {
  let expiredByEvent = new Map<string, string[]>();
  let createdHold: ReturnType<typeof holdBody> | null = null;

  try {
    await prisma.$transaction(
      async (tx) => {
        const now = serverNow();

        await tx.$queryRaw(
          Prisma.sql`SELECT "id" FROM "Seat" WHERE "eventId" = ${eventId} ORDER BY "id" FOR UPDATE`,
        );

        expiredByEvent = await expireStaleHolds(tx, now, eventId);

        const existing = await tx.booking.findFirst({
          where: { customerId: userId, idempotencyKey },
          include: bookingWithSeatsInclude,
        });
        if (existing) {
          const existingIds = existing.seats.map((s) => s.seatId).sort();
          const requestedIds = [...seatIds].sort();
          if (
            existing.eventId !== eventId ||
            JSON.stringify(existingIds) !== JSON.stringify(requestedIds)
          ) {
            throw new HttpError(
              422,
              "Idempotency key reused with a different selection",
            );
          }

          const { pricing } = await computePricingForBooking(
            tx,
            existing,
            existing.holdCreatedAt ?? now,
            existing.couponCode ?? undefined,
          );

          createdHold = holdBody(
            existing.id,
            existing.eventId,
            existing.holdExpiresAt!,
            existing.seats.map((s) => s.seatId),
            now,
            pricing,
            existing.couponCode,
          );
          return;
        }

        const event = await tx.event.findUnique({ where: { id: eventId } });
        if (!event) throw new HttpError(404, "Event not found");

        const uniqueIds = [...new Set(seatIds)];

        const seats = await tx.seat.findMany({
          where: { id: { in: uniqueIds }, eventId },
          select: { id: true, rowId: true, number: true },
        });
        if (seats.length !== uniqueIds.length) {
          const foundSet = new Set(seats.map((s) => s.id));
          const invalid = uniqueIds.filter((id) => !foundSet.has(id));
          throw new HttpError(422, "All seats must belong to the event", [
            {
              rule: "sameEvent",
              seats: invalid,
              message: "All selected seats must belong to this event.",
            },
          ]);
        }

        const active = await tx.bookingSeat.findMany({
          where: { seatId: { in: uniqueIds }, taken: true },
          select: { seatId: true },
        });
        if (active.length > 0) {
          const taken = [...new Set(active.map((s) => s.seatId))].sort();
          throw new HttpError(
            409,
            "Seats already taken",
            taken.map((seatId) => ({
              rule: "taken",
              seats: [seatId],
              message: `${seatId} is already taken.`,
            })),
          );
        }

        const violations: HoldViolation[] = [];

        if (uniqueIds.length !== seatIds.length) {
          violations.push({
            rule: "duplicate",
            seats: uniqueIds,
            message: "A seat cannot be selected twice.",
          });
        }

        if (seatIds.length > event.maxSeats) {
          violations.push({
            rule: "maxSeats",
            seats: seatIds,
            message: `Maximum ${event.maxSeats} seats per booking.`,
          });
        }

        const allSeats = await tx.$queryRaw<SeatGeometry[]>(Prisma.sql`
          SELECT "id", "rowId", "number"
          FROM "Seat"
          WHERE "eventId" = ${eventId}
          ORDER BY "rowId", "number"
        `);

        const takenRows = await tx.bookingSeat.findMany({
          where: { taken: true, booking: { eventId } },
          select: { seatId: true },
        });
        const takenSet = new Set(takenRows.map((s) => s.seatId));
        const selectionSet = new Set(uniqueIds);

        const seatsByRow = new Map<string, SeatGeometry[]>();
        for (const s of allSeats) {
          const list = seatsByRow.get(s.rowId) ?? [];
          list.push(s);
          seatsByRow.set(s.rowId, list);
        }

        const newLonelySeats: string[] = [];
        for (const rowSeats of seatsByRow.values()) {
          for (let i = 0; i < rowSeats.length; i++) {
            const seat = rowSeats[i];
            if (takenSet.has(seat.id) || selectionSet.has(seat.id)) continue;

            const left = i > 0 ? rowSeats[i - 1] : undefined;
            const right = i < rowSeats.length - 1 ? rowSeats[i + 1] : undefined;

            const wasLonelyBefore =
              (!left || takenSet.has(left.id)) &&
              (!right || takenSet.has(right.id));
            if (wasLonelyBefore) continue;

            const leftTakenAfter =
              !left || takenSet.has(left.id) || selectionSet.has(left.id);
            const rightTakenAfter =
              !right || takenSet.has(right.id) || selectionSet.has(right.id);

            if (leftTakenAfter && rightTakenAfter) {
              newLonelySeats.push(seat.id);
            }
          }
        }

        if (newLonelySeats.length > 0) {
          violations.push({
            rule: "lonelySeat",
            seats: newLonelySeats,
            message: `${newLonelySeats.join(", ")} would become a new lonely seat.`,
          });
        }

        if (violations.length > 0) {
          throw new HttpError(
            422,
            "Seat selection violates booking rules",
            violations,
          );
        }

        const holdExpiresAt = new Date(
          now.getTime() + event.holdMinutes * 60 * 1000,
        );

        const created = await tx.booking.create({
          data: {
            eventId,
            customerId: userId,
            status: "HELD",
            holdCreatedAt: now,
            holdExpiresAt,
            idempotencyKey,
            seats: {
              create: uniqueIds.map((seatId) => ({ seatId, taken: true })),
            },
          },
          include: bookingWithSeatsInclude,
        });

        const { pricing } = await computePricingForBooking(tx, created, now);
        await persistHoldPricing(tx, created, pricing, null);

        createdHold = holdBody(
          created.id,
          eventId,
          holdExpiresAt,
          uniqueIds,
          now,
          pricing,
          null,
        );
      },
      { isolationLevel: "Serializable", maxWait: 5000, timeout: 10000 },
    );
  } catch (err: unknown) {
    const code = (err as { code?: string }).code;
    if (code === "P2002") {
      const taken = await prisma.bookingSeat.findMany({
        where: { seatId: { in: seatIds }, taken: true },
        select: { seatId: true },
      });
      const takenIds = [...new Set(taken.map((s) => s.seatId))].sort();
      throw new HttpError(
        409,
        "Seats already taken",
        takenIds.map((seatId) => ({
          rule: "taken",
          seats: [seatId],
          message: `${seatId} is already taken.`,
        })),
      );
    }
    throw err;
  }

  await publishExpiredMap(expiredByEvent);
  if (createdHold) {
    await publishSeatChange(eventId, {
      type: "held",
      seatIds: (createdHold as ReturnType<typeof holdBody>).seatIds,
    });
  }

  return createdHold!;
}

async function getHold(userId: string, eventId?: string) {
  const now = serverNow();

  return prisma.$transaction(async (tx) => {
    const expiredByEvent = await expireStaleHolds(tx, now, eventId);
    await publishExpiredMap(expiredByEvent);

    const booking = await tx.booking.findFirst({
      where: {
        customerId: userId,
        status: "HELD",
        holdExpiresAt: { gt: now },
        ...(eventId ? { eventId } : {}),
      },
      include: bookingWithSeatsInclude,
      orderBy: { holdCreatedAt: "desc" },
    });

    if (!booking) throw new HttpError(404, "No active hold");

    const { pricing } = await computePricingForBooking(
      tx,
      booking,
      booking.holdCreatedAt ?? now,
      booking.couponCode ?? undefined,
    );

    return holdBody(
      booking.id,
      booking.eventId,
      booking.holdExpiresAt!,
      booking.seats.map((s) => s.seatId),
      now,
      pricing,
      booking.couponCode,
    );
  });
}

async function checkoutHold(
  userId: string,
  holdId: string,
  couponCode?: string,
) {
  const now = serverNow();

  return prisma.$transaction(async (tx) => {
    const expiredByEvent = await expireStaleHolds(tx, now);
    await publishExpiredMap(expiredByEvent);

    const booking = await tx.booking.findFirst({
      where: {
        id: holdId,
        customerId: userId,
        status: "HELD",
        holdExpiresAt: { gt: now },
      },
      include: bookingWithSeatsInclude,
    });

    if (!booking) {
      throw new HttpError(404, "Hold not found or already expired");
    }

    const at = booking.holdCreatedAt ?? now;
    const { pricing, effectiveCouponCode, couponFeedback } =
      await computePricingForBooking(tx, booking, at, couponCode);

    await persistHoldPricing(tx, booking, pricing, effectiveCouponCode);

    return holdBody(
      booking.id,
      booking.eventId,
      booking.holdExpiresAt!,
      booking.seats.map((s) => s.seatId),
      now,
      pricing,
      effectiveCouponCode,
      couponFeedback,
    );
  });
}

async function deleteHold(userId: string, holdId: string) {
  let eventId = "";
  let releasedSeatIds: string[] = [];
  let expiredByEvent = new Map<string, string[]>();

  await prisma.$transaction(async (tx) => {
    const now = serverNow();
    expiredByEvent = await expireStaleHolds(tx, now);

    const booking = await tx.booking.findFirst({
      where: {
        id: holdId,
        customerId: userId,
        status: "HELD",
        holdExpiresAt: { gt: now },
      },
      include: { seats: { select: { seatId: true } } },
    });

    if (!booking) {
      throw new HttpError(404, "Hold not found or already expired");
    }

    eventId = booking.eventId;
    releasedSeatIds = booking.seats.map((s) => s.seatId);

    await tx.booking.update({
      where: { id: holdId },
      data: { status: "CANCELLED", updatedAt: now },
    });
    await tx.bookingSeat.updateMany({
      where: { bookingId: holdId },
      data: { taken: false, cancelled: true },
    });
  });

  await publishExpiredMap(expiredByEvent);
  await publishSeatChange(eventId, {
    type: "released",
    holdId,
    seatIds: releasedSeatIds,
  });

  return { released: true };
}

const HoldService = {
  expireStaleHolds,
  publishExpiredMap,
  createHold,
  getHold,
  checkoutHold,
  deleteHold,
};

export default HoldService;
```

---

### 3. `src/modules/hold/hold.controller.ts` & `src/modules/hold/hold.route.ts`

Add `checkoutHold` to `HoldController`:

```ts
// Inside HoldController (import checkoutHoldSchema from "./hold.schema.js"):
  checkoutHold: catchAsync(async (req: Request, res: Response) => {
    const { couponCode } = checkoutHoldSchema.parse(req.body ?? {});
    const result = await HoldService.checkoutHold(
      req.user!.id,
      req.params.holdId as string,
      couponCode,
    );

    sendResponse(res, {
      statusCode: 200,
      message: "Hold price updated",
      data: result,
    });
  }),
```

Mount `POST /:holdId/checkout` in `src/modules/hold/hold.route.ts`:

```ts
holdRoutes.post(
  "/:holdId/checkout",
  auth("CUSTOMER"),
  HoldController.checkoutHold,
);
```

---

### 4. `src/modules/booking/booking.service.ts` (use saved coupon on Pay)

In `BookingService.payHold`, read `const activeCouponCode = couponCode ?? booking.couponCode ?? undefined;` so any coupon applied on the hold is automatically used when clicking **Pay**:

```ts
// Inside BookingService.payHold, replace normalizedCoupon line with:
const effectiveCouponInput = couponCode ?? booking.couponCode ?? undefined;
const normalizedCoupon = effectiveCouponInput?.trim().toUpperCase();
```

_(And pass `effectiveCouponInput` as the last argument to `priceBooking(...)`.)_

---

## Part 2: Frontend Updates

### 1. `src/types/event.ts`

Update `HoldResponse` and add `HoldPricing` + `CouponFeedback`:

```ts
export interface HoldPricing {
  grossPoisha: number;
  earlyBirdPoisha: number;
  subtotalPoisha: number;
  discountPoisha: number;
  discountName: string;
  feePoisha: number;
  vatPoisha: number;
  payablePoisha: number;
  netPoishaBySeat: Record<string, number>;
}

export interface CouponFeedback {
  applied: boolean;
  code: string | null;
  reason?: string;
}

export interface HoldResponse {
  holdId: string;
  eventId: string;
  seatIds: string[];
  expiresAt: string;
  serverTime: string;
  couponCode?: string | null;
  pricing: HoldPricing;
  couponFeedback?: CouponFeedback;
}
```

---

### 2. `src/pages/EventDetailPage.tsx` (Full Pricing Breakdown + Coupon Input on Active Hold)

Update `EventDetailPage.tsx` to display the full pricing breakdown (**Gross, Early Bird P1, Subtotal, Group/Coupon Discount P2/P3, Service Fee 2.5%, VAT 5%, Payable, and per-seat net prices**) plus a **Coupon code (`STAGE15`)** input inside the Active Hold card.

Here is the complete updated `src/pages/EventDetailPage.tsx`:

```tsx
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
```

---

## You

you have our conversation write?

---

## AI Studio

Yes, I have the full context of everything we built so far:

1. **Events & Seating** — Create/update events with nested `Section → Row → Seat`, cross-event unique section & row name validation, and safe `updateEvent` handling for stale `EXPIRED`/`CANCELLED` holds.
2. **Seat Holds & Realtime** — `POST /api/holds`, `GET /api/holds/current`, `POST /api/holds/:holdId/checkout`, `DELETE /api/holds/:holdId`, `GET /api/events/:id/seats`, and Redis SSE (`GET /api/events/:id/stream`) with `Idempotency-Key`, `SELECT ... FOR UPDATE`, partial unique index, lazy expiry, and lonely-seat/max-seat validation.
3. **Pricing & Bookings (Direct Pay)** — Pure integer-poisha `priceBooking` (P1 Early Bird, P2 Group, P3 `STAGE15` coupon, Service Fee, VAT, whole-BDT rounding, largest-remainder net seat split) + `POST /api/bookings` and `GET /api/bookings` with ticket generation.
4. **Frontend (React + Vite + TS)** — `EventsPage`, `EventFormPage`, `EventDetailPage` (live seat map, countdown, coupon apply, full pricing breakdown, Release Hold & Pay), and `BookingsPage`.

What would you like to work on next—**payment gateway + webhooks**, **refunds**, or testing/fixing something in the current flow?

---

## You

skip the frontend part for now.
Part A - Seat holds (mandatory)

A signed-in customer selects seats and holds them for 8 minutes while paying. POST /holds takes the whole selection and either holds every seat or none.

    A booking has at most 6 seats, all from the same event.
    No lonely seat: a selection must not create a new single free seat, meaning a free seat whose neighbours on both sides are taken or a wall (the end of the row). Sold seats, active holds and the current selection all count as taken. A seat that was already lonely before the selection is not a violation, and it can be booked.
    Return all violations at once, each with a rule id, the seats concerned and a readable message. If seats are already taken, answer 409 and list exactly which ones.
    Two customers can press Hold at the same instant. The database must guarantee the result; a check in Python or JavaScript before the insert is not enough.
    A hold that has expired is free immediately, even if the background worker is stopped.
    The request carries an Idempotency-Key. A double click or a network retry returns the same hold.

Part B - Pricing and refunds (mandatory)
Checkpoint C2. Before writing the engine: explain why money in a float is risky, and show by hand how the service fee and the VAT in TC-11 are rounded.

Write price_booking(seats, promotions, coupon, at) as a pure function: no database and no clock inside. All money is integer poisha (1 BDT = 100 poisha). at is the server time when the hold was created; the price is fixed at that moment. Apply in this exact order:
Step Rule
1 Gross = sum of the section price of each seat.
2 P1 Early bird (per seat): 12% off each GOLD and SILVER seat if at is before 1 January 2027, 00:00 (Asia/Dhaka). Subtotal = gross - early bird.
3 Booking discount, only one applies (pick the larger; on a tie pick P2). P2 Group: 8% of the subtotal for 4 or more seats. P3 coupon STAGE15: 15% of the subtotal, capped at 600 BDT, only if the subtotal is at least 5,000 BDT and at is before 10 January 2027, 00:00 (Asia/Dhaka).
4 Service fee = 2.5% of (subtotal - discount), at least 40 BDT and at most 150 BDT per booking.
5 VAT = 5% of (subtotal - discount + service fee).
6 Payable = subtotal - discount + service fee + VAT, rounded to whole BDT.

Rounding: every percentage step rounds half-up to the nearest poisha; only the payable is rounded half-up to whole BDT.

Net price per seat: split the booking discount over the seats in proportion to each seat's price after early bird. Round every share down to a poisha, then give the poisha left over, one each, to the seats with the largest remainders (tie: the earlier seat, by row then number). The net prices must add up to exactly subtotal - discount.

Refund: a customer may cancel some or all seats of a paid booking. Refund per seat = its net price x 90% if the event starts in 72 hours or more, 50% if in 24 hours or more, otherwise 0%. The service fee and VAT are not refunded. Cancelled seats go back on sale.

as far as i know we have done this portion with one click payment write? and you have all context? are we missing anything?

---

## AI Studio

Yes—I have the full context, and we did complete the **seat holds + pricing engine + one-click Pay (`HELD` → `PAID`)** flow.

Here is an exact audit against **Part A** and **Part B** so you know what is already covered vs. what is still missing:

---

### Already Done

- **Part A — Seat Holds (`src/modules/hold/*` + `src/modules/event/*`):**
  - `POST /api/holds` holds all seats or none inside a `Serializable` transaction with `SELECT ... FOR UPDATE` + retry on `P2034`/`P2028` + `P2002` fallback.
  - Enforces max seats (`event.maxSeats`, e.g. 6), same-event seats, duplicate check, and **no lonely seat** (allowing already-lonely seats to be booked).
  - Returns `409` with exact taken `seatId`s, and aggregates `422` rule violations (`duplicate`, `maxSeats`, `lonelySeat`).
  - Lazy hold expiration (`expireStaleHolds`) on read/write so expired holds are freed immediately even with no background worker.
  - `Idempotency-Key` required on `POST /api/holds`; retries return the same hold.
  - Realtime Redis SSE updates (`publishSeatChange` + `GET /api/events/:id/stream`).
- **Part B — Pricing (`src/modules/pricing/pricing.service.ts`) & One-Click Pay (`src/modules/booking/*`):**
  - Pure `priceBooking` function (no DB/clock, integer poisha, half-up rounding per percentage step, whole-BDT half-up rounding on payable only).
  - Applies P1 Early Bird (`12%` GOLD/SILVER before `2027-01-01 00:00 +06:00`), P2 Group (`8%` for `>= 4` seats) vs P3 `STAGE15` (`15%`, cap `600 BDT`, min subtotal `5,000 BDT`, before `2027-01-10 00:00 +06:00`, tie → P2), Service Fee (`2.5%`, `40–150 BDT`), and VAT (`5%`).
  - Largest-remainder per-seat net price split (`rowName` asc, then `number` asc on tie) summing to `subtotal - discount`.
  - `POST /api/bookings` converts `HELD` → `PAID` and generates `Ticket` records.

---

### What Is Still Missing

1. **Part B — Refunds (not in the current backend yet):**
   When we added `src/modules/booking/*` for one-click Pay, we hadn't added the refund logic yet:
   - `src/modules/pricing/refund.ts` (`refundPerSeat`: 90% if `>= 72h`, 50% if `>= 24h`, else 0%; no service fee/VAT refund).
   - `POST /api/bookings/:bookingId/refund/preview`
   - `POST /api/bookings/:bookingId/refund` (partial or full seat cancellation, sets `taken = false, cancelled = true` so seats go back on sale, updates status to `REFUNDED` if 0 active seats remain, and publishes `publishSeatChange`).

2. **Checkpoint C2 — TC-11 hand calculation:**
   - We explained why float money is risky, but we haven't shown the hand rounding for **TC-11** yet because TC-11's inputs haven't been shared.

3. **DB Partial Unique Index check (verify it's applied in your Postgres migration):**
   - Make sure this SQL index is actually migrated in your database so Postgres enforces single-hold exclusivity at the DB level:
     ```sql
     CREATE UNIQUE INDEX "BookingSeat_active_seat_idx"
     ON "BookingSeat" ("seatId")
     WHERE "taken" = true;
     ```

4. **Two small edge-case tweaks in `HoldService` & `priceBooking`:**
   - In `hold.service.ts`: if a customer sends `> 6` seats _and_ includes a seat from another event, `sameEvent` currently throws `422` before collecting `maxSeats` / `lonelySeat` violations. Moving `sameEvent` into the `violations` array guarantees _all_ `422` violations always return together.
   - In `pricing.service.ts`: replace `a.seat.rowName.localeCompare(b.seat.rowName)` with deterministic ASCII comparison (`a < b ? -1 : a > b ? 1 : 0`) so tie-breaking never varies by OS locale.

5. **Payment Gateway & Webhooks** _(next phase after Part A & B)_:
   - `Payment` / `WebhookEvent` / `AMOUNT_MISMATCH` / `REFUND_REQUIRED`.

---

Want me to add the **Part B Refund endpoints + `refund.ts`** and those two small edge-case fixes right now (backend only)? And if you share **TC-11**, I can write out the Checkpoint C2 hand calculation too.

---

## You

1. complete the refund.

2. why did i ask that question?
   i have interview on this project. so there are many things i don't understand. for our favour, assume i don't understand a single thing. so i need to prepare about why do design the database like that way, then how each functionality like hold, event everything how they are working. i must have to complete those things.

3. no need to done checkpoint yet, after i understand about the system, design, architecture i have handle those

4. till now those UI we made, perfect for CUSTOMER. i want separate layout for organizer.
   I want a sidebar layout for organizer. in left side, menus will be shown like Dashboard, Event. In event page, show organizer own events, add option, update option etc currently no need design or functionality for report. we will handle it later after completing 1,2 and organizer UI

---

## AI Studio

Here is everything requested in three clear parts:

1. **Backend Refund System** (+ the 2 small fixes in `hold.service.ts` and `pricing.service.ts`)
2. **Organizer Sidebar Layout** (separate from Customer layout) + Customer Refund UI on `BookingsPage`
3. **Interview Preparation Guide** (Database design + how every feature works under the hood, explained from scratch)

---

## Part 1: Complete Refund Backend (+ Edge-Case Fixes)

### 1. `src/modules/pricing/refund.ts`

Pure integer-poisha refund calculation (`>= 72h` → 90%, `>= 24h` → 50%, otherwise 0%, half-up rounding, no fee/VAT refund):

```ts
export interface RefundTierInput {
  hours: number;
  percent: number;
}

const DEFAULT_REFUND_TIERS: RefundTierInput[] = [
  { hours: 72, percent: 90 },
  { hours: 24, percent: 50 },
];

function roundHalfUp(numerator: number, denominator: number): number {
  const quotient = Math.trunc(numerator / denominator);
  const remainder = numerator % denominator;
  return remainder * 2 >= denominator ? quotient + 1 : quotient;
}

export function refundPerSeat(
  netPoisha: number,
  startsAt: Date,
  at: Date,
  tiers: RefundTierInput[] = DEFAULT_REFUND_TIERS,
): number {
  if (netPoisha <= 0) return 0;

  const msUntilStart = startsAt.getTime() - at.getTime();
  const effectiveTiers = tiers.length > 0 ? tiers : DEFAULT_REFUND_TIERS;
  const sortedTiers = [...effectiveTiers].sort((a, b) => b.hours - a.hours);

  for (const tier of sortedTiers) {
    if (msUntilStart >= tier.hours * 3_600_000) {
      const basisPoints = Math.round(tier.percent * 100);
      return roundHalfUp(netPoisha * basisPoints, 10_000);
    }
  }

  return 0;
}
```

### 2. Small Fixes in `pricing.service.ts` & `hold.service.ts`

- In `src/modules/pricing/pricing.service.ts`, replace `localeCompare` in the largest-remainder sort with locale-independent comparison:
  ```ts
  const rowCmp =
    a.seat.rowName < b.seat.rowName
      ? -1
      : a.seat.rowName > b.seat.rowName
        ? 1
        : 0;
  ```
- In `src/modules/hold/hold.service.ts`, collect `sameEvent` into `violations` instead of throwing early so `sameEvent` + `maxSeats` + `duplicate` + `lonelySeat` all return together in one `422` response:

  ```ts
  const violations: HoldViolation[] = [];

  if (seats.length !== uniqueIds.length) {
    const foundSet = new Set(seats.map((s) => s.id));
    const invalid = uniqueIds.filter((sid) => !foundSet.has(sid));
    violations.push({
      rule: "sameEvent",
      seats: invalid,
      message: "All selected seats must belong to this event.",
    });
  }
  // (Keep active taken 409 check only on valid seats belonging to this event,
  // and run duplicate + maxSeats + lonelySeat checks into the same violations array.)
  ```

### 3. `src/modules/booking/booking.schema.ts`

```ts
import { z } from "zod";

export const createBookingSchema = z.object({
  holdId: z.string().min(1, "holdId is required"),
  couponCode: z.string().trim().min(1).optional(),
});

export const refundSeatsSchema = z.object({
  seatIds: z.array(z.string().min(1)).min(1, "Select at least one seat"),
});
```

### 4. `src/modules/booking/booking.service.ts` (add `refundPreview` & `refundConfirm`)

```ts
// Add imports at top:
import { refundPerSeat } from "../pricing/refund.js";

// Shared helper inside booking.service.ts:
async function computeRefundPreview(
  tx: Prisma.TransactionClient,
  customerId: string,
  bookingId: string,
  seatIds: string[],
  now: Date,
) {
  const uniqueSeatIds = [...new Set(seatIds)];
  if (uniqueSeatIds.length !== seatIds.length) {
    throw new HttpError(400, "Duplicate seatIds in refund request");
  }

  const booking = await tx.booking.findFirst({
    where: { id: bookingId, customerId },
    include: { event: true, seats: true },
  });

  if (!booking) throw new HttpError(404, "Booking not found");
  if (booking.status !== "PAID") {
    throw new HttpError(409, "Only paid bookings can be refunded");
  }

  const seatMap = new Map(booking.seats.map((s) => [s.seatId, s]));
  for (const seatId of uniqueSeatIds) {
    const bs = seatMap.get(seatId);
    if (!bs) {
      throw new HttpError(422, "Seat does not belong to this booking");
    }
    if (bs.cancelled) {
      throw new HttpError(409, "Seat cannot be refunded twice");
    }
  }

  const tiers = await tx.refundTier.findMany({
    where: { eventId: booking.eventId },
    orderBy: { hours: "desc" },
  });

  const seats = uniqueSeatIds.map((seatId) => {
    const bs = seatMap.get(seatId)!;
    const netPoisha = bs.netPoisha ?? 0;
    return {
      seatId,
      netPoisha,
      refundPoisha: refundPerSeat(
        netPoisha,
        booking.event.startsAt,
        now,
        tiers.map((t) => ({ hours: t.hours, percent: t.percent })),
      ),
    };
  });

  return {
    eventId: booking.eventId,
    bookingId,
    seatIds: seats.map((s) => s.seatId),
    refundPoisha: seats.reduce((sum, s) => sum + s.refundPoisha, 0),
    seats,
    totalSeatsInBooking: booking.seats.length,
  };
}

// Add inside BookingService:
  refundPreview: async (
    customerId: string,
    bookingId: string,
    seatIds: string[],
  ) => {
    const now = serverNow();
    const preview = await prisma.$transaction((tx) =>
      computeRefundPreview(tx, customerId, bookingId, seatIds, now),
    );
    return {
      bookingId: preview.bookingId,
      seatIds: preview.seatIds,
      refundPoisha: preview.refundPoisha,
      seats: preview.seats,
    };
  },

  refundConfirm: async (
    customerId: string,
    bookingId: string,
    seatIds: string[],
  ) => {
    const now = serverNow();

    const result = await prisma.$transaction(
      async (tx) => {
        await tx.$queryRaw(
          Prisma.sql`SELECT "id" FROM "Booking" WHERE "id" = ${bookingId} FOR UPDATE`,
        );

        const preview = await computeRefundPreview(
          tx,
          customerId,
          bookingId,
          seatIds,
          now,
        );

        for (const seat of preview.seats) {
          const updatedSeat = await tx.bookingSeat.updateMany({
            where: { bookingId, seatId: seat.seatId, cancelled: false },
            data: {
              cancelled: true,
              taken: false,
              refundedPoisha: seat.refundPoisha,
            },
          });
          if (updatedSeat.count !== 1) {
            throw new HttpError(409, "Seat cannot be refunded twice");
          }
        }

        const remainingActive = await tx.bookingSeat.count({
          where: { bookingId, cancelled: false },
        });
        const nextStatus = remainingActive === 0 ? "REFUNDED" : "PAID";

        await tx.booking.update({
          where: { id: bookingId },
          data: { status: nextStatus, updatedAt: now },
        });

        return {
          eventId: preview.eventId,
          bookingId: preview.bookingId,
          seatIds: preview.seatIds,
          refundPoisha: preview.refundPoisha,
          seats: preview.seats,
          status: nextStatus,
        };
      },
      { isolationLevel: "Serializable", maxWait: 5000, timeout: 10000 },
    );

    await publishSeatChange(result.eventId, {
      type: "refunded",
      bookingId: result.bookingId,
      seatIds: result.seatIds,
    });

    return {
      bookingId: result.bookingId,
      seatIds: result.seatIds,
      refundPoisha: result.refundPoisha,
      seats: result.seats,
      status: result.status,
    };
  },
```

### 5. `src/modules/booking/booking.controller.ts` & `src/modules/booking/booking.route.ts`

Add to `BookingController`:

```ts
  refundPreview: catchAsync(async (req: Request, res: Response) => {
    const { seatIds } = refundSeatsSchema.parse(req.body);
    const result = await BookingService.refundPreview(
      req.user!.id,
      req.params.bookingId as string,
      seatIds,
    );

    sendResponse(res, {
      statusCode: 200,
      message: "Refund preview calculated",
      data: result,
    });
  }),

  refundConfirm: catchAsync(async (req: Request, res: Response) => {
    const { seatIds } = refundSeatsSchema.parse(req.body);
    const result = await BookingService.refundConfirm(
      req.user!.id,
      req.params.bookingId as string,
      seatIds,
    );

    sendResponse(res, {
      statusCode: 200,
      message: "Refund processed successfully",
      data: result,
    });
  }),
```

Add routes to `src/modules/booking/booking.route.ts`:

```ts
bookingRoutes.post(
  "/:bookingId/refund/preview",
  auth("CUSTOMER"),
  BookingController.refundPreview,
);
bookingRoutes.post(
  "/:bookingId/refund",
  auth("CUSTOMER"),
  BookingController.refundConfirm,
);
```

---

## Part 2: Organizer Sidebar Layout + Customer Refund UI

### 1. `src/components/OrganizerLayout.tsx`

Dedicated left-sidebar layout for `ORGANIZER` (`Dashboard`, `Events`) matching your dark slate + violet theme:

```tsx
import { NavLink, Outlet, useNavigate } from "react-router-dom";
import useAuthStore from "../store/auth";

export function OrganizerLayout() {
  const { user, logout } = useAuthStore();
  const navigate = useNavigate();

  function handleLogout() {
    logout();
    navigate("/signin", { replace: true });
  }

  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    `flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition ${
      isActive
        ? "bg-violet-600 text-white"
        : "text-slate-300 hover:bg-white/5 hover:text-white"
    }`;

  return (
    <div className="flex min-h-screen flex-col bg-slate-950 text-white md:flex-row">
      <aside className="flex w-full shrink-0 flex-col justify-between border-b border-white/10 bg-slate-900/90 p-5 md:sticky md:top-0 md:h-screen md:w-64 md:border-r md:border-b-0">
        <div>
          <div className="flex items-center gap-3 px-1">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-violet-600 text-sm font-bold text-white">
              CS
            </span>
            <div>
              <span className="block text-sm font-bold tracking-wide text-white">
                Concert Seats
              </span>
              <span className="block text-[11px] font-medium tracking-[0.15em] text-violet-300 uppercase">
                Organizer
              </span>
            </div>
          </div>

          <nav className="mt-8 flex flex-row gap-2 md:flex-col">
            <NavLink to="/organizer/dashboard" className={navLinkClass}>
              Dashboard
            </NavLink>
            <NavLink to="/organizer/events" className={navLinkClass}>
              Events
            </NavLink>
          </nav>
        </div>

        <div className="mt-6 border-t border-white/10 pt-4">
          {user && (
            <div className="mb-3 px-1">
              <p className="truncate text-sm font-semibold text-white">
                {user.name}
              </p>
              <p className="truncate text-xs text-slate-400">{user.email}</p>
            </div>
          )}
          <button
            type="button"
            onClick={handleLogout}
            className="w-full cursor-pointer rounded-xl border border-white/10 px-3.5 py-2 text-left text-sm font-medium text-slate-300 transition hover:border-white/20 hover:text-white"
          >
            Sign out
          </button>
        </div>
      </aside>

      <div className="min-w-0 flex-1">
        <Outlet />
      </div>
    </div>
  );
}
```

### 2. `src/pages/organizer/OrganizerDashboardPage.tsx`

Simple overview dashboard (no reports yet):

```tsx
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../../api/api";
import useAuthStore from "../../store/auth";
import type { EventSummary } from "../../types/event";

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
```

### 3. `src/pages/organizer/OrganizerEventsPage.tsx`

Shows only the organizer's own events with **Create**, **View Layout**, and **Edit** options:

```tsx
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../../api/api";
import type { EventSummary } from "../../types/event";
import { formatDateTime, formatPoisha } from "../../utils/format";

export function OrganizerEventsPage() {
  const [events, setEvents] = useState<EventSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setError("");
      try {
        const res = await api.get("/events");
        const list = (res.data.data ?? res.data) as EventSummary[];
        if (active) setEvents(Array.isArray(list) ? list : []);
      } catch (err: unknown) {
        if (!active) return;
        const data = (
          err as { response?: { data?: { error?: string; message?: string } } }
        ).response?.data;
        setError(data?.error ?? data?.message ?? "Failed to load events.");
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, []);

  return (
    <main className="mx-auto max-w-5xl px-4 py-8 sm:px-8">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-semibold tracking-[0.2em] text-violet-300 uppercase">
            Events
          </p>
          <h1 className="mt-2 text-3xl font-bold text-white">Your Events</h1>
          <p className="mt-1 text-sm text-slate-400">
            Create new events or update your existing seating layouts.
          </p>
        </div>

        <Link
          to="/organizer/events/new"
          className="inline-flex items-center justify-center rounded-xl bg-violet-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-violet-700"
        >
          + Create Event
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
        <div className="mt-8 grid gap-5 sm:grid-cols-2">
          {[1, 2].map((n) => (
            <div
              key={n}
              className="h-52 animate-pulse rounded-3xl border border-white/10 bg-slate-900/60"
            />
          ))}
        </div>
      ) : events.length === 0 ? (
        <section className="mt-8 rounded-3xl border border-white/10 bg-slate-900/90 p-10 text-center">
          <h2 className="text-xl font-semibold text-white">No events yet</h2>
          <p className="mt-2 text-sm text-slate-400">
            Create your first concert event to start selling seats.
          </p>
          <Link
            to="/organizer/events/new"
            className="mt-6 inline-block rounded-xl bg-violet-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-violet-700"
          >
            Create Event
          </Link>
        </section>
      ) : (
        <div className="mt-8 grid gap-5 sm:grid-cols-2">
          {events.map((ev) => {
            const totalSeats =
              ev.sections?.reduce(
                (acc, sec) =>
                  acc + sec.rows.reduce((rAcc, r) => rAcc + r._count.seats, 0),
                0,
              ) ?? 0;

            return (
              <article
                key={ev.id}
                className="flex flex-col justify-between rounded-3xl border border-white/10 bg-slate-900/90 p-6"
              >
                <div>
                  <span className="rounded-lg bg-violet-500/15 px-2.5 py-1 text-xs font-semibold text-violet-300">
                    {formatDateTime(ev.startsAt)}
                  </span>
                  <h2 className="mt-3 text-xl font-bold text-white">
                    {ev.name}
                  </h2>
                  <p className="mt-1 text-xs text-slate-400">
                    {totalSeats} seats · {ev.holdMinutes}m hold · max{" "}
                    {ev.maxSeats}/order
                  </p>

                  {ev.sections && ev.sections.length > 0 && (
                    <div className="mt-4 flex flex-wrap gap-1.5">
                      {ev.sections.map((sec) => (
                        <span
                          key={sec.id}
                          className="rounded-lg border border-white/10 bg-slate-950 px-2.5 py-1 text-xs text-slate-300"
                        >
                          {sec.name} · {formatPoisha(sec.pricePoisha)}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div className="mt-6 flex items-center gap-3">
                  <Link
                    to={`/organizer/events/${ev.id}`}
                    className="flex-1 rounded-xl border border-slate-600 px-4 py-2.5 text-center text-sm font-semibold text-slate-200 transition hover:border-violet-400 hover:text-white"
                  >
                    View
                  </Link>
                  <Link
                    to={`/organizer/events/${ev.id}/edit`}
                    className="flex-1 rounded-xl bg-violet-600 px-4 py-2.5 text-center text-sm font-semibold text-white transition hover:bg-violet-700"
                  >
                    Update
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
```

### 4. Routing Updates (`src/App.tsx`, `EventFormPage.tsx`, `EventDetailPage.tsx`)

Update `EventFormPage.tsx` & `EventDetailPage.tsx` back/redirect links to use `/organizer/events` when `user?.role === "ORGANIZER"`, and separate customer vs organizer layouts in `src/App.tsx`:

```tsx
import {
  BrowserRouter,
  Navigate,
  Outlet,
  Route,
  Routes,
} from "react-router-dom";
import useAuthStore from "./store/auth";
import { Navbar } from "./components/Navbar";
import { OrganizerLayout } from "./components/OrganizerLayout";
import { ProtectedRoute } from "./components/ProtectedRoute";
import { SignInPage } from "./pages/SignInPage";
import { EventsPage } from "./pages/EventsPage";
import { EventDetailPage } from "./pages/EventDetailPage";
import { EventFormPage } from "./pages/EventFormPage";
import { BookingsPage } from "./pages/BookingsPage";
import { OrganizerDashboardPage } from "./pages/organizer/OrganizerDashboardPage";
import { OrganizerEventsPage } from "./pages/organizer/OrganizerEventsPage";

function CustomerLayout() {
  const user = useAuthStore((s) => s.user);
  if (user?.role === "ORGANIZER") {
    return <Navigate to="/organizer/events" replace />;
  }
  return (
    <div className="min-h-screen bg-slate-950 text-white">
      <Navbar />
      <Outlet />
    </div>
  );
}

function AuthLayout() {
  return (
    <div className="min-h-screen bg-slate-950 text-white">
      <Navbar />
      <SignInPage />
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/signin" element={<AuthLayout />} />

        {/* Customer Routes (Top Navbar) */}
        <Route element={<CustomerLayout />}>
          <Route
            path="/events"
            element={
              <ProtectedRoute allowedRoles={["CUSTOMER"]}>
                <EventsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/events/:id"
            element={
              <ProtectedRoute allowedRoles={["CUSTOMER"]}>
                <EventDetailPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/bookings"
            element={
              <ProtectedRoute allowedRoles={["CUSTOMER"]}>
                <BookingsPage />
              </ProtectedRoute>
            }
          />
        </Route>

        {/* Organizer Routes (Left Sidebar Layout) */}
        <Route
          path="/organizer"
          element={
            <ProtectedRoute allowedRoles={["ORGANIZER"]}>
              <OrganizerLayout />
            </ProtectedRoute>
          }
        >
          <Route
            index
            element={<Navigate to="/organizer/dashboard" replace />}
          />
          <Route path="dashboard" element={<OrganizerDashboardPage />} />
          <Route path="events" element={<OrganizerEventsPage />} />
          <Route path="events/new" element={<EventFormPage />} />
          <Route path="events/:id" element={<EventDetailPage />} />
          <Route path="events/:id/edit" element={<EventFormPage />} />
        </Route>

        <Route path="*" element={<Navigate to="/events" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
```

### 5. Customer Refund UI inside `src/pages/BookingsPage.tsx`

Add seat checkboxes + **Preview Refund** + **Confirm Refund** on each `PAID` booking in `BookingsPage.tsx`:

```tsx
// Add state inside BookingsPage:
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
    setRefundPreview(res.data.data ?? res.data);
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
    setRefundPreview(null);
    setSelectedRefundSeats((prev) => ({ ...prev, [bookingId]: [] }));
    const res = await api.get("/bookings");
    setBookings((res.data.data ?? res.data) as BookingRecord[]);
  } catch (err: unknown) {
    const data = (
      err as { response?: { data?: { error?: string; message?: string } } }
    ).response?.data;
    setError(data?.error ?? data?.message ?? "Could not process refund.");
  } finally {
    setRefundLoading(false);
  }
}
```

_(In the booking card, render a checkbox on each non-cancelled seat when `booking.status === "PAID"`, show a `Cancelled · Refunded ৳...` badge when `bs.cancelled` is `true`, and show `Preview Refund` / `Confirm Refund` buttons when seats are checked.)_

---

## Part 3: Interview Preparation Guide (From Zero)

Think of this system like a **real box office** where thousands of people try to grab the best seats at the exact same second, and money must never be off by even 1 poisha.

---

### 1. Why the Database Is Designed This Way

#### A. Venue Hierarchy: `Event → Section → Row → Seat`

Instead of storing every seat with repeated strings like `"VIP"` and `pricePoisha: 350000` on every single seat row, we normalize into 4 levels:

- **`Event`**: Concert name, start time (`startsAt`), how long a hold lasts (`holdMinutes = 8`), max seats per order (`maxSeats = 6`), and which `ORGANIZER` owns it (`organizerId`).
- **`Section`**: Pricing tier (`VIP`, `GOLD`, `SILVER`) and `pricePoisha`. `@@unique([eventId, name])` stops one event from having two `"VIP"` sections.
- **`Row`**: Physical row (`A`, `B`, `C`) inside a section. `@@unique([sectionId, name])` stops duplicate row names in a section (and our validation enforces unique row names across the whole event).
- **`Seat`**: Individual seat (`number`: 1, 2, 3...) inside a row. Notice `Seat` also stores `eventId` directly (even though you _could_ reach `eventId` via `row → section → event`).
  - **Interview answer for why `eventId` is on `Seat`:** Performance and locking. During a hold, we need to lock and query _all_ seats of an event in one fast `WHERE eventId = ...` query (`@@index([eventId])`) without joining 3 tables.

#### B. Why `Booking` and `BookingSeat` Are Separate (and Hold = `Booking` with `status: HELD`)

- A **`Booking`** is the order header (who is buying, for which event, current state `BookingStatus`, hold expiration time, `idempotencyKey`, and the frozen price totals: `grossPoisha`, `earlyBirdPoisha`, `discountPoisha`, `feePoisha`, `vatPoisha`, `payablePoisha`).
- **`BookingSeat`** is the join table connecting a `Booking` to each individual `Seat` in that order.
  - **Why not put `status` or `bookingId` directly on `Seat`?**
    Because **one seat has a history over time**! Customer A might hold Seat A1 and let it expire (`EXPIRED`). Customer B might buy Seat A1 and later refund it (`cancelled: true, taken: false`). Customer C can then buy Seat A1 again! If `Seat` only had one `bookingId` column, you would overwrite old bookings and lose financial/audit history.
- **Why `taken` Boolean + Partial Unique Index (`BookingSeat_active_seat_idx`)?**
  - Look at the rule: a seat can appear in `BookingSeat` **many times** if past holds expired or were refunded (`taken = false`), **but at most ONCE** with `taken = true`!
  - A normal `@unique` on `seatId` would break re-selling expired or refunded seats.
  - A **PostgreSQL partial unique index**:
    ```sql
    CREATE UNIQUE INDEX "BookingSeat_active_seat_idx" ON "BookingSeat" ("seatId") WHERE "taken" = true;
    ```
    tells PostgreSQL: _"Allow unlimited rows for the same `seatId` when `taken = false`, but strictly forbid two rows for the same `seatId` with `taken = true`."_
  - **Why interviewers love this:** Even if two users click Hold at the exact same microsecond on two different backend servers, PostgreSQL itself rejects the second insert (`P2002`). JavaScript `if (seatTaken)` checks alone are never safe under concurrency.

#### C. Why `Ticket` Is Linked to `BookingSeat` (not `Booking`)

- A booking can have 4 seats, and the customer is allowed to **partially refund 1 seat** while keeping the other 3. Linking `Ticket` to `BookingSeat` (`bookingSeatId @unique`) gives each seat its own ticket code (`TKT-...`) and lets us track per-seat `netPoisha`, `cancelled`, and `refundedPoisha`.

#### D. Why All Money Is Stored as Integer `Poisha` (`Int`)

- `1 BDT = 100 poisha` (`৳3,500` = `350000` poisha).
- Floating-point numbers (`0.1 + 0.2 = 0.30000000000000004`) drift across discounts, fees, VAT, and per-seat splits. Storing integers means exact arithmetic with zero rounding drift.

---

### 2. How Each Feature Works Step-by-Step

#### Feature 1: Events (Create & Update)

- **Create:** Organizer submits event metadata + nested `sections → rows → seat count`. Inside a single database transaction (`prisma.$transaction`), we create the `Event`, `Section`s, `Row`s, and bulk-insert `Seat`s (`createMany` for speed). If any step fails, the whole event rolls back.
- **Update:**
  - If the organizer only edits name/time/`holdMinutes`/`maxSeats` (layout unchanged), we leave `Section`/`Row`/`Seat` untouched so existing Seat IDs and bookings stay intact.
  - If the layout changes: we expire stale holds, verify no active `HELD` or `PAID`/`REFUNDED` bookings exist (`409` if they do), delete stale `BookingSeat` rows from old `EXPIRED`/`CANCELLED` holds, and rebuild the seating tree.

#### Feature 2: Seat Holds (`POST /api/holds`) — Concurrency, Rules, Expiry, Idempotency

When a customer clicks **Hold Selected Seats**:

1. **Idempotency-Key (`Idempotency-Key` header):**
   - The frontend generates a UUID for that selection and sends it in the `Idempotency-Key` header.
   - `Booking` has `@@unique([customerId, idempotencyKey])`.
   - If the user double-clicks or a network timeout causes a retry with the same key and same seats, the server finds the existing `Booking` and returns the exact same `holdId` and `expiresAt` instead of failing or creating a second hold. If they reuse that key with _different_ seats, it rejects with `422`.
2. **Database Locking (`SELECT ... FOR UPDATE` + `Serializable`):**
   - Just a unique index prevents double-booking the _same_ seat, **but** what if User 1 selects Seat A2 and User 2 selects Seat A3 at the exact same millisecond? Neither conflicts on the same `seatId`, yet together they could violate **no lonely seat** (leaving Seat A1 stranded)!
   - That is why we run inside `isolationLevel: "Serializable"` AND execute `SELECT "id" FROM "Seat" WHERE "eventId" = $1 ORDER BY "id" FOR UPDATE`. Locking in deterministic `ORDER BY "id"` order prevents deadlocks, and forces concurrent hold requests for the same event to execute safely one after another.
3. **Lazy Expiration (No Background Worker Needed):**
   - Right inside the transaction (and on `GET /events/:id/seats`, `GET /holds/current`, `DELETE /holds/:id`, `POST /bookings`), we run `expireStaleHolds`: any `HELD` booking with `holdExpiresAt <= now` is marked `EXPIRED` and its `BookingSeat.taken` is set to `false`.
   - Result: The millisecond an 8-minute hold expires, those seats are immediately free for the next customer even if background workers are stopped.
4. **409 Taken Check:**
   - Check if any requested seat has `taken = true`. If so, immediately return `409 Conflict` listing the exact taken `seatId`s.
5. **Lonely Seat Algorithm & Aggregated 422 Violations:**
   - For every row in the event, we check each seat that would remain **free after** the customer's selection:
     - Was it _already_ lonely before this selection (both left and right neighbors were wall/taken)? If yes, skip it—existing lonely seats are allowed.
     - Would both its left neighbor and right neighbor be wall/taken/**in the current selection**? If yes, add it to `newLonelySeats`.
   - We collect **all** rule failures (`sameEvent`, `duplicate`, `maxSeats`, `lonelySeat`) into one `violations` array and throw a single `422` response so the user sees every issue at once.

#### Feature 3: Realtime Updates (Redis Pub/Sub + SSE)

- Why **SSE (Server-Sent Events)** instead of polling every 2 seconds? Polling wastes server/DB queries; SSE keeps one lightweight HTTP stream open (`GET /api/events/:id/stream`) and pushes updates only when something actually changes.
- Why **Redis Pub/Sub**? If you run 2 or 3 Node.js backend instances behind a load balancer, Customer A might connect to Server 1 while Customer B's hold hits Server 2. Server 2 publishes `{ type: "held", seatIds }` to Redis channel `event:<id>`, and Redis broadcasts it to Server 1's SSE subscriber so Customer A's screen updates instantly.

#### Feature 4: Pricing Engine (`priceBooking`)

- `priceBooking` is a **pure function** (no DB queries, no `new Date()` inside—it takes `at = holdCreatedAt` so the price is locked at hold creation time and cannot shift if a promotion expires while the customer is typing their card).
- Exact order:
  1. `Gross` = sum of section prices.
  2. `P1 Early Bird` (per seat) = 12% off each `GOLD` / `SILVER` seat if `at < 2027-01-01 00:00 +06:00` (half-up to nearest poisha). `Subtotal = Gross - Early Bird`.
  3. `Booking Discount`: compare `P2` (8% of Subtotal if `>= 4` seats) vs `P3` (`STAGE15`: 15% of Subtotal capped at `600 BDT` if Subtotal `>= 5,000 BDT` and `at < 2027-01-10 00:00 +06:00`). Pick larger; on tie pick `P2`.
  4. `Service Fee` = 2.5% of `(Subtotal - Discount)`, clamped between `40 BDT` and `150 BDT`.
  5. `VAT` = 5% of `(Subtotal - Discount + Service Fee)`.
  6. `Payable` = `(Subtotal - Discount + Service Fee + VAT)` rounded half-up **only at this final step** to whole `BDT` (`100 poisha`).
- **Largest-Remainder Seat Split (Hamilton Method):**
  - Why not round each seat's discount share normally? Rounding 3 seats' shares up or down independently could make `sum(netPoisha)` differ from `Subtotal - Discount` by 1–2 poisha.
  - Instead: give every seat `floor(discount * seatAfterEB / subtotal)`, then count the leftover poisha (`discount - sum(floors)`) and give `+1` discount poisha to the seats with the largest fractional remainders (tie-breaker: earlier `rowName`, then smaller seat `number`). Mathematically, `sum(netPoisha)` is guaranteed to equal `Subtotal - Discount`.

#### Feature 5: One-Click Pay (`HELD` → `PAID`) & Refunds

- **Pay (`POST /api/bookings`):**
  - Locks the booking row (`FOR UPDATE`), checks it is still `HELD` and `holdExpiresAt > now`, computes/confirms pricing, atomically updates `status: "PAID"`, writes `netPoisha` on each `BookingSeat`, and creates a unique `Ticket` code per seat.
- **Refund (`POST /api/bookings/:bookingId/refund/preview` & `/refund`):**
  - Only `PAID` bookings can be refunded, and each seat can only be refunded once (`cancelled: false`).
  - Refund per seat depends on `event.startsAt - now`: `>= 72h` → 90% of `netPoisha`; `>= 24h` → 50%; `< 24h` → 0%. Service fee & VAT are never refunded.
  - Sets `BookingSeat` to `cancelled: true, taken: false` (so the partial unique index frees the seat to go back on sale immediately!).
  - If all seats in the booking are now cancelled, `Booking.status` becomes `REFUNDED`; if some remain active, `Booking.status` stays `PAID`. Publishes a Redis `refunded` event so the seat map updates live.

---

### Quick Interview Cheat-Sheet (Short Answers)

- **"How do you prevent double booking?"** → `Serializable` transaction + `SELECT ... FOR UPDATE` on event seats + PostgreSQL partial unique index `WHERE taken = true`.
- **"Why a partial unique index instead of `@unique`?"** → Expired and refunded seats must remain in `BookingSeat` for audit/history (`taken = false`) while still letting new customers buy that seat.
- **"How do you guarantee instant expiry without a cron job?"** → Lazy expiration (`holdExpiresAt <= now`) runs inside the DB transaction on every seat read, hold, and pay request.
- **"How do you avoid float rounding bugs?"** → Integer poisha everywhere, basis points (`250 / 10000`) for percentages, integer half-up division, and largest-remainder distribution for per-seat net prices.

Let me know once you've reviewed the refund endpoints, organizer sidebar UI, and this guide—then we can move to **Payment Gateway + Webhooks** or **Organizer Reports**!

---

## You

async function createHoldAttempt(
userId: string,
eventId: string,
seatIds: string[],
idempotencyKey: string,
) {
let expiredByEvent = new Map<string, string[]>();
let createdHold: ReturnType<typeof holdBody> | null = null;

try {
await prisma.$transaction(
async (tx) => {
const now = new Date();

        await tx.$queryRaw(
          Prisma.sql`SELECT "id" FROM "Seat" WHERE "eventId" = ${eventId} ORDER BY "id" FOR UPDATE`,
        );

        expiredByEvent = await expireStaleHolds(tx, now, eventId);

        const existing = await tx.booking.findFirst({
          where: { customerId: userId, idempotencyKey },
          include: bookingWithSeatsInclude,
        });
        if (existing) {
          const existingIds = existing.seats.map((s) => s.seatId).sort();
          const requestedIds = [...seatIds].sort();
          if (
            existing.eventId !== eventId ||
            JSON.stringify(existingIds) !== JSON.stringify(requestedIds)
          ) {
            throw new HttpError(
              422,
              "Idempotency key reused with a different selection",
            );
          }

          const { pricing } = await computePricingForBooking(
            tx,
            existing,
            existing.holdCreatedAt ?? now,
            existing.couponCode ?? undefined,
          );

          createdHold = holdBody(
            existing.id,
            existing.eventId,
            existing.holdExpiresAt!,
            existing.seats.map((s) => s.seatId),
            now,
            pricing,
            existing.couponCode,
          );
          return;
        }

        const event = await tx.event.findUnique({ where: { id: eventId } });
        if (!event) throw new HttpError(404, "Event not found");

        const uniqueIds = [...new Set(seatIds)];

        const seats = await tx.seat.findMany({
          where: { id: { in: uniqueIds }, eventId },
          select: { id: true, rowId: true, number: true },
        });
        if (seats.length !== uniqueIds.length) {
          const foundSet = new Set(seats.map((s) => s.id));
          const invalid = uniqueIds.filter((id) => !foundSet.has(id));
          throw new HttpError(422, "All seats must belong to the event", [
            {
              rule: "sameEvent",
              seats: invalid,
              message: "All selected seats must belong to this event.",
            },
          ]);
        }

        const active = await tx.bookingSeat.findMany({
          where: { seatId: { in: uniqueIds }, taken: true },
          select: { seatId: true },
        });
        if (active.length > 0) {
          const taken = [...new Set(active.map((s) => s.seatId))].sort();
          throw new HttpError(
            409,
            "Seats already taken",
            taken.map((seatId) => ({
              rule: "taken",
              seats: [seatId],
              message: `${seatId} is already taken.`,
            })),
          );
        }

        const violations: HoldViolation[] = [];

        if (seats.length !== uniqueIds.length) {

const foundSet = new Set(seats.map((s) => s.id));
const invalid = uniqueIds.filter((sid) => !foundSet.has(sid));
violations.push({
rule: "sameEvent",
seats: invalid,
message: "All selected seats must belong to this event.",
});
}

        if (uniqueIds.length !== seatIds.length) {
          violations.push({
            rule: "duplicate",
            seats: uniqueIds,
            message: "A seat cannot be selected twice.",
          });
        }

        if (seatIds.length > event.maxSeats) {
          violations.push({
            rule: "maxSeats",
            seats: seatIds,
            message: `Maximum ${event.maxSeats} seats per booking.`,
          });
        }

        const allSeats = await tx.$queryRaw<SeatGeometry[]>(Prisma.sql`
          SELECT "id", "rowId", "number"
          FROM "Seat"
          WHERE "eventId" = ${eventId}
          ORDER BY "rowId", "number"
        `);

        const takenRows = await tx.bookingSeat.findMany({
          where: { taken: true, booking: { eventId } },
          select: { seatId: true },
        });
        const takenSet = new Set(takenRows.map((s) => s.seatId));
        const selectionSet = new Set(uniqueIds);

        const seatsByRow = new Map<string, SeatGeometry[]>();
        for (const s of allSeats) {
          const list = seatsByRow.get(s.rowId) ?? [];
          list.push(s);
          seatsByRow.set(s.rowId, list);
        }

        const newLonelySeats: string[] = [];
        for (const rowSeats of seatsByRow.values()) {
          for (let i = 0; i < rowSeats.length; i++) {
            const seat = rowSeats[i];
            if (takenSet.has(seat.id) || selectionSet.has(seat.id)) continue;

            const left = i > 0 ? rowSeats[i - 1] : undefined;
            const right = i < rowSeats.length - 1 ? rowSeats[i + 1] : undefined;

            const wasLonelyBefore =
              (!left || takenSet.has(left.id)) &&
              (!right || takenSet.has(right.id));
            if (wasLonelyBefore) continue;

            const leftTakenAfter =
              !left || takenSet.has(left.id) || selectionSet.has(left.id);
            const rightTakenAfter =
              !right || takenSet.has(right.id) || selectionSet.has(right.id);

            if (leftTakenAfter && rightTakenAfter) {
              newLonelySeats.push(seat.id);
            }
          }
        }

        if (newLonelySeats.length > 0) {
          violations.push({
            rule: "lonelySeat",
            seats: newLonelySeats,
            message: `${newLonelySeats.join(", ")} would become a new lonely seat.`,
          });
        }

        if (violations.length > 0) {
          throw new HttpError(
            422,
            "Seat selection violates booking rules",
            violations,
          );
        }

        const holdExpiresAt = new Date(
          now.getTime() + event.holdMinutes * 60 * 1000,
        );

        const created = await tx.booking.create({
          data: {
            eventId,
            customerId: userId,
            status: "HELD",
            holdCreatedAt: now,
            holdExpiresAt,
            idempotencyKey,
            seats: {
              create: uniqueIds.map((seatId) => ({ seatId, taken: true })),
            },
          },
          include: bookingWithSeatsInclude,
        });

        const { pricing } = await computePricingForBooking(tx, created, now);
        await persistHoldPricing(tx, created, pricing, null);

        createdHold = holdBody(
          created.id,
          eventId,
          holdExpiresAt,
          uniqueIds,
          now,
          pricing,
          null,
        );
      },
      { isolationLevel: "Serializable", maxWait: 5000, timeout: 10000 },
    );

} catch (err: unknown) {
const code = (err as { code?: string }).code;
if (code === "P2002") {
const taken = await prisma.bookingSeat.findMany({
where: { seatId: { in: seatIds }, taken: true },
select: { seatId: true },
});
const takenIds = [...new Set(taken.map((s) => s.seatId))].sort();
throw new HttpError(
409,
"Seats already taken",
takenIds.map((seatId) => ({
rule: "taken",
seats: [seatId],
message: `${seatId} is already taken.`,
})),
);
}
throw err;
}

await publishExpiredMap(expiredByEvent);
if (createdHold) {
await publishSeatChange(eventId, {
type: "held",
seatIds: (createdHold as ReturnType<typeof holdBody>).seatIds,
});
}

return createdHold!;
}

---

## AI Studio

Good catch—you still had the old early `throw new HttpError(422, ...)` right above `violations.push(...)`, which made the second `sameEvent` check unreachable.

Also, checking `taken: true` only against `validSeatIds` (the seats that actually belong to `eventId`) ensures a seat from another event triggers `422 sameEvent` instead of accidentally being flagged as `409 taken`.

Here is the clean, corrected `createHoldAttempt`:

```ts
async function createHoldAttempt(
  userId: string,
  eventId: string,
  seatIds: string[],
  idempotencyKey: string,
) {
  let expiredByEvent = new Map<string, string[]>();
  let createdHold: ReturnType<typeof holdBody> | null = null;

  try {
    await prisma.$transaction(
      async (tx) => {
        const now = serverNow();

        await tx.$queryRaw(
          Prisma.sql`SELECT "id" FROM "Seat" WHERE "eventId" = ${eventId} ORDER BY "id" FOR UPDATE`,
        );

        expiredByEvent = await expireStaleHolds(tx, now, eventId);

        const existing = await tx.booking.findFirst({
          where: { customerId: userId, idempotencyKey },
          include: bookingWithSeatsInclude,
        });
        if (existing) {
          const existingIds = existing.seats.map((s) => s.seatId).sort();
          const requestedIds = [...seatIds].sort();
          if (
            existing.eventId !== eventId ||
            JSON.stringify(existingIds) !== JSON.stringify(requestedIds)
          ) {
            throw new HttpError(
              422,
              "Idempotency key reused with a different selection",
            );
          }

          const { pricing } = await computePricingForBooking(
            tx,
            existing,
            existing.holdCreatedAt ?? now,
            existing.couponCode ?? undefined,
          );

          createdHold = holdBody(
            existing.id,
            existing.eventId,
            existing.holdExpiresAt!,
            existing.seats.map((s) => s.seatId),
            now,
            pricing,
            existing.couponCode,
          );
          return;
        }

        const event = await tx.event.findUnique({ where: { id: eventId } });
        if (!event) throw new HttpError(404, "Event not found");

        const uniqueIds = [...new Set(seatIds)];

        const seats = await tx.seat.findMany({
          where: { id: { in: uniqueIds }, eventId },
          select: { id: true, rowId: true, number: true },
        });
        const validSeatIds = seats.map((s) => s.id);

        // 409 check on seats that belong to this event
        if (validSeatIds.length > 0) {
          const active = await tx.bookingSeat.findMany({
            where: { seatId: { in: validSeatIds }, taken: true },
            select: { seatId: true },
          });
          if (active.length > 0) {
            const taken = [...new Set(active.map((s) => s.seatId))].sort();
            throw new HttpError(
              409,
              "Seats already taken",
              taken.map((seatId) => ({
                rule: "taken",
                seats: [seatId],
                message: `${seatId} is already taken.`,
              })),
            );
          }
        }

        // Collect all 422 rule violations together
        const violations: HoldViolation[] = [];

        if (seats.length !== uniqueIds.length) {
          const foundSet = new Set(validSeatIds);
          const invalid = uniqueIds.filter((sid) => !foundSet.has(sid));
          violations.push({
            rule: "sameEvent",
            seats: invalid,
            message: "All selected seats must belong to this event.",
          });
        }

        if (uniqueIds.length !== seatIds.length) {
          violations.push({
            rule: "duplicate",
            seats: uniqueIds,
            message: "A seat cannot be selected twice.",
          });
        }

        if (seatIds.length > event.maxSeats) {
          violations.push({
            rule: "maxSeats",
            seats: seatIds,
            message: `Maximum ${event.maxSeats} seats per booking.`,
          });
        }

        const allSeats = await tx.$queryRaw<SeatGeometry[]>(Prisma.sql`
          SELECT "id", "rowId", "number"
          FROM "Seat"
          WHERE "eventId" = ${eventId}
          ORDER BY "rowId", "number"
        `);

        const takenRows = await tx.bookingSeat.findMany({
          where: { taken: true, booking: { eventId } },
          select: { seatId: true },
        });
        const takenSet = new Set(takenRows.map((s) => s.seatId));
        const selectionSet = new Set(validSeatIds);

        const seatsByRow = new Map<string, SeatGeometry[]>();
        for (const s of allSeats) {
          const list = seatsByRow.get(s.rowId) ?? [];
          list.push(s);
          seatsByRow.set(s.rowId, list);
        }

        const newLonelySeats: string[] = [];
        for (const rowSeats of seatsByRow.values()) {
          for (let i = 0; i < rowSeats.length; i++) {
            const seat = rowSeats[i];
            if (takenSet.has(seat.id) || selectionSet.has(seat.id)) continue;

            const left = i > 0 ? rowSeats[i - 1] : undefined;
            const right = i < rowSeats.length - 1 ? rowSeats[i + 1] : undefined;

            const wasLonelyBefore =
              (!left || takenSet.has(left.id)) &&
              (!right || takenSet.has(right.id));
            if (wasLonelyBefore) continue;

            const leftTakenAfter =
              !left || takenSet.has(left.id) || selectionSet.has(left.id);
            const rightTakenAfter =
              !right || takenSet.has(right.id) || selectionSet.has(right.id);

            if (leftTakenAfter && rightTakenAfter) {
              newLonelySeats.push(seat.id);
            }
          }
        }

        if (newLonelySeats.length > 0) {
          violations.push({
            rule: "lonelySeat",
            seats: newLonelySeats,
            message: `${newLonelySeats.join(", ")} would become a new lonely seat.`,
          });
        }

        if (violations.length > 0) {
          throw new HttpError(
            422,
            "Seat selection violates booking rules",
            violations,
          );
        }

        const holdExpiresAt = new Date(
          now.getTime() + event.holdMinutes * 60 * 1000,
        );

        const created = await tx.booking.create({
          data: {
            eventId,
            customerId: userId,
            status: "HELD",
            holdCreatedAt: now,
            holdExpiresAt,
            idempotencyKey,
            seats: {
              create: uniqueIds.map((seatId) => ({ seatId, taken: true })),
            },
          },
          include: bookingWithSeatsInclude,
        });

        const { pricing } = await computePricingForBooking(tx, created, now);
        await persistHoldPricing(tx, created, pricing, null);

        createdHold = holdBody(
          created.id,
          eventId,
          holdExpiresAt,
          uniqueIds,
          now,
          pricing,
          null,
        );
      },
      { isolationLevel: "Serializable", maxWait: 5000, timeout: 10000 },
    );
  } catch (err: unknown) {
    const code = (err as { code?: string }).code;
    if (code === "P2002") {
      const taken = await prisma.bookingSeat.findMany({
        where: { seatId: { in: seatIds }, taken: true },
        select: { seatId: true },
      });
      const takenIds = [...new Set(taken.map((s) => s.seatId))].sort();
      throw new HttpError(
        409,
        "Seats already taken",
        takenIds.map((seatId) => ({
          rule: "taken",
          seats: [seatId],
          message: `${seatId} is already taken.`,
        })),
      );
    }
    throw err;
  }

  await publishExpiredMap(expiredByEvent);
  if (createdHold) {
    await publishSeatChange(eventId, {
      type: "held",
      seatIds: (createdHold as ReturnType<typeof holdBody>).seatIds,
    });
  }

  return createdHold!;
}
```

---

## You

i didn't connect to drive, so if i close this tab i will lost this session. what should I do now? how to persist our this session?

---

## AI Studio

**Do Step 1 (Local Backup) first** before clicking anything that might reload or redirect this tab:

### Step 1: Save a Local Handoff File (Zero Risk)

Copy the summary below into a file named `PROJECT_CONTEXT.md` inside your project folder (so even if this tab closes, pasting it into any new chat restores 100% of our context immediately).

```markdown
# Concert Seats — Project Context & Progress

## Stack

- Backend: Node.js, Express, TypeScript, Prisma (PostgreSQL), Redis (ioredis), Zod, JWT
- Frontend: React, Vite, TypeScript, Tailwind CSS (dark slate-950/slate-900 + violet-600), Axios, Zustand, React Router
- Money unit: Integer poisha (1 BDT = 100 poisha)

## Completed Backend Modules

1. **Auth & Middleware**: `auth("CUSTOMER" | "ORGANIZER")`, `HttpError(status, message, details)`, `catchAsync`, `sendResponse`.
2. **Events (`src/modules/event/*`)**:
   - `POST /api/events` & `PATCH/PUT /api/events/:id` (nested Section -> Row -> Seat creation; validates unique section names & unique row names across the entire event).
   - `updateEvent` skips layout rebuild if layout is unchanged; cleans up stale `EXPIRED`/`CANCELLED` `BookingSeat` rows before replacing layout; blocks with `409` if active `HELD` or `PAID`/`REFUNDED` bookings exist.
   - `GET /api/events/:id/seats` (lazily expires stale holds + returns seat availability) & `GET /api/events/:id/stream` (Redis Pub/Sub SSE).
3. **Seat Holds (`src/modules/hold/*`)**:
   - `POST /api/holds` with `Idempotency-Key`, rate limiter, `Serializable` transaction + `SELECT ... FOR UPDATE` + retry (`P2034`/`P2028`) + PostgreSQL partial unique index (`BookingSeat_active_seat_idx` on `seatId WHERE taken = true`).
   - Lazy expiry (`expireStaleHolds`), `409` listing exact taken `seatId`s, aggregated `422` violations (`sameEvent`, `duplicate`, `maxSeats`, `lonelySeat`).
   - `GET /api/holds/current`, `POST /api/holds/:holdId/checkout` (coupon apply/feedback), `DELETE /api/holds/:holdId`.
4. **Pricing & Refunds (`src/modules/pricing/*`)**:
   - `priceBooking` pure function: Gross -> P1 Early Bird (12% GOLD/SILVER before 2027-01-01+06:00) -> P2 Group (8% >=4 seats) vs P3 `STAGE15` (15% cap 600 BDT, min subtotal 5000 BDT, before 2027-01-10+06:00; tie -> P2) -> Service Fee (2.5%, 40–150 BDT) -> VAT (5%) -> Payable rounded half-up to whole BDT -> Largest-remainder net price per seat.
   - `refundPerSeat`: >=72h 90%, >=24h 50%, else 0% of `netPoisha` (no fee/VAT refund).
5. **Bookings (`src/modules/booking/*`)**:
   - `POST /api/bookings` (direct Pay: `HELD` -> `PAID` + generates `Ticket` codes), `GET /api/bookings`, `GET /api/bookings/:bookingId`.
   - `POST /api/bookings/:bookingId/refund/preview` & `POST /api/bookings/:bookingId/refund` (partial/full refund, frees seats, sets `REFUNDED` if 0 active seats left, publishes SSE `refunded`).

## Completed Frontend

- Customer layout (top Navbar): `EventsPage`, `EventDetailPage` (live SSE seat map, `Idempotency-Key` holds, countdown, coupon apply, full pricing breakdown, Release Hold & Pay), `BookingsPage` (tickets + partial/full refund UI).
- Organizer layout (left Sidebar via `OrganizerLayout`): `OrganizerDashboardPage`, `OrganizerEventsPage`, `EventFormPage`, `EventDetailPage`.

## Remaining / Next Tasks

- Checkpoint C2 hand calculation (once TC-11 inputs are shared)
- Payment Gateway + Webhooks (`Payment`, `WebhookEvent`, `AMOUNT_MISMATCH`, `REFUND_REQUIRED`)
- Organizer Reports (after payment gateway)
```

---

### Step 2: Connect Google Drive in AI Studio (for Future Auto-Save)

Once your local `PROJECT_CONTEXT.md` is saved:

1. Click the **Save** icon in the top bar of Google AI Studio (or open **Settings** ⚙️ and enable **Autosave to Google Drive**).
2. Sign in / grant Google Drive permission when prompted.
3. Future chats and prompt edits will appear in your **History / Library** and inside a `Google AI Studio` folder in your Google Drive.
   _(If the page reloads after connecting Drive and opens a blank chat, just paste `PROJECT_CONTEXT.md` and tell me what step you want to do next.)_
