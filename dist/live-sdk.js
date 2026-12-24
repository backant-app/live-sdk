/**
 * Live SDK Factory
 *
 * Generic, type-safe, immutable query builder
 * Result typing zorunlu - seçilen field'lar doğrudan data tipine yansır
 *
 * Config parametreleri factory'den gelir
 */
import { useEffect, useMemo, useState } from "react";
import { createConnection } from "./connection";
import { createClient } from "./client";
// ============================================================================
// HELPER FUNCTIONS
// ============================================================================
/**
 * Deep canonical hash for spec comparison
 */
function hashSpec(spec) {
    const canonicalize = (obj) => {
        if (obj === null || typeof obj !== "object") {
            return obj;
        }
        if (Array.isArray(obj)) {
            return obj.map(canonicalize);
        }
        const sorted = {};
        Object.keys(obj)
            .sort()
            .forEach((key) => {
            sorted[key] = canonicalize(obj[key]);
        });
        return sorted;
    };
    return JSON.stringify(canonicalize(spec));
}
// ============================================================================
// SDK FACTORY
// ============================================================================
export function createLiveSDK(config) {
    // Initialize connection and client with config
    const connection = createConnection(config);
    const client = createClient({
        ...config,
        getClientId: connection.getClientId,
    });
    /**
     * makeBuilder - Immutable builder factory
     * Her method yeni builder üretir, spread YOK
     * Generic state (SelectedFields, Limit) korunur
     */
    function makeBuilder(spec) {
        return {
            _spec: spec,
            fields: (fields) => {
                return makeBuilder({
                    ...spec,
                    fields: [...fields],
                });
            },
            orderBy: (field, direction) => {
                return makeBuilder({
                    ...spec,
                    orderBy: { ...(spec.orderBy || {}), [field]: direction },
                });
            },
            limit: (n) => {
                // Note: maxLimit is enforced at compile-time via TypeScript types
                // Runtime validation is handled by the backend
                return makeBuilder({
                    ...spec,
                    limit: n,
                });
            },
            offset: (n) => {
                return makeBuilder({
                    ...spec,
                    offset: n,
                });
            },
        };
    }
    /**
     * defineQuery - Type-safe query builder
     *
     * @param resource - Resource key (type-safe: keyof TModels)
     * @param filters - Filters (type-safe: Partial<TModels[K]["filters"]>)
     */
    function defineQuery(resource, filters) {
        const spec = {
            resource: resource,
            filters: filters,
        };
        return makeBuilder(spec);
    }
    /**
     * useLive - Real-time subscription hook (lazy connection)
     * Connection ilk useLive çağrısında açılır
     *
     * Loading semantiği:
     * - initialLoading: sadece ilk subscribe (data yok)
     * - isUpdating: query değişti, yeni snapshot bekleniyor (data var)
     *
     * @template TModels - LiveModels contract
     * @template K - Resource key
     * @template F - Selected fields array
     *
     * @example
     * ```typescript
     * const { data, initialLoading, isUpdating } = useLive(q);
     *
     * // sadece ilk yükleme
     * if (initialLoading) return <Spinner />;
     *
     * // soft update
     * <Table dimmed={isUpdating} />
     * ```
     */
    function useLive(query) {
        const spec = query._spec;
        const specHash = useMemo(() => hashSpec(spec), [spec]);
        const [data, setData] = useState([]);
        const [initialLoading, setInitialLoading] = useState(true);
        const [isUpdating, setIsUpdating] = useState(false);
        const [error, setError] = useState(null);
        useEffect(() => {
            let subscriptionId = null;
            let mounted = true;
            const isFirstMount = data.length === 0;
            // İlk mount / ilk subscribe
            if (isFirstMount) {
                setInitialLoading(true);
                setIsUpdating(false);
            }
            else {
                // Query değişti, data var
                setIsUpdating(true);
                setInitialLoading(false);
            }
            setError(null);
            let latestSubscribe = 0;
            const fail = (e) => {
                setError(e);
                setInitialLoading(false);
                setIsUpdating(false);
            };
            // Runs for the first connection and again for every new one, because the
            // server drops a connection's subscriptions when that connection ends.
            const subscribe = async () => {
                const current = ++latestSubscribe;
                try {
                    const res = await client.subscribeLiveQuery(spec);
                    if (!mounted || current !== latestSubscribe) {
                        client.unsubscribeLiveQuery(res.subscriptionId).catch(() => { });
                        return;
                    }
                    subscriptionId = res.subscriptionId;
                    setData(res.data || []);
                    setError(null);
                    setInitialLoading(false);
                    setIsUpdating(false);
                }
                catch (e) {
                    if (mounted && current === latestSubscribe)
                        fail(e);
                }
            };
            const handleMessage = (event) => {
                try {
                    const msg = JSON.parse(event.data);
                    if (msg.type === "connected") {
                        void subscribe();
                        return;
                    }
                    if (msg.type === "live-query.update" &&
                        msg.payload.subscriptionId === subscriptionId) {
                        if (mounted) {
                            setData(msg.payload.data || []);
                            setInitialLoading(false);
                            setIsUpdating(false);
                        }
                    }
                }
                catch { }
            };
            connection.addMessageHandler(handleMessage);
            // Lazy connection: an open connection is used right away, otherwise the
            // "connected" message triggers the subscribe.
            if (connection.getClientId()) {
                void subscribe();
            }
            else {
                connection.connect().catch((e) => {
                    if (mounted)
                        fail(e);
                });
            }
            return () => {
                mounted = false;
                connection.removeMessageHandler(handleMessage);
                if (subscriptionId) {
                    client.unsubscribeLiveQuery(subscriptionId).catch(() => { });
                }
            };
        }, [specHash]);
        return { data, initialLoading, isUpdating, error };
    }
    /**
     * useFetch - One-shot fetch hook (no connection)
     * Connection açmaz
     *
     * @template TModels - LiveModels contract
     * @template K - Resource key
     * @template F - Selected fields array
     */
    function useFetch(query) {
        const spec = query._spec;
        const specHash = useMemo(() => hashSpec(spec), [spec]);
        const [data, setData] = useState([]);
        const [loading, setLoading] = useState(true);
        const [error, setError] = useState(null);
        useEffect(() => {
            let mounted = true;
            setLoading(true);
            setError(null);
            client
                .fetchOnce(spec)
                .then((res) => {
                if (mounted) {
                    setData(res.data || []);
                    setLoading(false);
                }
            })
                .catch((e) => {
                if (mounted) {
                    setError(e);
                    setLoading(false);
                }
            });
            return () => {
                mounted = false;
            };
        }, [specHash]);
        return { data, loading, error };
    }
    /**
     * fetchQuery - One-shot fetch function (no connection)
     * Connection açmaz
     *
     * @template TModels - LiveModels contract
     * @template K - Resource key
     * @template F - Selected fields array
     */
    async function fetchQuery(query) {
        const spec = query._spec;
        const res = await client.fetchOnce(spec);
        return res.data || [];
    }
    /**
     * watchFlowRun - Header-capable fetch SSE watcher for Durable FlowRuns (Fix #5a)
     * Streams real-time node completions, Human review pauses, and terminal `resolvedAssets`
     * without native EventSource header limitations.
     */
    function watchFlowRun(runId, options = {}) {
        const abortCtrl = new AbortController();
        const envName = config.env || "dev";
        const cleanBase = config.baseUrl.replace(/\/+$/, "");
        const qs = new URLSearchParams();
        if (options.resolveAssets !== false) {
            qs.set("resolveAssets", "true");
        }
        if (options.keepOpen) {
            qs.set("keepOpen", "true");
        }
        const opTok = options.operatorToken || config.operatorToken;
        if (opTok) {
            qs.set("operatorToken", opTok);
        }
        else if (options.streamToken) {
            qs.set("streamToken", options.streamToken);
        }
        const url = `${cleanBase}/${encodeURIComponent(config.serverId)}/${encodeURIComponent(envName)}/flows/runs/${encodeURIComponent(runId)}/events?${qs.toString()}`;
        const resolvedAuth = typeof config.authToken === "function"
            ? config.authToken()
            : config.authToken;
        const headers = {
            Accept: "text/event-stream",
        };
        if (resolvedAuth) {
            headers.Authorization = `Bearer ${resolvedAuth}`;
        }
        if (config.serviceKey) {
            headers["x-backant-service-key"] = config.serviceKey;
        }
        if (opTok) {
            headers["x-backant-operator-token"] = opTok;
        }
        const completionPromise = (async () => {
            const res = await fetch(url, {
                method: "GET",
                headers,
                signal: abortCtrl.signal,
            });
            if (!res.ok || !res.body) {
                const err = new Error(`FlowRun SSE failed (${res.status}): ${res.statusText}`);
                options.onError?.(err);
                throw err;
            }
            const reader = res.body.getReader();
            const decoder = new TextDecoder();
            let buffer = "";
            let eventName = "message";
            let latestSnapshot = null;
            try {
                while (true) {
                    const { done, value } = await reader.read();
                    if (done)
                        break;
                    buffer += decoder.decode(value, { stream: true });
                    let nl;
                    while ((nl = buffer.indexOf("\n")) >= 0) {
                        const line = buffer.slice(0, nl).trim();
                        buffer = buffer.slice(nl + 1);
                        if (!line || line.startsWith(":"))
                            continue;
                        if (line.startsWith("event:")) {
                            eventName = line.slice(6).trim();
                            continue;
                        }
                        if (line.startsWith("data:")) {
                            try {
                                const payload = JSON.parse(line.slice(5).trim());
                                const snap = eventName === "run.snapshot"
                                    ? payload
                                    : payload?.snapshot || latestSnapshot;
                                if (snap)
                                    latestSnapshot = snap;
                                const evObj = {
                                    type: eventName,
                                    executionId: runId,
                                    ...(typeof payload === "object" ? payload : {}),
                                };
                                options.onEvent?.(evObj);
                                if ((eventName === "run.waiting" ||
                                    (eventName === "run.snapshot" &&
                                        snap?.status === "waiting")) &&
                                    snap) {
                                    options.onWaiting?.(snap);
                                }
                                if ((eventName === "run.completed" ||
                                    (eventName === "run.snapshot" &&
                                        snap?.status === "completed")) &&
                                    snap) {
                                    options.onCompleted?.(snap);
                                    if (!options.keepOpen) {
                                        return snap;
                                    }
                                }
                                if (eventName === "run.failed" ||
                                    eventName === "run.cancelled" ||
                                    (eventName === "run.snapshot" &&
                                        (snap?.status === "failed" || snap?.status === "cancelled"))) {
                                    const err = new Error(snap?.error || payload?.error || `Flow run ${snap?.status || "failed"}`);
                                    options.onError?.(err);
                                    if (!options.keepOpen) {
                                        throw err;
                                    }
                                }
                            }
                            catch (parseOrTerminalErr) {
                                if (parseOrTerminalErr instanceof Error &&
                                    !parseOrTerminalErr.message.includes("JSON")) {
                                    throw parseOrTerminalErr;
                                }
                            }
                            eventName = "message";
                        }
                    }
                }
            }
            finally {
                reader.releaseLock();
            }
            return latestSnapshot;
        })();
        // Prevent unhandled rejection when caller uses callbacks rather than awaiting waitForCompletion()
        completionPromise.catch(() => { });
        return {
            close: () => abortCtrl.abort(),
            waitForCompletion: () => completionPromise,
        };
    }
    return {
        defineQuery,
        useLive,
        useFetch,
        fetchQuery,
        watchFlowRun,
    };
}
