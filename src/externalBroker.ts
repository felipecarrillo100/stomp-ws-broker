import * as activeMQ from "./broker/activemq";
import { Logger } from "./types/types";

let logger: Logger = console;

export function connect(log?:Logger) {
    logger = log || console;
    activeMQ.connectActiveMQ();
}

export function publish(dest:string, body:string, headers?:Record<string,string>) {
    activeMQ.publishWithPolicies(dest, body);
}

export function ensureSubscription(dest:string, cb:(dest:string,body:string)=>void) {
    activeMQ.ensureBrokerSubscription(dest, cb);
}

export function removeSubscription(dest:string) {
    activeMQ.removeBrokerSubscription(dest);
}

export function isConnected() {
    return activeMQ.isActiveMQEnabled();
}

export async function close() {
    // rely on internal reconnect logic
}
