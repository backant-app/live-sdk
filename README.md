# @backant-app/live-sdk

Type-safe, real-time Live Query SDK for Backant applications with optional application auth (`Bearer` token + `x-organization-id`) support.

## Install

```bash
npm install @backant-app/live-sdk
```

## Quick Start

```ts
import { createLiveSDK } from "@backant-app/live-sdk";

export type LiveModels = {
  note: {
    fields: "id" | "title" | "status";
    filters: { status?: "open" | "done" };
    orderBy: "createdAt" | "updatedAt";
    maxLimit: 50;
    __result: {
      id: string;
      title: string;
      status: string;
      createdAt: string;
      updatedAt: string;
    };
  };
};

export const { defineQuery, useLive, useFetch, fetchQuery } =
  createLiveSDK<LiveModels>({
    baseUrl: "https://api.backant.app",
    serverId: "my-server",
    env: "dev",
    // Optional: bridge directly from @backant-app/auth-sdk
    // authToken: () => auth.getAccessToken(),
    // organizationId: () => auth.getOrganizationId(),
  });
```

### Use in React Components

```tsx
const q = defineQuery("note", { status: "open" })
  .fields(["id", "title"])
  .orderBy("createdAt", "desc")
  .limit(10);

const { data, loading, error } = useLive(q);
```

If the connection drops, for example while the server restarts, `useLive` reconnects and subscribes again by itself. The last data stays on screen in the meantime. `watchFlowRun` does not reconnect; call it again if its stream ends early.

### Live Flow Run SSE (`watchFlowRun`)

```ts
import { watchFlowRun } from "@backant-app/live-sdk";

const sub = watchFlowRun({
  baseUrl: "https://api.backant.app",
  serverId: "my-server",
  env: "dev",
  runId: "flow_123",
  streamToken: "<streamToken-from-execute>",
  resolveAssets: true,
  onEvent: (event) => {
    console.log(event.type, event.data);
  },
});

// Later: sub.close();
```

## License

MIT
