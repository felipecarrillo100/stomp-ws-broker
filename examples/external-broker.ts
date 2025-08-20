import express from "express";
import http from "http";
import path from "path";
import {createStompBridge, StompBridgeConfig} from "../src";

const app = express();
const server = http.createServer(app);

// Serve Cosmic Events Dashboard
app.use(express.static(path.join(__dirname)));

// Create STOMP bridge
// ------------------------
// Configuration
// ------------------------
const config: StompBridgeConfig = {
    server,
    mode: "external", // Force external broker usage
    externalBroker: {
        host: "localhost",
        port: 61613,
        user: "admin",
        pass: "admin",
    },
    mountPath: "/stomp",
    logger: console, // optional, uses your console
};

createStompBridge(config);

server.listen(3000, () => console.log("Server running at http://localhost:3000"));
