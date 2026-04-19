# URL Shortener API

A SaaS URL shortening service with API key authentication, subscription-based quotas, and click analytics.

## Stack

- **NestJS** + TypeScript (strict mode)
- **TypeORM** + SQLite (dev) / PostgreSQL (prod)
- **class-validator** + class-transformer
- **Swagger** (OpenAPI docs at `/api`)

---

## Setup

### Prerequisites

- Node.js 20+
- npm

### Install

```bash
npm install
```

### Configure environment

```bash
cp .env.example .env
```

Defaults work out of the box for local development (SQLite, port 3000).

### Run (development)

```bash
npm run start:dev
```

- API: `http://localhost:3000`
- Swagger: `http://localhost:3000/api`

### Run with Docker (production)

```bash
docker-compose up --build
```

Uses PostgreSQL automatically.

---

## Running Tests

```bash
# Run unit tests
npm test

# Run with coverage report
npm test -- --coverage
```

Service layer coverage: **100%** on `UserService` and `UrlService` (23 tests).

---

## API Documentation

Full interactive docs at `http://localhost:3000/api` (Swagger UI).

### Authentication

All endpoints except `GET /:shortCode` require:

```
x-api-key: usr_xxxxxxxxxxxxxxxxxxxx
```

---

### Endpoints

#### `POST /user` — Create user

```json
// Request
{ "email": "user@example.com", "plan": "FREE" }

// Response 201
{
  "id": "uuid",
  "email": "user@example.com",
  "apiKey": "usr_xxxxxxxxxxxxxxxxxxxx",
  "plan": "FREE",
  "createdAt": "2026-01-01T00:00:00.000Z"
}
```

---

#### `POST /url/shorten` — Shorten a URL

```json
// Request
{
  "originalUrl": "https://example.com/very/long/url",
  "customCode": "my-link",           // optional, PRO only
  "expiresAt": "2026-12-31T23:59:59Z" // optional
}

// Response 201
{ "shortCode": "abc123", "shortUrl": "http://localhost:3000/abc123" }

// Response 403 — quota exceeded
{ "statusCode": 403, "message": "Monthly quota exceeded. Your FREE plan allows 10 URLs per month" }
```

---

#### `GET /:shortCode` — Redirect

Redirects to the original URL with HTTP `302`. Click is tracked asynchronously.

```json
// Response 404
{ "statusCode": 404, "message": "Short URL not found" }
```

---

#### `GET /url/:shortCode/stats` — Click statistics (PRO only)

```json
// Response 200
{
  "shortCode": "abc123",
  "originalUrl": "https://example.com",
  "totalClicks": 42,
  "clicks": [
    { "id": "uuid", "ip": "1.2.3.4", "userAgent": "Mozilla/5.0", "clickedAt": "..." }
  ]
}

// Response 403
{ "statusCode": 403, "message": "You can only view stats for your own URLs" }
```

---

#### `GET /user/usage` — Monthly quota usage

```json
// Response 200
{ "plan": "FREE", "used": 3, "limit": 10, "remaining": 7 }
```

---

## Plan Limits

| Plan | URLs/month | Analytics |
|------|-----------|-----------|
| FREE | 10        | No        |
| PRO  | 100       | Yes       |

---

## Bonus Features

| Feature | Status |
|---------|--------|
| Swagger / OpenAPI | ✅ |
| URL Expiration (`expiresAt`) | ✅ |
| Custom Short Codes (PRO users) | ✅ |
| Docker + docker-compose | ✅ |

---

## Assumptions & Trade-offs

- **302 vs 301**: `302 Found` is used for redirects — browsers cache `301` permanently, which would bypass the server on repeat visits and break click tracking.
- **SQLite in dev**: Zero-config local setup. PostgreSQL is used in production via Docker Compose.
- **`synchronize: true` in dev**: TypeORM auto-creates tables locally. Disabled in production — migrations should be introduced before going live.
- **Async click tracking**: `setImmediate()` fires the click save after the redirect response is sent, keeping latency minimal.
- **API key format**: `usr_` prefix + 20 random chars via `nanoid`.
- **Short code collision**: Regenerated automatically on conflict (probability is negligible with `nanoid(6)` = 64^6 combinations).
- **Stats ownership**: A user can only view stats for URLs they created. Accessing another user's URL stats returns `403`.
