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
        const specHash = useMemo(() => {
            const hash = hashSpec(spec);
            // #region agent log
            fetch('http://127.0.0.1:7243/ingest/82dfbb77-c1d6-450f-a94e-5ed33e4156a2', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ location: 'live-sdk.ts:241', message: 'useLive specHash computed', data: { specHash: hash, spec: JSON.stringify(spec) }, timestamp: Date.now(), sessionId: 'debug-session', runId: 'run1', hypothesisId: 'B' }) }).catch(() => { });
            // #endregion
            return hash;
        }, [spec]);
        const [data, setData] = useState([]);
        const [initialLoading, setInitialLoading] = useState(true);
        const [isUpdating, setIsUpdating] = useState(false);
        const [error, setError] = useState(null);
        useEffect(() => {
            // #region agent log
            fetch('http://127.0.0.1:7243/ingest/82dfbb77-c1d6-450f-a94e-5ed33e4156a2', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ location: 'live-sdk.ts:254', message: 'useLive useEffect entry', data: { specHash, dataLength: data.length, isUpdating, isUpdatingType: typeof isUpdating }, timestamp: Date.now(), sessionId: 'debug-session', runId: 'run1', hypothesisId: 'A' }) }).catch((err) => console.error('[live-sdk] Log fetch error:', err));
            // #endregion
            let subscriptionId = null;
            let mounted = true;
            const isFirstMount = data.length === 0;
            // #region agent log
            fetch('http://127.0.0.1:7243/ingest/82dfbb77-c1d6-450f-a94e-5ed33e4156a2', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ location: 'live-sdk.ts:251', message: 'isFirstMount check', data: { isFirstMount, dataLength: data.length }, timestamp: Date.now(), sessionId: 'debug-session', runId: 'run1', hypothesisId: 'C' }) }).catch(() => { });
            // #endregion
            // İlk mount / ilk subscribe
            if (isFirstMount) {
                // #region agent log
                fetch('http://127.0.0.1:7243/ingest/82dfbb77-c1d6-450f-a94e-5ed33e4156a2', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ location: 'live-sdk.ts:255', message: 'isFirstMount=true branch', data: {}, timestamp: Date.now(), sessionId: 'debug-session', runId: 'run1', hypothesisId: 'C' }) }).catch(() => { });
                // #endregion
                setInitialLoading(true);
                setIsUpdating(false);
                // #region agent log
                fetch('http://127.0.0.1:7243/ingest/82dfbb77-c1d6-450f-a94e-5ed33e4156a2', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ location: 'live-sdk.ts:256', message: 'setIsUpdating(false) called', data: {}, timestamp: Date.now(), sessionId: 'debug-session', runId: 'run1', hypothesisId: 'E' }) }).catch(() => { });
                // #endregion
            }
            else {
                // #region agent log
                fetch('http://127.0.0.1:7243/ingest/82dfbb77-c1d6-450f-a94e-5ed33e4156a2', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ location: 'live-sdk.ts:259', message: 'isFirstMount=false branch', data: {}, timestamp: Date.now(), sessionId: 'debug-session', runId: 'run1', hypothesisId: 'C' }) }).catch(() => { });
                // #endregion
                // Query değişti, data var
                setIsUpdating(true);
                // #region agent log
                fetch('http://127.0.0.1:7243/ingest/82dfbb77-c1d6-450f-a94e-5ed33e4156a2', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ location: 'live-sdk.ts:260', message: 'setIsUpdating(true) called', data: {}, timestamp: Date.now(), sessionId: 'debug-session', runId: 'run1', hypothesisId: 'E' }) }).catch(() => { });
                // #endregion
                setInitialLoading(false);
            }
            setError(null);
            const handleMessage = (event) => {
                try {
                    const msg = JSON.parse(event.data);
                    if (msg.type === "live-query.update" &&
                        msg.payload.subscriptionId === subscriptionId) {
                        if (mounted) {
                            setData(msg.payload.data || []);
                            setInitialLoading(false);
                            setIsUpdating(false);
                            // #region agent log
                            fetch('http://127.0.0.1:7243/ingest/82dfbb77-c1d6-450f-a94e-5ed33e4156a2', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ location: 'live-sdk.ts:275', message: 'handleMessage setIsUpdating(false)', data: {}, timestamp: Date.now(), sessionId: 'debug-session', runId: 'run1', hypothesisId: 'D' }) }).catch(() => { });
                            // #endregion
                        }
                    }
                }
                catch { }
            };
            connection.addMessageHandler(handleMessage);
            // Lazy connection: connect() is called here
            (async () => {
                try {
                    await connection.connect();
                    const res = await client.subscribeLiveQuery(spec);
                    if (mounted) {
                        subscriptionId = res.subscriptionId;
                        setData(res.data || []);
                        setInitialLoading(false);
                        setIsUpdating(false);
                        // #region agent log
                        fetch('http://127.0.0.1:7243/ingest/82dfbb77-c1d6-450f-a94e-5ed33e4156a2', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ location: 'live-sdk.ts:292', message: 'subscribeLiveQuery setIsUpdating(false)', data: {}, timestamp: Date.now(), sessionId: 'debug-session', runId: 'run1', hypothesisId: 'D' }) }).catch(() => { });
                        // #endregion
                    }
                }
                catch (e) {
                    if (mounted) {
                        setError(e);
                        setInitialLoading(false);
                        setIsUpdating(false);
                    }
                }
            })();
            return () => {
                mounted = false;
                connection.removeMessageHandler(handleMessage);
                if (subscriptionId) {
                    client.unsubscribeLiveQuery(subscriptionId).catch(() => { });
                }
            };
        }, [specHash]);
        // #region agent log
        fetch('http://127.0.0.1:7243/ingest/82dfbb77-c1d6-450f-a94e-5ed33e4156a2', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ location: 'live-sdk.ts:312', message: 'useLive return', data: { isUpdating, dataLength: data.length, initialLoading }, timestamp: Date.now(), sessionId: 'debug-session', runId: 'run1', hypothesisId: 'A' }) }).catch(() => { });
        // #endregion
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
            client.fetchOnce(spec)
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
    return {
        defineQuery,
        useLive,
        useFetch,
        fetchQuery,
    };
}
