# @internal/live-sdk

Type-safe, real-time query SDK for Live Query system.

## Installation

```bash
npm install @internal/live-sdk
```

Or via Git:

```json
{
  "dependencies": {
    "@internal/live-sdk": "git+ssh://git@github.com/frknrhn/live-sdk.git"
  }
}
```

## Usage

### 1. Define Your LiveModels Contract

```typescript
export type LiveModels = {
  podcast: {
    fields: "id" | "title" | "status";
    filters: { status?: "pending" | "completed" };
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
```

### 2. Initialize SDK

```typescript
import { createLiveSDK } from "@internal/live-sdk";

export const { defineQuery, useLive, useFetch, fetchQuery } =
  createLiveSDK<LiveModels>({
    baseUrl: import.meta.env.VITE_API_URL,
    serverId: "my-server",
    env: "prod",
  });
```

### 3. Use in Components

```typescript
const q = defineQuery("podcast", { status: "completed" })
  .fields(["id", "title"])
  .orderBy("createdAt", "desc")
  .limit(10);

const { data, loading, error } = useLive(q);
// data[0].id     → ✅ (fields'ta var)
// data[0].title  → ✅ (fields'ta var)
// data[0].status → ❌ Type error (fields'ta yok)
```

## API

### `createLiveSDK<TModels>(config)`

Creates a new SDK instance with the given configuration.

**Config:**
- `baseUrl: string` - Base URL for API
- `serverId: string` - Server ID
- `env?: string` - Environment (default: "dev")

**Returns:**
- `defineQuery` - Type-safe query builder
- `useLive` - Real-time subscription hook
- `useFetch` - One-shot fetch hook
- `fetchQuery` - One-shot fetch function

## Development

```bash
npm run build
npm run clean
```

## License

Private - Internal use only

