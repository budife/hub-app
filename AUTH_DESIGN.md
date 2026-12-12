# Authentication Design

## Overview

JWT-based authentication with role-based access control. Registration is open; new users are created as `pending` and require admin approval to become `member`. Optional OAuth Google integration for social login.

## User Roles

| Role | Description |
|------|-------------|
| `admin` | Full access: manage approvals, create/edit/delete posts, view analytics |
| `member` | Full access: create/edit/delete posts, react to posts, view feed |
| `pending` | No access to feed/posts; awaiting admin approval |

## Registration Flow (Open + Approval)

```
User visits registration page
        │
        ▼
User enters: username, password, displayName (optional)
        │
        ▼
Server validates input (bcrypt hash password)
Server creates user with role = 'pending'
        │
        ▼
Admin receives approval request in /admin/approvals panel
Admin approves or rejects user
        │
        ├─ Approve → user.role = 'member' (can now login)
        │
        └─ Reject → user deleted or marked 'rejected'
```

### POST /api/auth/register

```json
Request:
{
  "username": "newuser",
  "password": "<your-password>",
  "displayName": "New User" (optional)
}

Response (201):
{
  "message": "Registration successful. Awaiting admin approval.",
  "user": {
    "id": "uuid",
    "username": "newuser",
    "displayName": "New User",
    "role": "pending"
  }
}

Response (400):
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Username must be 3-50 characters"
  }
}

Response (409):
{
  "error": {
    "code": "CONFLICT",
    "message": "Username is already taken"
  }
}
```

## OAuth (Google)

Optional social login. Automatically creates user as `pending` on first sign-in.

### GET /api/oauth/google

Initiates Google OAuth flow. Redirects to Google login if configured.

```json
Response (200):
{
  "authUrl": "https://accounts.google.com/o/oauth2/v2/auth?..."
}

Response (503):
{
  "error": {
    "message": "Google OAuth not configured",
    "hint": "Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in .env"
  }
}
```

### GET /api/oauth/google/callback

Google callback handler. Called by Google after user authenticates.

```
On first sign-in:
  → Creates user with role = 'pending'
  → Triggers admin approval flow
  → Redirects to login with message: "Account created, awaiting approval"

On subsequent:
  → Logs in existing user (any role)
  → Redirects to /feed with accessToken
```

## Admin Approval Flow

### GET /api/admin/approvals

Lists all pending users (role='pending'). Requires admin role.

```json
Response (200):
{
  "approvals": [
    {
      "id": "uuid",
      "username": "newuser",
      "displayName": "New User",
      "createdAt": "2026-12-12T06:00:00Z",
      "source": "registration|oauth"
    },
    {
      "id": "uuid2",
      "username": "googler",
      "displayName": "googler@gmail.com",
      "createdAt": "2026-12-12T05:30:00Z",
      "source": "oauth"
    }
  ]
}

Response (401):
{
  "error": "Authentication required"
}

Response (403):
{
  "error": "Insufficient permissions (admin only)"
}
```

### PATCH /api/admin/approvals/:id/approve

Approves user. Sets role='member'. User can now login.

```json
Request: {}

Response (200):
{
  "id": "uuid",
  "username": "newuser",
  "role": "member",
  "approvedAt": "2026-12-12T06:05:00Z"
}

Response (404):
{
  "error": "Approval not found"
}

Response (409):
{
  "error": "User is no longer pending"
}
```

### PATCH /api/admin/approvals/:id/reject

Rejects user. Marks as 'rejected' (or deletes).

```json
Request:
{
  "reason": "User provided inappropriate email" (optional)
}

Response (200):
{
  "id": "uuid",
  "username": "newuser",
  "status": "rejected",
  "reason": "User provided inappropriate email",
  "rejectedAt": "2026-12-12T06:05:00Z"
}

Response (404):
{
  "error": "Approval not found"
}
```

## Login Flow

### POST /api/auth/login

```json
Request:
{
  "username": "member1",
  "password": "<your-password>"
}

Response (200):
{
  "accessToken": "eyJhbGciOiJIUzI1NiIs...",
  "refreshToken": "eyJhbGciOiJIUzI1NiIs...",
  "user": {
    "id": "uuid",
    "username": "member1",
    "displayName": "Member One",
    "role": "member"
  }
}

Response (401):
{
  "error": {
    "code": "INVALID_CREDENTIALS",
    "message": "Invalid username or password"
  }
}

Response (403):
{
  "error": {
    "code": "USER_PENDING",
    "message": "User account is pending admin approval"
  }
}
```

## Token Management

### JWT Structure

**Access Token** (900 seconds / 15 min)
- Payload: `{ userId, username, role, exp, iat }`
- Used for API requests (Bearer token in Authorization header)
- Issued on login, expires quickly

**Refresh Token** (604800 seconds / 7 days)
- Payload: `{ userId, exp, iat }`
- Used to issue new access tokens
- Stored in DB for revocation tracking

### POST /api/auth/refresh

Refreshes expired access token using refresh token.

```json
Request:
{
  "refreshToken": "eyJhbGciOiJIUzI1NiIs..."
}

Response (200):
{
  "accessToken": "eyJhbGciOiJIUzI1NiIs..."
}

Response (401):
{
  "error": {
    "code": "INVALID_TOKEN",
    "message": "Refresh token expired or invalid"
  }
}
```

### GET /api/auth/me

Fetches current user info. Requires valid accessToken.

```json
Response (200):
{
  "id": "uuid",
  "username": "member1",
  "displayName": "Member One",
  "role": "member",
  "createdAt": "2026-12-01T00:00:00Z"
}

Response (401):
{
  "error": "Authentication required"
}
```

### POST /api/auth/logout

Invalidates refresh token (revokes session).

```json
Request:
{
  "refreshToken": "eyJhbGciOiJIUzI1NiIs..."
}

Response (200):
{
  "message": "Logged out"
}
```

## Deprecated: Invitation System

Replaced by open registration + admin approval. Old invite endpoints return HTTP 410 (Gone) with:

```json
{
  "error": {
    "message": "Invite verification is deprecated",
    "replacement": "Google OAuth + admin approval (POST /api/oauth/google, GET /api/admin/approvals)"
  }
}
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

- **Passwords**: bcrypt with salt rounds = 12
- **Tokens**: HS256 (JWT)
- **CORS**: Restricted to `FRONTEND_URL` env var
- **Rate limiting**: 5 requests/minute per IP on login/register
- **Session isolation**: Each user gets unique refresh token stored in DB
- **HTTPS Only**: All auth endpoints require TLS in production
- **Role Enforcement**: Server-side middleware validates role, never trust client
