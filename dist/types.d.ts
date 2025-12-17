/**
 * Runtime Types
 *
 * BE ile birebir uyumlu
 */
export type LiveMessage = {
    type: "live-query.update";
    payload: LiveUpdatePayload;
} | {
    type: "live-write.ack";
    payload: any;
};
export interface LiveUpdatePayload {
    subscriptionId: string;
    data: any[];
}
/**
 * QuerySpec - Runtime query specification
 * Type validation YOK, sadece runtime için
 */
export interface QuerySpec {
    resource: string;
    filters?: Record<string, any>;
    fields?: string[];
    orderBy?: Record<string, "asc" | "desc">;
    offset?: number;
    limit?: number;
}
export interface SubscribeResponse {
    subscriptionId: string;
    connectionId: string;
    data: any[];
}
export interface FetchOnceResponse {
    data: any[];
}
//# sourceMappingURL=types.d.ts.map