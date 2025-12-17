/**
 * Client Factory (SADE HTTP)
 *
 * State YOK
 * Cache YOK
 * Side-effect YOK
 * Fetch dışında iş YOK
 *
 * Config parametreleri factory'den gelir
 */
export function createClient(config) {
    const { baseUrl, serverId, env = "dev", getClientId } = config;
    /**
     * Subscribe to Live Query
     */
    async function subscribeLiveQuery(spec) {
        const connectionId = getClientId();
        if (!connectionId) {
            throw new Error("Not connected. Call connect() first.");
        }
        const url = `${baseUrl}/api/live-query/subscribe?serverId=${encodeURIComponent(serverId)}&env=${encodeURIComponent(env)}`;
        const response = await fetch(url, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
            },
            body: JSON.stringify({
                connectionId,
                resource: spec.resource,
                filters: spec.filters,
                fields: spec.fields,
                orderBy: spec.orderBy,
                offset: spec.offset,
                limit: spec.limit,
            }),
        });
        if (!response.ok) {
            const error = await response
                .json()
                .catch(() => ({ error: "Unknown error" }));
            throw new Error(error.error || `HTTP ${response.status}`);
        }
        const result = await response.json();
        return {
            subscriptionId: result.subscriptionId,
            connectionId: result.connectionId,
            data: result.data || [],
        };
    }
    /**
     * Unsubscribe from Live Query
     */
    async function unsubscribeLiveQuery(subscriptionId) {
        const url = `${baseUrl}/api/live-query/subscribe/${subscriptionId}?serverId=${encodeURIComponent(serverId)}&env=${encodeURIComponent(env)}`;
        const response = await fetch(url, {
            method: "DELETE",
        });
        if (!response.ok && response.status !== 404) {
            const error = await response
                .json()
                .catch(() => ({ error: "Unknown error" }));
            throw new Error(error.error || `HTTP ${response.status}`);
        }
    }
    /**
     * Fetch Once (HTTP GET, no SSE)
     *
     * One-shot query semantics
     * No subscription, no real-time
     */
    async function fetchOnce(spec) {
        const url = `${baseUrl}/api/live-query/fetch?serverId=${encodeURIComponent(serverId)}&env=${encodeURIComponent(env)}`;
        const response = await fetch(url, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
            },
            body: JSON.stringify({
                resource: spec.resource,
                filters: spec.filters,
                fields: spec.fields,
                orderBy: spec.orderBy,
                offset: spec.offset,
                limit: spec.limit,
            }),
        });
        if (!response.ok) {
            const error = await response
                .json()
                .catch(() => ({ error: "Unknown error" }));
            throw new Error(error.error || `HTTP ${response.status}`);
        }
        const result = await response.json();
        return {
            data: result.data || [],
        };
    }
    /**
     * Write Live Mutation
     */
    async function writeLiveMutation(payload) {
        const connectionId = getClientId();
        if (!connectionId) {
            throw new Error("Not connected. Call connect() first.");
        }
        const url = `${baseUrl}/api/live-query/write?serverId=${encodeURIComponent(serverId)}&env=${encodeURIComponent(env)}`;
        const response = await fetch(url, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
            },
            body: JSON.stringify({
                connectionId,
                resource: payload.resource,
                action: payload.action,
                data: payload.data,
                id: payload.id,
            }),
        });
        if (!response.ok) {
            const error = await response
                .json()
                .catch(() => ({ error: "Unknown error" }));
            throw new Error(error.error || `HTTP ${response.status}`);
        }
    }
    return {
        subscribeLiveQuery,
        unsubscribeLiveQuery,
        fetchOnce,
        writeLiveMutation,
    };
}
