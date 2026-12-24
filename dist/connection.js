/**
 * Connection Core Factory
 *
 * Singleton SSE connection manager
 * - connect() idempotent
 * - Global message dispatcher
 * - Reconnects by itself after the connection is lost (see scheduleReconnect)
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
const RECONNECT_BASE_MS = 1000;
const RECONNECT_MAX_MS = 30000;
/** Exponential backoff with jitter, so clients do not all return at the same moment. */
export function reconnectDelayMs(attempt, random = Math.random) {
    const ceiling = Math.min(RECONNECT_MAX_MS, RECONNECT_BASE_MS * 2 ** attempt);
    return Math.round(ceiling / 2 + random() * (ceiling / 2));
}
export function createConnection(config) {
    const { baseUrl, serverId, env = "dev" } = config;
    let eventSource = null;
    let clientId = null;
    let messageHandlers = new Set();
    let connectPromise = null;
    let reconnectTimer = null;
    let reconnectAttempt = 0;
    /**
     * EventSource retries dropped connections on its own, but gives up for good
     * (readyState CLOSED) when a retry gets an HTTP error such as the 502 a proxy
     * returns while the server restarts. Open a new one, with a fresh auth token,
     * for as long as something is listening.
     */
    function scheduleReconnect() {
        if (reconnectTimer || messageHandlers.size === 0)
            return;
        reconnectTimer = setTimeout(() => {
            reconnectTimer = null;
            if (messageHandlers.size === 0)
                return;
            connect().catch(() => { });
        }, reconnectDelayMs(reconnectAttempt++));
    }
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
        if (reconnectTimer) {
            clearTimeout(reconnectTimer);
            reconnectTimer = null;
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
            const source = new EventSource(url.toString());
            eventSource = source;
            source.onopen = () => {
                console.log("[Live] SSE connection opened");
            };
            source.onerror = () => {
                if (eventSource !== source)
                    return;
                const closed = source.readyState === EventSource.CLOSED;
                console.warn("[Live] SSE connection lost, reconnecting");
                // Subscriptions belong to the lost connection; "connected" brings a new id.
                clientId = null;
                connectPromise = null;
                reject(new Error("Live connection failed"));
                if (closed)
                    scheduleReconnect();
            };
            source.onmessage = (event) => {
                try {
                    const data = JSON.parse(event.data);
                    // Handle connected event
                    if (data.type === "connected") {
                        clientId = data.clientId;
                        reconnectAttempt = 0;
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
