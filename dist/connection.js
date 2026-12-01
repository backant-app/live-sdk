/**
 * Connection Core Factory
 *
 * Singleton SSE connection manager
 * - connect() idempotent
 * - Global message dispatcher
 *
 * Config parametreleri factory'den gelir
 */
function resolveHeaderValue(value) {
    if (typeof value === "function") {
        const resolved = value();
        return resolved && resolved.trim() ? resolved.trim() : undefined;
    }
    return value && value.trim() ? value.trim() : undefined;
}
export function createConnection(config) {
    const { baseUrl, serverId, env = "dev" } = config;
    let eventSource = null;
    let clientId = null;
    let messageHandlers = new Set();
    let connectPromise = null;
    /**
     * Connect to SSE endpoint (idempotent)
     * Returns a Promise that resolves when clientId is received
     */
    function connect() {
        // If already connected and clientId received, return immediately
        if (eventSource && eventSource.readyState === EventSource.OPEN && clientId) {
            return Promise.resolve();
        }
        // If connection in progress, return existing promise
        if (connectPromise) {
            return connectPromise;
        }
        // Close existing connection if any
        if (eventSource) {
            eventSource.close();
        }
        const url = new URL(`${baseUrl}/realtime`);
        url.searchParams.set("serverId", serverId);
        url.searchParams.set("env", env);
        const authToken = resolveHeaderValue(config.authToken);
        if (authToken) {
            url.searchParams.set("token", authToken);
        }
        connectPromise = new Promise((resolve, reject) => {
            eventSource = new EventSource(url.toString());
            eventSource.onopen = () => {
                console.log("[Live] SSE connection opened");
            };
            eventSource.onerror = (error) => {
                console.error("[Live] SSE connection error:", error);
                connectPromise = null;
                reject(error);
            };
            eventSource.onmessage = (event) => {
                try {
                    const data = JSON.parse(event.data);
                    // Handle connected event
                    if (data.type === "connected") {
                        clientId = data.clientId;
                        console.log("[Live] Connected, clientId:", clientId);
                        connectPromise = null;
                        resolve();
                    }
                    // Forward to all handlers
                    messageHandlers.forEach((handler) => {
                        try {
                            handler(event);
                        }
                        catch (err) {
                            console.error("[Live] Handler error:", err);
                        }
                    });
                }
                catch (err) {
                    console.error("[Live] Failed to parse SSE message:", err);
                }
            };
        });
        return connectPromise;
    }
    /**
     * Get current client ID
     */
    function getClientId() {
        return clientId;
    }
    /**
     * Add message handler
     */
    function addMessageHandler(handler) {
        messageHandlers.add(handler);
    }
    /**
     * Remove message handler
     */
    function removeMessageHandler(handler) {
        messageHandlers.delete(handler);
    }
    return {
        connect,
        getClientId,
        addMessageHandler,
        removeMessageHandler,
    };
}
