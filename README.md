# Cybership Take-Home

Small TypeScript service that wraps the UPS Rating API and returns normalized shipping rates.

## How to run

```bash
npm install
npm test
```

No UPS key is required for tests. Tests use a fake HTTP client.

If you want to run against UPS later, create a .env file from `.env.example`.

## What this includes

- UPS OAuth client-credentials token flow
- Token caching + refresh before expiry
- Rate request mapping from internal types to UPS payload
- Rate response mapping back to internal quote types
- Structured errors (auth, rate limit, network, bad response)
- Integration tests with stubbed HTTP responses

## What I would add next

- More integration tests (token refresh, timeout, malformed JSON)
- Strong runtime validation for UPS response shape
- More UPS service code mappings
- Real fetch-based HTTP client implementation
