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

function resolveHeaderValue(
  value?: string | (() => string | null | undefined)
): string | undefined {
  if (typeof value === "function") {
    const resolved = value();
    return resolved && resolved.trim() ? resolved.trim() : undefined;
  }
  return value && value.trim() ? value.trim() : undefined;
}

function buildAuthHeaders(config: ClientConfig): Record<string, string> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  const authToken = resolveHeaderValue(config.authToken);
  if (authToken) {
    headers.Authorization = `Bearer ${authToken}`;
  }
  const organizationId = resolveHeaderValue(config.organizationId);
  if (organizationId) {
    headers["x-organization-id"] = organizationId;
  }
  return headers;
}

export function createClient(config: ClientConfig) {
  const { baseUrl, serverId, env = "dev", getClientId } = config;

  /**
   * Subscribe to Live Query
   */
  async function subscribeLiveQuery(
    spec: QuerySpec
  ): Promise<SubscribeResponse> {
    const connectionId = getClientId();

    if (!connectionId) {
      throw new Error("Not connected. Call connect() first.");
    }

    const url = `${baseUrl}/api/live-query/subscribe?serverId=${encodeURIComponent(
      serverId
    )}&env=${encodeURIComponent(env)}`;

    const response = await fetch(url, {
      method: "POST",
      headers: buildAuthHeaders(config),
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
  async function unsubscribeLiveQuery(
    subscriptionId: string
  ): Promise<void> {
    const url = `${baseUrl}/api/live-query/subscribe/${subscriptionId}?serverId=${encodeURIComponent(
      serverId
    )}&env=${encodeURIComponent(env)}`;

    const connectionId = getClientId();
    const deleteUrl = connectionId
      ? `${url}&connectionId=${encodeURIComponent(connectionId)}`
      : url;
    const response = await fetch(deleteUrl, {
      method: "DELETE",
      headers: buildAuthHeaders(config),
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
  async function fetchOnce(spec: QuerySpec): Promise<FetchOnceResponse> {
    const url = `${baseUrl}/api/live-query/fetch?serverId=${encodeURIComponent(
      serverId
    )}&env=${encodeURIComponent(env)}`;

    const response = await fetch(url, {
      method: "POST",
      headers: buildAuthHeaders(config),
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
  async function writeLiveMutation(payload: {
    resource: string;
    action: "create" | "update" | "remove";
    data?: any;
    id?: string;
  }): Promise<void> {
    const connectionId = getClientId();

    if (!connectionId) {
      throw new Error("Not connected. Call connect() first.");
    }

    const url = `${baseUrl}/api/live-query/write?serverId=${encodeURIComponent(
      serverId
    )}&env=${encodeURIComponent(env)}`;

    const response = await fetch(url, {
      method: "POST",
      headers: buildAuthHeaders(config),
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

