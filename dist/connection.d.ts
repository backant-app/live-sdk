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
export interface ConnectionConfig {
    baseUrl: string;
    serverId: string;
    env?: string;
    authToken?: string | (() => string | null | undefined);
    organizationId?: string | (() => string | null | undefined);
}
/** Exponential backoff with jitter, so clients do not all return at the same moment. */
export declare function reconnectDelayMs(attempt: number, random?: () => number): number;
export declare function createConnection(config: ConnectionConfig): {
    connect: () => Promise<void>;
    getClientId: () => string | null;
    addMessageHandler: (handler: (event: MessageEvent) => void) => void;
    removeMessageHandler: (handler: (event: MessageEvent) => void) => void;
};
//# sourceMappingURL=connection.d.ts.map