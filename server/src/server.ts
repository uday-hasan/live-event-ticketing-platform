import { WebSocketServer, WebSocket } from "ws";
import http from "http";
import jwt from "jsonwebtoken";
import app from "./index.js";
import { env } from "./config/env.js";
import { prisma } from "./lib/prisma.js";
import { createRealtimeRedis } from "./lib/realtime.js";
import type { AuthUser } from "./middleware/auth.js";

const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: "/ws" });

const rooms = new Map<string, Set<WebSocket>>();
const subscriber = createRealtimeRedis();

subscriber.on("message", (channel, message) => {
  if (!channel.startsWith("event:")) return;
  const eventId = channel.slice("event:".length);
  const clients = rooms.get(eventId);
  if (!clients || clients.size === 0) return;

  for (const client of clients) {
    if (client.readyState === WebSocket.OPEN) {
      client.send(message);
    }
  }
});

async function joinRoom(eventId: string, socket: WebSocket) {
  let clients = rooms.get(eventId);
  const isFirst = !clients || clients.size === 0;
  if (!clients) {
    clients = new Set();
    rooms.set(eventId, clients);
  }
  clients.add(socket);

  if (isFirst) {
    await subscriber.subscribe(`event:${eventId}`);
  }
}

async function leaveRoom(eventId: string | null, socket: WebSocket) {
  if (!eventId) return;
  const clients = rooms.get(eventId);
  if (!clients) return;

  clients.delete(socket);
  if (clients.size === 0) {
    rooms.delete(eventId);
    try {
      await subscriber.unsubscribe(`event:${eventId}`);
    } catch {}
  }
}

async function authorizeEventAccess(eventId: string, token?: string) {
  if (!token) {
    throw new Error("Unauthorized");
  }

  const payload = jwt.verify(token, env.JWT_SECRET!) as AuthUser;
  const event = await prisma.event.findUnique({
    where: { id: eventId },
    select: { id: true, organizerId: true },
  });

  if (
    !event ||
    (payload.role === "ORGANIZER" && event.organizerId !== payload.id)
  ) {
    throw new Error("Event not found");
  }
}

wss.on("connection", (socket, req) => {
  let closed = false;
  let subscribedEventId: string | null = null;

  const url = new URL(req.url ?? "/ws", "http://localhost");
  const queryEventId = url.searchParams.get("eventId");
  const queryToken =
    url.searchParams.get("token") ??
    req.headers.authorization?.replace(/^Bearer\s+/i, "");

  const heartbeat = setInterval(() => {
    if (socket.readyState === WebSocket.OPEN) {
      socket.ping();
    }
  }, 20_000);

  socket.on("message", async (raw) => {
    try {
      const message = JSON.parse(raw.toString()) as {
        type?: string;
        eventId?: string;
        token?: string;
      };

      if (message.type === "ping") {
        socket.send(JSON.stringify({ type: "pong" }));
        return;
      }

      if (message.type === "subscribe" && message.eventId) {
        const token = message.token ?? queryToken;
        await authorizeEventAccess(message.eventId, token);
        if (closed) return;

        if (subscribedEventId && subscribedEventId !== message.eventId) {
          await leaveRoom(subscribedEventId, socket);
        }
        subscribedEventId = message.eventId;
        await joinRoom(message.eventId, socket);
        socket.send(
          JSON.stringify({ type: "connected", eventId: message.eventId }),
        );
        return;
      }

      socket.send(JSON.stringify({ message: "Unknown message type" }));
    } catch {
      socket.send(
        JSON.stringify({ type: "error", message: "Something went wrong" }),
      );
      socket.close();
    }
  });

  socket.on("close", () => {
    closed = true;
    clearInterval(heartbeat);
    void leaveRoom(subscribedEventId, socket);
  });

  if (queryEventId) {
    void (async () => {
      try {
        await authorizeEventAccess(queryEventId, queryToken);
        if (closed) return;

        subscribedEventId = queryEventId;
        await joinRoom(queryEventId, socket);
        if (socket.readyState === WebSocket.OPEN) {
          socket.send(
            JSON.stringify({ type: "connected", eventId: queryEventId }),
          );
        }
      } catch {
        if (socket.readyState === WebSocket.OPEN) {
          socket.send(
            JSON.stringify({ type: "error", message: "Unauthorized" }),
          );
          socket.close(4001, "Unauthorized");
        }
      }
    })();
  }
});

server.listen(env.PORT, () => {
  console.log(`Server is running on port ${env.PORT}`);
});
