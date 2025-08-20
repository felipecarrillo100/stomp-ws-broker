import express from "express";

export type StompBridgeConfig = {
    mountPath?: string;
    server?: import("http").Server;
    externalBroker?: {
        host: string;
        port: number;
        user?: string;
        pass?: string;
    };
    mode?: "auto" | "internal" | "external";
    logger?: {
        debug(...args:any[]):void;
        info(...args:any[]):void;
        warn(...args:any[]):void;
        error(...args:any[]):void;
    };
};

export type StompMessageHandler = (msg: { destination: string; body: string; headers?: Record<string,string> }) => void;

export interface StompBridge {
    publish(destination: string, body: string | object, headers?: Record<string,string>): Promise<void>;
    subscribe(destination: string, handler: StompMessageHandler): Promise<{ unsubscribe(): Promise<void> }>;
    getStatus(): { mode: "internal"|"external"; connected?: boolean };
    close(): Promise<void>;
    wsMiddleware?: express.RequestHandler;
}

type LogFn = (...args: any[]) => void;

export interface Logger {
    info: LogFn;
    debug: LogFn;
    warn: LogFn;
    error: LogFn;
}
