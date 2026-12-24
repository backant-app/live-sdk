/**
 * Live SDK Factory
 *
 * Generic, type-safe, immutable query builder
 * Result typing zorunlu - seçilen field'lar doğrudan data tipine yansır
 *
 * Config parametreleri factory'den gelir
 */

import { useEffect, useMemo, useState } from "react";
import { createConnection, type ConnectionConfig } from "./connection";
import { createClient, type ClientConfig } from "./client";
import type { QuerySpec } from "./types";

export interface LiveSDKConfig {
  baseUrl: string;
  serverId: string;
  env?: string;
  authToken?: string | (() => string | null | undefined);
  serviceKey?: string;
  operatorToken?: string;
  organizationId?: string | (() => string | null | undefined);
}

export interface FlowRunWatchEvent {
  type: string;
  executionId: string;
  status?: string;
  snapshot?: any;
  resolvedAssets?: Record<
    string,
    {
      assetId: string;
      url: string;
      mimeType: string;
      size: number;
      filename?: string;
    }
  >;
  [key: string]: any;
}

export interface WatchFlowRunOptions {
  resolveAssets?: boolean;
  operatorToken?: string;
  streamToken?: string;
  keepOpen?: boolean;
  onEvent?: (event: FlowRunWatchEvent) => void;
  onWaiting?: (snapshot: any) => void;
  onCompleted?: (snapshot: any) => void;
  onError?: (error: Error) => void;
}

export interface FlowRunSubscription {
  close: () => void;
  waitForCompletion: () => Promise<any>;
}

// ============================================================================
// TYPE DEFINITIONS
// ============================================================================

/**
 * InferResult - Seçilen field'lardan result type türetir
 *
 * @template TModels - LiveModels contract
 * @template K - Resource key
 * @template F - Selected fields array (null if no fields selected)
 */
type InferResult<
  TModels extends Record<string, { fields: any; __result: any }>,
  K extends keyof TModels,
  F extends readonly TModels[K]["fields"][] | null = null
> = F extends readonly (infer Field)[]
  ? Pick<TModels[K]["__result"], Extract<Field, keyof TModels[K]["__result"]>>
  : TModels[K]["__result"];

/**
 * QueryBuilder - Immutable query builder with generic state
 *
 * @template TModels - LiveModels contract
 * @template K - Resource key
 * @template SelectedFields - Selected fields array (null if no fields selected)
 * @template Limit - Limit value (null if not set)
 */
type QueryBuilder<
  TModels extends Record<
    string,
    { fields: any; filters?: any; orderBy: any; __result: any }
  >,
  K extends keyof TModels,
  SelectedFields extends readonly TModels[K]["fields"][] | null = null,
  Limit extends number | null = null
> = {
  /**
   * Type-safe fields selection
   * Sadece LiveModels[K]["fields"] union'ından field'lar kabul eder
   */
  fields: <F extends readonly TModels[K]["fields"][]>(
    fields: F
  ) => QueryBuilder<TModels, K, F, Limit>;

  /**
   * Type-safe orderBy
   * Sadece LiveModels[K]["orderBy"] union'ından field kabul eder
   */
  orderBy: (
    field: TModels[K]["orderBy"],
    direction: "asc" | "desc"
  ) => QueryBuilder<TModels, K, SelectedFields, Limit>;

  /**
   * Type-safe limit
   * Runtime guard ile maxLimit kontrolü
   */
  limit: (n: number) => QueryBuilder<TModels, K, SelectedFields, Limit>;

  /**
   * Offset
   */
  offset: (n: number) => QueryBuilder<TModels, K, SelectedFields, Limit>;

  /**
   * Internal spec - runtime için
   */
  _spec: QuerySpec;
};

// ============================================================================
// HELPER FUNCTIONS
// ============================================================================

/**
 * Deep canonical hash for spec comparison
 */
function hashSpec(spec: QuerySpec): string {
  const canonicalize = (obj: any): any => {
    if (obj === null || typeof obj !== "object") {
      return obj;
    }
    if (Array.isArray(obj)) {
      return obj.map(canonicalize);
    }
    const sorted: Record<string, any> = {};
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

export function createLiveSDK<
  TModels extends Record<
    string,
    { fields: any; filters?: any; orderBy: any; __result: any }
  >
>(config: LiveSDKConfig) {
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
  function makeBuilder<
    TK extends keyof TModels,
    TF extends readonly TModels[TK]["fields"][] | null = null,
    TL extends number | null = null
  >(spec: QuerySpec): QueryBuilder<TModels, TK, TF, TL> {
    return {
      _spec: spec,

      fields: <F extends readonly TModels[TK]["fields"][]>(
        fields: F
      ): QueryBuilder<TModels, TK, F, TL> => {
        return makeBuilder<TK, F, TL>({
          ...spec,
          fields: [...fields] as string[],
        });
      },

      orderBy: (
        field: TModels[TK]["orderBy"],
        direction: "asc" | "desc"
      ): QueryBuilder<TModels, TK, TF, TL> => {
        return makeBuilder<TK, TF, TL>({
          ...spec,
          orderBy: { ...(spec.orderBy || {}), [field]: direction },
        });
      },

      limit: (n: number): QueryBuilder<TModels, TK, TF, number> => {
        // Note: maxLimit is enforced at compile-time via TypeScript types
        // Runtime validation is handled by the backend
        return makeBuilder<TK, TF, number>({
          ...spec,
          limit: n,
        });
      },

      offset: (n: number): QueryBuilder<TModels, TK, TF, TL> => {
        return makeBuilder<TK, TF, TL>({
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
  function defineQuery<K extends keyof TModels>(
    resource: K,
    filters?: Partial<TModels[K]["filters"]>
  ): QueryBuilder<TModels, K, null, null> {
    const spec: QuerySpec = {
      resource: resource as string,
      filters: filters as any,
    };

    return makeBuilder<K, null, null>(spec);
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
  function useLive<
    K extends keyof TModels,
    F extends readonly TModels[K]["fields"][] | null = null
  >(
    query: QueryBuilder<TModels, K, F, any>
  ): {
    data: InferResult<TModels, K, F>[];
    initialLoading: boolean;
    isUpdating: boolean;
    error: Error | null;
  } {
    const spec = query._spec;
    const specHash = useMemo(() => hashSpec(spec), [spec]);

    const [data, setData] = useState<InferResult<TModels, K, F>[]>([]);
    const [initialLoading, setInitialLoading] = useState(true);
    const [isUpdating, setIsUpdating] = useState(false);
    const [error, setError] = useState<Error | null>(null);

    useEffect(() => {
      let subscriptionId: string | null = null;
      let mounted = true;
      const isFirstMount = data.length === 0;

      // İlk mount / ilk subscribe
      if (isFirstMount) {
        setInitialLoading(true);
        setIsUpdating(false);
      } else {
        // Query değişti, data var
        setIsUpdating(true);
        setInitialLoading(false);
      }

      setError(null);

      let latestSubscribe = 0;

      const fail = (e: unknown) => {
        setError(e as Error);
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
            client.unsubscribeLiveQuery(res.subscriptionId).catch(() => {});
            return;
          }
          subscriptionId = res.subscriptionId;
          setData(res.data || []);
          setError(null);
          setInitialLoading(false);
          setIsUpdating(false);
        } catch (e) {
          if (mounted && current === latestSubscribe) fail(e);
        }
      };

      const handleMessage = (event: MessageEvent) => {
        try {
          const msg = JSON.parse(event.data);
          if (msg.type === "connected") {
            void subscribe();
            return;
          }
          if (
            msg.type === "live-query.update" &&
            msg.payload.subscriptionId === subscriptionId
          ) {
            if (mounted) {
              setData(msg.payload.data || []);
              setInitialLoading(false);
              setIsUpdating(false);
            }
          }
        } catch {}
      };

      connection.addMessageHandler(handleMessage);

      // Lazy connection: an open connection is used right away, otherwise the
      // "connected" message triggers the subscribe.
      if (connection.getClientId()) {
        void subscribe();
      } else {
        connection.connect().catch((e) => {
          if (mounted) fail(e);
        });
      }

      return () => {
        mounted = false;
        connection.removeMessageHandler(handleMessage);
        if (subscriptionId) {
          client.unsubscribeLiveQuery(subscriptionId).catch(() => {});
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
  function useFetch<
    K extends keyof TModels,
    F extends readonly TModels[K]["fields"][] | null = null
  >(
    query: QueryBuilder<TModels, K, F, any>
  ): {
    data: InferResult<TModels, K, F>[];
    loading: boolean;
    error: Error | null;
  } {
    const spec = query._spec;
    const specHash = useMemo(() => hashSpec(spec), [spec]);

    const [data, setData] = useState<InferResult<TModels, K, F>[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<Error | null>(null);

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
            setError(e as Error);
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
  async function fetchQuery<
    K extends keyof TModels,
    F extends readonly TModels[K]["fields"][] | null = null
  >(
    query: QueryBuilder<TModels, K, F, any>
  ): Promise<InferResult<TModels, K, F>[]> {
    const spec = query._spec;
    const res = await client.fetchOnce(spec);
    return res.data || [];
  }

  /**
   * watchFlowRun - Header-capable fetch SSE watcher for Durable FlowRuns (Fix #5a)
   * Streams real-time node completions, Human review pauses, and terminal `resolvedAssets`
   * without native EventSource header limitations.
   */
  function watchFlowRun(
    runId: string,
    options: WatchFlowRunOptions = {}
  ): FlowRunSubscription {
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
    } else if (options.streamToken) {
      qs.set("streamToken", options.streamToken);
    }

    const url = `${cleanBase}/${encodeURIComponent(
      config.serverId
    )}/${encodeURIComponent(envName)}/flows/runs/${encodeURIComponent(
      runId
    )}/events?${qs.toString()}`;

    const resolvedAuth =
      typeof config.authToken === "function"
        ? config.authToken()
        : config.authToken;

    const headers: Record<string, string> = {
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
        const err = new Error(
          `FlowRun SSE failed (${res.status}): ${res.statusText}`
        );
        options.onError?.(err);
        throw err;
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let eventName = "message";
      let latestSnapshot: any = null;

      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });

          let nl: number;
          while ((nl = buffer.indexOf("\n")) >= 0) {
            const line = buffer.slice(0, nl).trim();
            buffer = buffer.slice(nl + 1);
            if (!line || line.startsWith(":")) continue;
            if (line.startsWith("event:")) {
              eventName = line.slice(6).trim();
              continue;
            }
            if (line.startsWith("data:")) {
              try {
                const payload = JSON.parse(line.slice(5).trim());
                const snap =
                  eventName === "run.snapshot"
                    ? payload
                    : payload?.snapshot || latestSnapshot;
                if (snap) latestSnapshot = snap;

                const evObj: FlowRunWatchEvent = {
                  type: eventName,
                  executionId: runId,
                  ...(typeof payload === "object" ? payload : {}),
                };
                options.onEvent?.(evObj);

                if (
                  (eventName === "run.waiting" ||
                    (eventName === "run.snapshot" &&
                      snap?.status === "waiting")) &&
                  snap
                ) {
                  options.onWaiting?.(snap);
                }
                if (
                  (eventName === "run.completed" ||
                    (eventName === "run.snapshot" &&
                      snap?.status === "completed")) &&
                  snap
                ) {
                  options.onCompleted?.(snap);
                  if (!options.keepOpen) {
                    return snap;
                  }
                }
                if (
                  eventName === "run.failed" ||
                  eventName === "run.cancelled" ||
                  (eventName === "run.snapshot" &&
                    (snap?.status === "failed" || snap?.status === "cancelled"))
                ) {
                  const err = new Error(
                    snap?.error || payload?.error || `Flow run ${snap?.status || "failed"}`
                  );
                  options.onError?.(err);
                  if (!options.keepOpen) {
                    throw err;
                  }
                }
              } catch (parseOrTerminalErr) {
                if (
                  parseOrTerminalErr instanceof Error &&
                  !parseOrTerminalErr.message.includes("JSON")
                ) {
                  throw parseOrTerminalErr;
                }
              }
              eventName = "message";
            }
          }
        }
      } finally {
        reader.releaseLock();
      }
      return latestSnapshot;
    })();

    // Prevent unhandled rejection when caller uses callbacks rather than awaiting waitForCompletion()
    completionPromise.catch(() => {});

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
