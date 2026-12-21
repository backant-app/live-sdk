/**
 * Public SDK Entry
 *
 * Usage:
 *
 * ```typescript
 * export type LiveModels = {
 *   podcast: {
 *     fields: "id" | "title" | "status";
 *     filters: { status?: "pending" | "completed" };
 *     orderBy: "createdAt" | "updatedAt";
 *     maxLimit: 50;
 *     __result: {
 *       id: string;
 *       title: string;
 *       status: string;
 *       createdAt: string;
 *       updatedAt: string;
 *     };
 *   };
 * };
 *
 * export const { defineQuery, useLive, useFetch, fetchQuery } =
 *   createLiveSDK<LiveModels>({
 *     baseUrl: import.meta.env.VITE_API_URL,
 *     serverId: "my-server",
 *     env: "prod",
 *   });
 *
 * const q = defineQuery("podcast", { status: "completed" })
 *   .fields(["id", "title"])
 *   .orderBy("createdAt", "desc")
 *   .limit(10);
 *
 * const { data } = useLive(q);
 * // data[0].id     → ✅ (fields'ta var)
 * // data[0].title  → ✅ (fields'ta var)
 * // data[0].status → ❌ Type error (fields'ta yok)
 * ```
 */
export { createLiveSDK } from "./live-sdk";
export type { LiveSDKConfig, WatchFlowRunOptions, FlowRunWatchEvent, FlowRunSubscription, } from "./live-sdk";
export type { QuerySpec, LiveMessage, LiveUpdatePayload, SubscribeResponse, FetchOnceResponse } from "./types";
//# sourceMappingURL=index.d.ts.map