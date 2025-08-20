import express from "express";
import { StompBridgeConfig, StompBridge, StompMessageHandler } from "./types/types";
import * as internalBroker from "./internalBroker";
import * as externalBroker from "./externalBroker";
import { createStompGateway } from "./gateway";
import {configureActiveMQ} from "./broker/activemq";

export function createStompBridge(config: StompBridgeConfig): StompBridge {
    if (config.mode ==="external" && config.externalBroker) {
        configureActiveMQ({
            host: config.externalBroker.host,
            port: config.externalBroker.port,
            user: config.externalBroker.user,
            pass: config.externalBroker.pass,
        });
    }
    const logger = config.logger || console;

    // Determine mode
    const mode = config.mode === "auto"
        ? (config.externalBroker?.host ? "external" : "internal")
        : config.mode;

    // Initialize external broker if needed
    if (mode === "external" && config.externalBroker?.host) {
        externalBroker.connect(logger);
    }

    // Optional WebSocket server attach
    let wsMiddleware: express.RequestHandler | undefined;
    if (config.server) {
        createStompGateway(config.server, config.mountPath || "/stomp");
    } else {
        // expose a middleware for express integration
        wsMiddleware = (req,res,next) => next();
    }

    return {
        publish: async (destination, body, headers) => {
            const payload = typeof body === "object" ? JSON.stringify(body) : String(body);
            if (mode === "external") {
                await externalBroker.publish(destination, payload, headers);
            } else {
                internalBroker.publish(destination, payload);
            }
        },

        subscribe: async (destination, handler) => {
            const cb = (dest: string, body: string) => {
                handler({ destination: dest, body });
            };
            internalBroker.addListener(destination, cb);

            if (mode === "external") externalBroker.ensureSubscription(destination, cb);

            return {
                unsubscribe: async () => {
                    internalBroker.removeListener(destination, cb);
                    if (mode === "external") externalBroker.removeSubscription(destination);
                }
            };
        },

        getStatus: () => ({
            // @ts-ignore
            mode,
            connected: mode==="external" ? externalBroker.isConnected() : undefined
        }),

        close: async () => {
            if (mode === "external") await externalBroker.close();
            internalBroker.clearAllListeners();
        },

        wsMiddleware
    };
}
