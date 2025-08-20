/**
 * utils/logger.ts
 *
 * Centralized logging utility for the STOMP-Express library.
 * Provides simple logging methods for info, debug, warn, and error levels.
 *
 * Can be replaced with a more advanced logger if desired.
 */
import {Logger} from "../types/types";


// Determine if debug logs should be printed
const DEBUG_ENABLED = process.env.NODE_ENV !== "production";

/**
 * Simple console-based logger.
 * Prefixes messages with level and timestamp.
 */
const logger: Logger = {
    info: (...args: any[]) => {
        console.log(`[INFO ${new Date().toISOString()}]`, ...args);
    },
    debug: (...args: any[]) => {
        if (DEBUG_ENABLED) {
            console.debug(`[DEBUG ${new Date().toISOString()}]`, ...args);
        }
    },
    warn: (...args: any[]) => {
        console.warn(`[WARN ${new Date().toISOString()}]`, ...args);
    },
    error: (...args: any[]) => {
        console.error(`[ERROR ${new Date().toISOString()}]`, ...args);
    },
};

export default logger;
