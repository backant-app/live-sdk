/**
 * Live SDK Factory
 *
 * Generic, type-safe, immutable query builder
 * Result typing zorunlu - seçilen field'lar doğrudan data tipine yansır
 *
 * Config parametreleri factory'den gelir
 */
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
    resolvedAssets?: Record<string, {
        assetId: string;
        url: string;
        mimeType: string;
        size: number;
        filename?: string;
    }>;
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
/**
 * InferResult - Seçilen field'lardan result type türetir
 *
 * @template TModels - LiveModels contract
 * @template K - Resource key
 * @template F - Selected fields array (null if no fields selected)
 */
type InferResult<TModels extends Record<string, {
    fields: any;
    __result: any;
}>, K extends keyof TModels, F extends readonly TModels[K]["fields"][] | null = null> = F extends readonly (infer Field)[] ? Pick<TModels[K]["__result"], Extract<Field, keyof TModels[K]["__result"]>> : TModels[K]["__result"];
/**
 * QueryBuilder - Immutable query builder with generic state
 *
 * @template TModels - LiveModels contract
 * @template K - Resource key
 * @template SelectedFields - Selected fields array (null if no fields selected)
 * @template Limit - Limit value (null if not set)
 */
type QueryBuilder<TModels extends Record<string, {
    fields: any;
    filters?: any;
    orderBy: any;
    __result: any;
}>, K extends keyof TModels, SelectedFields extends readonly TModels[K]["fields"][] | null = null, Limit extends number | null = null> = {
    /**
     * Type-safe fields selection
     * Sadece LiveModels[K]["fields"] union'ından field'lar kabul eder
     */
    fields: <F extends readonly TModels[K]["fields"][]>(fields: F) => QueryBuilder<TModels, K, F, Limit>;
    /**
     * Type-safe orderBy
     * Sadece LiveModels[K]["orderBy"] union'ından field kabul eder
     */
    orderBy: (field: TModels[K]["orderBy"], direction: "asc" | "desc") => QueryBuilder<TModels, K, SelectedFields, Limit>;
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
export declare function createLiveSDK<TModels extends Record<string, {
    fields: any;
    filters?: any;
    orderBy: any;
    __result: any;
}>>(config: LiveSDKConfig): {
    defineQuery: <K extends keyof TModels>(resource: K, filters?: Partial<TModels[K]["filters"]>) => QueryBuilder<TModels, K, null, null>;
    useLive: <K extends keyof TModels, F extends readonly TModels[K]["fields"][] | null = null>(query: QueryBuilder<TModels, K, F, any>) => {
        data: InferResult<TModels, K, F>[];
        initialLoading: boolean;
        isUpdating: boolean;
        error: Error | null;
    };
    useFetch: <K extends keyof TModels, F extends readonly TModels[K]["fields"][] | null = null>(query: QueryBuilder<TModels, K, F, any>) => {
        data: InferResult<TModels, K, F>[];
        loading: boolean;
        error: Error | null;
    };
    fetchQuery: <K extends keyof TModels, F extends readonly TModels[K]["fields"][] | null = null>(query: QueryBuilder<TModels, K, F, any>) => Promise<InferResult<TModels, K, F>[]>;
    watchFlowRun: (runId: string, options?: WatchFlowRunOptions) => FlowRunSubscription;
};
export {};
//# sourceMappingURL=live-sdk.d.ts.map