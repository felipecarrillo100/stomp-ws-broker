/**
 * broker/activemq.ts
 *
 * ActiveMQ relay handler.
 * Connects to an external STOMP broker, subscribes to topics, and relays messages
 * to the internal topic manager or clients.
 */
// @ts-ignore
import StompClient from "stomp-client";
import logger from "../utils/logger";
import { publishToTopic } from "./topicManager";

type BrokerHandler = (destination: string, body: string) => void;

let client: StompClient | null = null;
let connected = false;
const handlers = new Map<string, { subId: number; cb: BrokerHandler }>();
let nextSubId = 1;

// Configuration object
let config: {
    host: string;
    port: number;
    user?: string;
    pass?: string;
} | null = null;

/**
 * Initialize ActiveMQ configuration.
 */
export function configureActiveMQ(cfg: { host: string; port: number; user?: string; pass?: string }) {
    config = cfg;
}

/**
 * Connect (or reconnect) to ActiveMQ.
 * Throws an error if not configured.
 */
export function connectActiveMQ() {
    if (!config) throw new Error("ActiveMQ not configured. Call configureActiveMQ first.");
    if (client) return;

    client = new StompClient(config.host, config.port, config.user, config.pass);

    client.connect(
        () => {
            connected = true;
            logger.info(`[ActiveMQ] Connected ${config!.host}:${config!.port}`);

            // Re-subscribe all destinations
            for (const [dest, entry] of handlers) {
                client!.subscribe(dest, (message: string) => {
                    publishToTopic(dest, message);
                    entry.cb(dest, message);
                });
                logger.info(`[ActiveMQ] Re-subscribed ${dest}`);
            }
        },
        (err: Error) => {
            connected = false;
            logger.error("[ActiveMQ] Connection error:", err.message || err);
            client = null;
            setTimeout(connectActiveMQ, 3000);
        }
    );
}

/**
 * Publish message to ActiveMQ if connected
 */
export function publishToActiveMQ(destination: string, body: string) {
    if (!client || !connected) {
        logger.warn("[ActiveMQ] Not connected, dropping message for", destination);
        return;
    }
    try {
        client.publish(destination, body);
    } catch (e) {
        logger.error("[ActiveMQ] publish error", destination, e);
    }
}

/**
 * Ensure a subscription exists for a destination
 */
export function ensureBrokerSubscription(destination: string, cb?: BrokerHandler): number {
    const existing = handlers.get(destination);
    if (existing) return existing.subId;

    const subId = nextSubId++;
    client?.subscribe(destination, (message: string) => {
        publishToTopic(destination, message);
        if (cb) cb(destination, message);
    });
    handlers.set(destination, { subId, cb: cb || (() => {}) });
    logger.info("[ActiveMQ] Subscribed", destination, "subId=", subId);
    return subId;
}

/**
 * Remove subscription handler internally
 */
export function removeBrokerSubscription(destination: string) {
    if (handlers.delete(destination)) {
        logger.info("[ActiveMQ] Unsubscribe requested", destination);
    }
}

/**
 * Whether ActiveMQ relay is configured
 */
export function isActiveMQEnabled(): boolean {
    return Boolean(config && config.host && config.port);
}

/**
 * Publish a message with policies:
 * - If ActiveMQ is configured and topic, relay to ActiveMQ
 * - Otherwise, publish locally
 */
export function publishWithPolicies(dest: string, bodyObj: string) {
    if (isActiveMQEnabled() && dest.startsWith("/topic/")) {
        publishToActiveMQ(dest, bodyObj);
    } else {
        publishToTopic(dest, bodyObj);
    }
}
