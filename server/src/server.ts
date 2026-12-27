import { WebSocketServer } from "ws";
import http from "http";
import app from "./index.js";
import { env } from "./config/env.js";
import { createRealtimeRedis } from "./lib/realtime.js";

const server = http.createServer(app);

const wss = new WebSocketServer({ server, path: "/ws" });

wss.on("connection", (socket) => {
  let redis = createRealtimeRedis();
  socket.on("message", async (raw) => {
    try {
      const message = JSON.parse(raw.toString());
      if (message.type === "ping") {
        socket.send(JSON.stringify({ type: "pong" }));
      } else {
        socket.send(JSON.stringify({ message: "Unknown message type" }));
      }
    } catch {
      socket.send(
        JSON.stringify({ type: "error", message: "Something went wrong" }),
      );
      socket.close();
    }
  });
  socket.on("close", () => redis.quit().catch(() => undefined));
});

server.listen(env.PORT, () => {
  console.log(`Server is running on port ${env.PORT}`);
});
