/**
 * src/gateway.ts
 *
 * Provides STOMP over WebSocket gateway.
 * Integrates with an existing Express HTTP server.
 */

import { WebSocketServer, WebSocket } from "ws";
import http from "http";
import crypto from "crypto";
import { addTopicListener, removeTopicListener } from "./broker/topicManager";
import { ensureBrokerSubscription, isActiveMQEnabled, publishWithPolicies } from "./broker/activemq";
import logger from "./utils/logger";

/** Client subscription state */
type ClientSubs = Map<string, { destination: string; listener: (dest: string, body: string) => void }>;

/** Parse a STOMP frame */
function parseStompFrame(data: string | Buffer) {
    const frameStr = Buffer.isBuffer(data) ? data.toString("utf-8") : data;
    const withoutNul = frameStr.replace(/\0+$/, "");
    const normalized = withoutNul.replace(/\r\n/g, "\n");
    const splitIndex = normalized.indexOf("\n\n");
    const head = splitIndex >= 0 ? normalized.slice(0, splitIndex) : normalized;
    const body = splitIndex >= 0 ? normalized.slice(splitIndex + 2) : "";

    const [command, ...headerLines] = head.split("\n");
    const headers: Record<string, string> = {};
    for (const line of headerLines) {
        const idx = line.indexOf(":");
        if (idx > -1) headers[line.slice(0, idx).trim()] = line.slice(idx + 1).trim();
    }
    return { command: command.trim(), headers, body };
}

/** Build STOMP MESSAGE frame */
function buildMessageFrame(destination: string, subscriptionId: string, body: string, extraHeaders: Record<string, string> = {}) {
    const msgId = crypto.randomUUID();
    let frame =
        `MESSAGE\n` +
        `destination:${destination}\n` +
        `subscription:${subscriptionId}\n` +
        `message-id:${msgId}\n`;
    for (const [k, v] of Object.entries(extraHeaders)) frame += `${k}:${v}\n`;
    frame += `\n${body}\0`;
    return frame;
}

/** Send CONNECTED frame */
function sendConnected(ws: WebSocket) {
    ws.send(`CONNECTED\nversion:1.2\n\n\0`);
}

/**
 * Create a STOMP-over-WebSocket gateway
 */
export function createStompGateway(server: http.Server, path = "/stomp") {
    const wss = new WebSocketServer({ noServer: true });

    // Upgrade only for the configured path
    server.on("upgrade", (req, socket, head) => {
        if (!req.url || !req.url.startsWith(path)) return;
        wss.handleUpgrade(req, socket, head, (ws) => wss.emit("connection", ws, req));
    });

    const clientSubs = new Map<WebSocket, ClientSubs>();

    wss.on("connection", (ws) => {
        clientSubs.set(ws, new Map());
        logger.info("[Gateway] Browser connected");

        ws.on("message", (raw) => {
            const { command, headers, body } = parseStompFrame(raw as Buffer);

            switch (command) {
                case "CONNECT":
                case "STOMP":
                    sendConnected(ws);
                    break;

                case "SUBSCRIBE": {
                    const dest = headers["destination"];
                    const id = headers["id"] || crypto.randomUUID();
                    if (!dest) return;

                    const subs = clientSubs.get(ws)!;
                    const listener = (destination: string, payload: string) => {
                        const s = subs.get(id);
                        if (s && s.destination === destination && ws.readyState === WebSocket.OPEN) {
                            ws.send(buildMessageFrame(destination, id, payload));
                        }
                    };

                    subs.set(id, { destination: dest, listener });
                    addTopicListener(dest, listener);

                    if (isActiveMQEnabled() && dest.startsWith("/topic/")) {
                        ensureBrokerSubscription(dest);
                        logger.debug("[Gateway] Ensured upstream subscription for", dest);
                    }

                    logger.debug("[Gateway] SUBSCRIBE", dest, "id=", id);
                    break;
                }

                case "UNSUBSCRIBE": {
                    const id = headers["id"];
                    if (!id) return;
                    const subs = clientSubs.get(ws)!;
                    const sub = subs.get(id);
                    if (sub) {
                        removeTopicListener(sub.destination, sub.listener);
                        subs.delete(id);
                        logger.debug("[Gateway] UNSUBSCRIBE", sub.destination, "id=", id);
                    }
                    break;
                }

                case "DISCONNECT":
                    ws.close();
                    break;

                case "SEND": {
                    const dest = headers["destination"];
                    if (!dest) return;
                    publishWithPolicies(dest, body);
                    break;
                }

                default:
                    logger.debug("[Gateway] Ignored command:", command);
            }
        });

        ws.on("close", () => {
            const subs = clientSubs.get(ws);
            if (subs) {
                for (const sub of subs.values()) removeTopicListener(sub.destination, sub.listener);
            }
            clientSubs.delete(ws);
            logger.info("[Gateway] Browser disconnected");
        });
    });

    logger.info(`[Gateway] STOMP over WebSocket at path ${path}`);
    return wss;
}
