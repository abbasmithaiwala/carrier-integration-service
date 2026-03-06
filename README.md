# Carrier Integration Service

A multi-carrier shipping rate service built with TypeScript, following a hexagonal (ports & adapters) architecture. Currently integrates with UPS; adding FedEx, USPS, or DHL requires no changes to existing code.

---

## Overview

This service exposes a `RateService` that accepts a `RateRequest` and returns normalized `RateQuote[]` from one or all registered carriers. The public API is a clean barrel of domain types and the service orchestrator — all carrier-specific wire formats stay internal.

---

## Design Decisions

**Adapter pattern (`ICarrierAdapter`)**
Each carrier is an adapter implementing a single port interface. The `RateService` only knows about the interface, never concrete carrier classes. Adding a new carrier is purely additive.

**Zod for runtime validation and type inference**
Types are inferred from Zod schemas (`z.infer<>`). No duplicate interface declarations. Validation runs at runtime boundaries (config load, incoming `RateRequest`, outgoing UPS response), catching bad data with structured errors.

**Dependency injection throughout**
`UpsAdapter` takes a `UpsRatingClient`, `UpsRatingClient` takes an `AxiosInstance`, `RateService` takes `ICarrierAdapter[]`. This makes every layer independently testable without module mocking.

**Pure mapper functions**
`UpsRatingMapper` contains only pure functions with no I/O or side effects. Tests are straightforward input/output assertions — no stubs needed.

**Token inflight deduplication**
`UpsTokenManager` stores the in-flight `Promise<string>`. Concurrent requests that arrive when no valid token exists all await the same single fetch, preventing token-endpoint stampedes.

**`Promise.allSettled` for multi-carrier fan-out**
When `getRates()` is called without a specific `carrierId`, the `RateService` fans out to all adapters using `Promise.allSettled`. One carrier failing does not fail the whole response, successes are aggregated and per-carrier failures are logged.

---

## Architecture

```
src/
├── config/                          # Zod-validated env config (fail-fast at startup)
├── domain/
│   ├── types.ts                     # Zod schemas + inferred TS types
│   └── errors.ts                    # Typed error hierarchy with factory methods
├── carriers/
│   ├── ICarrierAdapter.ts           # Port interface (the extensibility contract)
│   └── ups/
│       ├── UpsAdapter.ts            # Implements ICarrierAdapter
│       ├── index.ts                 # Wiring factory (only place deps are assembled)
│       ├── auth/
│       │   └── UpsTokenManager.ts   # OAuth: acquire, cache, refresh, inflight dedup
│       ├── http/
│       │   └── UpsHttpClient.ts     # Axios + auth interceptor + error normalization
│       └── rating/
│           ├── UpsRatingTypes.ts    # UPS wire types (never exported externally)
│           ├── UpsRatingMapper.ts   # Pure functions: domain <-> UPS payload
│           └── UpsRatingClient.ts   # HTTP call wrapper
├── services/
│   └── RateService.ts               # Multi-carrier orchestrator
└── index.ts                         # Public barrel (clean exports only)

tests/
├── fixtures/                        # Realistic JSON payloads from UPS API docs
├── unit/                            # Pure function + isolated unit tests
└── integration/                     # End-to-end with stubbed HTTP
```

**Layer responsibilities:**

| Layer | Responsibility |
|-------|---------------|
| `domain/` | Shared types and errors; no carrier logic |
| `config/` | Env validation; fails at startup with a readable message |
| `carriers/ICarrierAdapter.ts` | The only contract `RateService` depends on |
| `carriers/ups/` | All UPS-specific logic; internal types never escape |
| `services/` | Orchestration only; no carrier knowledge |
| `src/index.ts` | Public API surface; no internal types leaked |

---

## Running the Project

```bash
# 1. Install dependencies
pnpm install

# 2. Configure environment
cp .env.example .env
# Edit .env and fill in UPS_CLIENT_ID, UPS_CLIENT_SECRET, UPS_ACCOUNT_NUMBER

# 3. Run tests
pnpm test

# 4. Build
pnpm build

# 5. Test with coverage report
pnpm test:coverage

# 6. Type-check only (no emit)
pnpm typecheck
```

---

## Adding a New Carrier

1. **Implement `ICarrierAdapter`** — create `src/carriers/fedex/FedExAdapter.ts`:
   ```ts
   import type { ICarrierAdapter } from '../ICarrierAdapter.js';
   import type { RateRequest, RateQuote } from '../../domain/types.js';

   export class FedExAdapter implements ICarrierAdapter {
     readonly carrierId = 'FEDEX';
     constructor(private readonly ratingClient: FedExRatingClient) {}
     async getRates(request: RateRequest): Promise<RateQuote[]> { ... }
   }
   ```

2. **Create a wiring factory** — `src/carriers/fedex/index.ts`:
   ```ts
   export function createFedExAdapter(config: Config): FedExAdapter { ... }
   ```

3. **Register in `RateService`**:
   ```ts
   const rateService = new RateService([
     createUpsAdapter(config),
     createFedExAdapter(config),
   ]);
   ```

No existing files are modified. The new carrier is automatically included in multi-carrier fan-out.

---

## Environment Variables

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `UPS_CLIENT_ID` | ✅ | — | UPS OAuth client ID |
| `UPS_CLIENT_SECRET` | ✅ | — | UPS OAuth client secret |
| `UPS_ACCOUNT_NUMBER` | ✅ | — | UPS shipper account number |
| `UPS_BASE_URL` | ❌ | `https://onlinetools.ups.com` | UPS API base URL |
| `UPS_TOKEN_URL` | ❌ | `https://onlinetools.ups.com/security/v1/oauth/token` | UPS OAuth token endpoint |
| `HTTP_TIMEOUT_MS` | ❌ | `10000` | Request timeout in milliseconds |
| `HTTP_MAX_RETRIES` | ❌ | `3` | Maximum retry attempts |

The service fails fast with a readable error message if any required variable is missing.

---

## What I Would Add Given More Time

- **Redis/distributed token cache** — `UpsTokenManager` currently caches in-process memory. In a multi-instance deployment, each instance fetches its own token. A shared Redis cache with atomic `SET NX PX` would eliminate redundant fetches across the fleet.

- **Exponential backoff with jitter** — retryable errors (`NETWORK_TIMEOUT`, `RATE_LIMIT`, `5xx`) currently surface immediately. An Axios retry interceptor with `min(cap, base * 2^attempt) + random(0, jitter)` would make the service resilient to transient failures without all instances hammering the downstream API at the same time.

- **Label creation and tracking** — `ICarrierAdapter` already has slots commented for `createLabel()` and `trackShipment()`. Implementing these follows the same pattern: wire types → mapper → HTTP client → adapter method.

- **FedEx adapter skeleton** — a second adapter would prove the extensibility pattern in practice and surface any accidental coupling to UPS-specific behaviour in the `RateService`.

- **OpenAPI spec generation from Zod schemas** — `zod-to-openapi` or `@asteasolutions/zod-to-openapi` can derive a full OpenAPI 3.1 document from the existing schemas, giving consumers a typed HTTP contract for free.

- **Structured logging with correlation IDs** — each `getRates()` call should emit structured JSON logs (carrier, duration, quote count, or error code) tagged with a `correlationId` that flows through all layers, enabling distributed tracing.
