import express from "express";
import http from "http";
import path from "path";
import { createStompBridge } from "../src";

const app = express();
const server = http.createServer(app);

// Serve Cosmic Events Dashboard
app.use(express.static(path.join(__dirname)));

// Create STOMP bridge
createStompBridge({
    server,
    mountPath: "/stomp",
    mode: "auto"
});

server.listen(3000, () => console.log("Server running at http://localhost:3000"));
