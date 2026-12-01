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
import type { QuerySpec, SubscribeResponse, FetchOnceResponse } from "./types";
export interface ClientConfig {
    baseUrl: string;
    serverId: string;
    env?: string;
    getClientId: () => string | null;
    authToken?: string | (() => string | null | undefined);
    organizationId?: string | (() => string | null | undefined);
}
export declare function createClient(config: ClientConfig): {
    subscribeLiveQuery: (spec: QuerySpec) => Promise<SubscribeResponse>;
    unsubscribeLiveQuery: (subscriptionId: string) => Promise<void>;
    fetchOnce: (spec: QuerySpec) => Promise<FetchOnceResponse>;
    writeLiveMutation: (payload: {
        resource: string;
        action: "create" | "update" | "remove";
        data?: any;
        id?: string;
    }) => Promise<void>;
};
//# sourceMappingURL=client.d.ts.map