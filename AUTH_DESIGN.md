# Authentication Design

## Overview

Replace the current plain-text password + localStorage auth with a secure JWT-based system with role-based access control.

## Current Implementation (To Be Replaced)

```javascript
// Current - INSECURE
const { data: users, error } = await supabaseClient
  .from('users')
  .select("*")
  .eq("username", username)
  .eq("password", password);

// Session stored as plain JSON in localStorage
localStorage.setItem('currentUser', JSON.stringify(userData));
```

**Problems:**
- Plain-text passwords in database
- No password hashing
- No session expiry
- No token-based auth
- localStorage user object can be easily tampered with
- No role-based access control
- No registration system

## Target Implementation

### User Roles

| Role | Description |
|------|-------------|
| `admin` | Full access: create, edit, delete, restore, approve delete requests, manage users, manage invitations |
| `member` | Limited access: create, edit, request delete |

### Registration Flow (Invite-Only)

Registration requires a valid invitation code. Public registration is not allowed. The invitation code is never stored as plain text — only its SHA-256 hash is persisted.

```
Admin generates invitation code
        │
        ▼
Server creates human-readable code: BUCA-A1B2-C3D4
Server stores SHA-256 hash of code
Server shows plain code to admin ONCE
        │
        ▼
Admin shares code with member (via encrypted chat, etc.)
        │
        ▼
Member visits registration page
Member enters: username, password, invitation code
        │
        ▼
Server hashes submitted code with SHA-256
Server compares hash against stored code_hash:
  ├── Hash matches? → No → Error: "Invalid invitation code"
  ├── Code expired? → Yes → Error: "Invitation code has expired"
  ├── Code already used? → Yes → Error: "Invitation code already used"
  └── All valid → Proceed
        │
        ▼
Create user account (role = 'member')
Mark invitation code as used (used_by, used_at)
        │
        ▼
Return success → Member can now log in
```

#### POST /api/auth/register

```
Request:
{
  "username": "member1",
  "password": "<your-password>",
  "invitationCode": "BUCA-A1B2-C3D4"
}

Response (201):
{
  "message": "Registration successful",
  "user": {
    "id": "uuid",
    "username": "member1",
    "role": "member"
  }
}

Response (400):
{
  "error": "Invalid or expired invitation code"
}
```

### Invitation Code Management (Admin Only)

#### POST /api/auth/invitations

Create a new invitation code. The plain code is returned exactly once in the response and is never stored in the database.

```
Request:
Headers: { Authorization: "Bearer <adminAccessToken>" }
Body:
{
  "expiresInDays": 30
}

Response (201):
{
  "code": "BUCA-A1B2-C3D4",
  "expiresAt": "2026-07-23T12:00:00Z"
}
```

**Security note:** The plain code is only visible in this response. The admin must save or share it immediately. Subsequent GET requests will only return metadata (expiry, usage status), not the plain code.

#### GET /api/auth/invitations

List all invitation codes with their status. Plain codes are never returned.

```
Response (200):
{
  "data": [
    {
      "id": "uuid",
      "createdBy": "admin_username",
      "usedBy": "member_username",
      "usedAt": "2026-06-20T10:30:00Z",
      "expiresAt": "2026-07-23T12:00:00Z",
      "isActive": false
    },
    {
      "id": "uuid",
      "createdBy": "admin_username",
      "usedBy": null,
      "usedAt": null,
      "expiresAt": "2026-08-01T12:00:00Z",
      "isActive": true
    }
  ]
}
```

### Password Hashing (bcrypt)

```javascript
const bcrypt = require('bcrypt');
const saltRounds = 12;

// Registration
const hash = await bcrypt.hash(password, saltRounds);

// Verification
const isValid = await bcrypt.compare(password, user.password_hash);
```

### JWT Token Flow

```
Login Request
     │
     ▼
Validate credentials (bcrypt.compare)
     │
     ▼
Generate Access Token (short-lived, 15 min)
  - Includes user role in payload
Generate Refresh Token (long-lived, 7 days)
     │
     ▼
Store Refresh Token hash in refresh_tokens table
     │
     ▼
Return { accessToken, refreshToken, user }
```

### Token Structure

**Access Token:**
```json
{
  "sub": "user-uuid",
  "username": "budii",
  "role": "admin",
  "iat": 1712345678,
  "exp": 1712346578
}
```

**Refresh Token:**
```json
{
  "sub": "user-uuid",
  "jti": "token-uuid",
  "iat": 1712345678,
  "exp": 1712950478
}
```

### Permission Middleware

```javascript
function authorize(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required' });
    }
    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        error: 'Insufficient permissions',
        requiredRole: allowedRoles.join(' or '),
        yourRole: req.user.role
      });
    }
    next();
  };
}

// Usage in routes
router.post('/moments', authenticateToken, authorize('admin', 'member'), momentsController.create);
router.delete('/moments/:id', authenticateToken, authorize('admin'), momentsController.delete);
router.post('/auth/invitations', authenticateToken, authorize('admin'), invitationsController.create);
router.get('/delete-requests', authenticateToken, authorize('admin'), deleteRequestsController.list);
router.post('/delete-requests/:id/approve', authenticateToken, authorize('admin'), deleteRequestsController.approve);
```

### Delete Approval Workflow

```
Member clicks "Delete" on a moment
        │
        ▼
Check user role:
  ├── Admin → Direct soft delete
  └── Member → Create delete request
        │
        ▼
INSERT INTO delete_requests (moment_id, requested_by, reason)
        │
        ▼
Admin reviews pending requests
        │
        ├── Approves → UPDATE moments SET deleted_at = NOW()
        └── Rejects  → UPDATE delete_requests SET status = 'rejected'
```

### Server-Side Invitation Code Generation

```javascript
const crypto = require('crypto');

// Generate human-readable code: BUCA-XXXX-XXXX
function generateInvitationCode() {
  const part1 = crypto.randomBytes(2).toString('hex').toUpperCase();
  const part2 = crypto.randomBytes(2).toString('hex').toUpperCase();
  return `BUCA-${part1}-${part2}`;
}

// Hash code for storage
function hashCode(code) {
  return crypto.createHash('sha256').update(code).digest('hex');
}

// On creation
const plainCode = generateInvitationCode();
const codeHash = hashCode(plainCode);
// Store codeHash in database
// Return plainCode to admin ONCE

// On registration verification
const submittedHash = hashCode(submittedCode);
const match = await db.query(
  'SELECT * FROM invitation_codes WHERE code_hash = $1',
  [submittedHash]
);
```

### Client-Side Implementation

```javascript
async function attemptLogin() {
  const username = loginUsername.value.trim();
  const password = loginPassword.value.trim();
  if (!username || !password) {
    showToast('Please enter username and password', 'error');
    return;
  }
  try {
    const response = await fetch(`${API_BASE}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password })
    });
    if (!response.ok) throw new Error('Invalid credentials');
    const data = await response.json();
    localStorage.setItem('accessToken', data.accessToken);
    localStorage.setItem('refreshToken', data.refreshToken);
    localStorage.setItem('tokenExpiry', Date.now() + data.expiresIn * 1000);
    localStorage.setItem('currentUser', JSON.stringify(data.user));
    currentUser = data.user;
    isAdminMode = data.user.role === 'admin';
    loginModal.classList.add('hidden');
    updateUserUI(data.user.username);
    showToast(`Welcome back, ${data.user.displayName || data.user.username}!`, 'success');
  } catch (error) {
    showToast('Login failed: ' + error.message, 'error');
  }
}
```

## Security Considerations

1. **Access Token Lifetime**: 15 minutes
2. **Refresh Token Lifetime**: 7 days with rotation
3. **Invitation Codes**: Hashed with SHA-256, never stored as plain text
4. **Password Hashing**: bcrypt with 12 rounds
5. **Rate Limiting**: 5 login attempts per minute per IP
6. **HTTPS Only**: All auth endpoints require TLS
7. **Role Enforcement**: Server-side middleware, never trust client-side role
</｜｜DSML｜｜parameter>
<task_progress>- [x] Update SERVER_MAPLE.md
- [x] Update DATABASE_SCHEMA.md
- [x] Update AUTH_DESIGN.md (code_hash for invitations)
- [ ] Update API_DESIGN.md
- [ ] Update README.md
- [ ] Update DEPLOYMENT.md
- [ ] Update MIGRATION_FROM_SUPABASE.md
</task_progress>
</write_to_file>