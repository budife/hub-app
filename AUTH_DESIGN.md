# Authentication Design

## Overview

JWT-based authentication with role-based access control. Registration is open; new users are created with `role='member'` and `approval_status='pending'`, requiring admin approval to become `active`/`approved`. Optional OAuth Google integration for social login.

## User Roles

| Role | Description |
|------|-------------|
| `admin` | Full access: manage approvals, users, posts, view analytics |
| `member` | Full access: create/edit/delete posts, react to posts, view feed |

**Approval status** (separate column): `pending` | `active` | `approved` | `rejected` | `banned`. Only `active` or `approved` may log in.

## Registration Flow (Open + Approval)

```
User visits registration page
        │
        ▼
User enters: username, password, displayName (optional), email (optional)
        │
        ▼
Server validates input (bcrypt hash password, cost 12)
Server creates user with role='member', approval_status='pending'
        │
        ▼
Admin receives approval request in admin panel
Admin approves or rejects user
        │
        ├─ Approve → approval_status='active' (can now login)
        │
        └─ Reject → approval_status='rejected'
```

### POST /api/auth/register

```json
Request:
{
  "username": "newuser",
  "password": "<your-password>",
  "displayName": "New User" (optional),
  "email": "user@example.com" (optional)
}

Response (201):
{
  "message": "Registration successful. Awaiting admin approval.",
  "user": {
    "id": "uuid",
    "username": "newuser",
    "displayName": "New User",
    "role": "member",
    "approvalStatus": "pending"
  }
}

Response (400): { "error": { "code": "VALIDATION_ERROR", "message": "..." } }
Response (409): { "error": { "code": "CONFLICT", "message": "Username is already taken" } }
```

## OAuth (Google)

Optional social login. Automatically creates user with `role='member'`, `approval_status='pending'` on first sign-in.

### GET /api/oauth/status

Public capability probe — lets the UI hide the Google button when credentials are absent.

```json
Response (200): { "google": false }
```

### GET /api/oauth/google

Initiates Google OAuth flow. Returns auth URL if configured; 503 if not.

```json
Response (200): { "authUrl": "https://accounts.google.com/o/oauth2/v2/auth?..." }
Response (503): { "error": { "message": "Google OAuth not configured" } }
```

Placeholder values (`CHANGEME`, `<...>`, `***`) count as unconfigured.

### GET /api/oauth/google/callback

Google callback handler. On first sign-in: creates pending user, redirects to `/pending`. On subsequent: logs in existing user, sets auth cookies, redirects to `/feed`.

## Admin Approval Flow

### GET /api/admin/approvals

Lists all pending users (`approval_status='pending'`). Requires admin role.

```json
Response (200):
{
  "approvals": [
    {
      "id": "uuid",
      "username": "newuser",
      "displayName": "New User",
      "email": "user@example.com",
      "createdAt": "2026-12-12T06:00:00Z",
      "source": "registration|oauth"
    }
  ]
}
```

### PATCH /api/admin/approvals/:id/approve

Approves user. Sets `approval_status='active'`. User can now login.

```json
Request: {}
Response (200): { "data": { "id": "uuid", "userId": "uuid", "status": "approved", "approvedBy": "uuid", "approvedAt": "..." } }
Response (404): { "error": { "message": "Approval not found" } }
Response (409): { "error": { "message": "User is no longer pending" } }
```

### PATCH /api/admin/approvals/:id/reject

Rejects user. Sets `approval_status='rejected'`.

```json
Request: { "reason": "optional rejection reason" }
Response (200): { "data": { "id": "uuid", "status": "rejected", "reason": "...", "rejectedAt": "..." } }
Response (404): { "error": { "message": "Approval not found" } }
```

## Login Flow

### POST /api/auth/login

```json
Request:
{ "username": "member1", "password": "<your-password>" }

Response (200):
{
  "accessToken": "eyJhbG...NiIs...",
  "refreshToken": "eyJhbG...NiIs...",
  "user": { "id": "uuid", "username": "member1", "displayName": "Member One", "role": "member" }
}

Response (401): { "error": { "code": "UNAUTHORIZED", "message": "Invalid credentials" } }
Response (403): { "error": { "code": "ACCOUNT_NOT_APPROVED", "message": "Akun Anda masih menunggu persetujuan admin" } }
```

Rate limited: 30 req / 15 min per IP.

## Token Management

### JWT Structure

**Access Token** (900 s / 15 min)
- Payload: `{ sub: uuid, username, role, exp, iat }`
- Used as Bearer token in Authorization header, or httpOnly cookie
- Short-lived

**Refresh Token** (604800 s / 7 days)
- Payload: `{ sub: uuid, exp, iat }`
- Stored in DB (hashed) for revocation tracking
- httpOnly cookie only

### POST /api/auth/refresh

```json
Request: { "refreshToken": "..." }  (or cookie)
Response (200): { "accessToken": "..." }
Response (401): { "error": { "code": "UNAUTHORIZED", "message": "Refresh token expired or invalid" } }
```

Rate limited: 120 req / 15 min per IP.

### GET /api/auth/me

Fetches current user info. Works with Bearer token **or** httpOnly cookie (mounted with `optionalAuthenticate`).

```json
Response (200):
{ "id": "uuid", "username": "member1", "displayName": "Member One", "role": "member" }
Response (401): { "error": { "code": "UNAUTHORIZED", "message": "Unauthorized" } }
```

### POST /api/auth/logout

Invalidates refresh token (revokes session). Accepts token in body or cookie.

```json
Request: { "refreshToken": "..." }  (optional if cookie)
Response (200): { "message": "Logged out" }
```

## Deprecated: Invitation System

Replaced by open registration + admin approval. Old invite endpoints return HTTP 410 (Gone) with:

```json
{ "error": { "message": "Invite verification is deprecated", "replacement": "Google OAuth + admin approval (POST /api/oauth/google, GET /api/admin/approvals)" } }
```

Headers:
- `Deprecation: true`
- `Sunset: Wed, 31 Dec 2026 23:59:59 GMT`
- `Link: </api/admin/approvals>; rel="successor-version"`

Affected endpoints:
- `GET /api/invites/verify?token=...`
- `GET /api/invites`
- `POST /api/invites`
- `DELETE /api/invites/:id`

## Security

- **Passwords**: bcrypt cost 12
- **Tokens**: HS256 (JWT)
- **CORS**: Restricted to `FRONTEND_URL` env var
- **Rate limiting** (`api/src/middleware/rate-limit.ts`):
  - `POST /login` — 30 req / 15 min per IP
  - `POST /register` — 10 req / hour per IP
  - `POST /refresh` — 120 req / 15 min per IP
  - `POST /change-password` — 10 req / 15 min per IP
  - `GET /verify` — 60 req / 15 min per IP
- **Rate limiter IP source**: **last** entry of `X-Forwarded-For` (the value Nginx Proxy Manager appends). Reading the first entry let a caller rotate a spoofed header and reset its own bucket.
- **Session isolation**: Each user gets unique refresh token stored in DB
- **HTTPS Only**: All auth endpoints require TLS in production
- **Role Enforcement**: Server-side middleware validates role, never trust client
