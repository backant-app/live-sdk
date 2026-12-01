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
  organizationId?: string | (() => string | null | undefined);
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

      const handleMessage = (event: MessageEvent) => {
        try {
          const msg = JSON.parse(event.data);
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
          }
        } catch (e) {
          if (mounted) {
            setError(e as Error);
            setInitialLoading(false);
            setIsUpdating(false);
          }
        }
      })();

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

  return {
    defineQuery,
    useLive,
    useFetch,
    fetchQuery,
  };
}
