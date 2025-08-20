import * as topicManager from "./broker/topicManager";

export function addListener(destination: string, cb: (dest:string,body:string)=>void) {
    topicManager.addTopicListener(destination, cb);
}

export function removeListener(destination: string, cb:(dest:string,body:string)=>void) {
    topicManager.removeTopicListener(destination, cb);
}

export function publish(destination:string, body:string) {
    topicManager.publishToTopic(destination, body);
}

export function clearAllListeners() {
    topicManager.clearAllListeners();
}
