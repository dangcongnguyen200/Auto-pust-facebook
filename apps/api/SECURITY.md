# Security Documentation - AMA Publishing Enterprise 6.0

## Token Storage Strategy

**Recommended: httpOnly Cookie + Memory Access Token**

- **Access token**: Stored in React state/context only (never in localStorage)
  - Prevents XSS attacks from stealing the token
  - Token is sent to backend via httpOnly cookie on each request
  - Backend sets cookie via `Set-Cookie` header

- **Refresh token**: Stored in httpOnly cookie by backend
  - Cannot be accessed by JavaScript → immune to XSS
  - Rotated automatically on 401 response
  - Invalidated on `/auth/logout` endpoint

- **Why this strategy?**
  - XSS is the most common vulnerability in SPAs
  - httpOnly cookies prevent token theft via `document.cookie`
  - Memory-only access tokens minimize the impact of any breach
  - Backend can immediately invalidate compromised refresh tokens

**Fallback (if httpOnly not feasible): localStorage + CSP**

- **Access token**: Stored in localStorage (with risk warning)
  - Add comment: `// ⚠️ RISK: Accessible via document.cookie if XSS exists`
  - Implement Content Security Policy (CSP) to reduce XSS risk
  - Regular security audits required

- **Refresh token**: Same as recommended strategy (httpOnly cookie)

## CORS Configuration

- **Allowed origins**: Read from `CORS_ORIGINS` environment variable
  - Format: `http://localhost:3000,http://localhost:3001`
  - Never use `'*'` when `credentials: true`
- **Credentials**: `true` (required for httpOnly cookies)
- **Methods**: GET, POST, PUT, PATCH, DELETE, OPTIONS
- **Exposed headers**: `Set-Cookie` (so frontend can see cookie responses)

## CSRF Protection (Double-Submit Cookie Pattern)

- **Mechanism**:
  1. On login success: Backend sets `csrfToken` cookie (httpOnly: false, random 32 bytes)
  2. Backend returns `csrfToken` in response body
  3. Frontend stores cookie AND sends `X-CSRF-Token` header on state-changing requests
  4. Backend middleware compares `X-CSRF-Token` header with `csrfToken` cookie
  5. Mismatch → 403 Forbidden

- **Exempt routes**: `/auth/login`, `/auth/register`, `/auth/refresh`
- **Applied to**: All POST, PUT, PATCH, DELETE requests

## CSP (Content Security Policy)

- **defaultSrc**: `'self'`
- **styleSrc**: `'self' 'unsafe-inline'` (required for Tailwind/Twind)
- **scriptSrc**: `'self'`
- **frameSrc**: `'self'`
- **imgSrc**: `'self' data: https:`
- **Why CSP?**: Reduces XSS risk, even if token storage falls back to localStorage

## Rotation & Key Management

- **JWT_SECRET**: Rotate periodically via environment variable
- **refreshToken**: Auto-rotated on each 401 response
- **CSRF token**: Regenerated on each login
- **Monitoring**: Log all authentication failures and token rotations

## Environment Variables

| Variable | Description | Required |
|----------|-------------|----------|
| `CORS_ORIGINS` | Comma-separated list of allowed origins | Yes |
| `AUTH_REFRESH_COOKIE_MAX_AGE` | Refresh token max age in seconds | Yes |
| `AUTH_ACCESS_TOKEN_TTL` | Access token TTL in seconds | Yes |
| `CSRF_COOKIE_MAX_AGE` | CSRF cookie max age in seconds | Yes |

## Commands for Security Testing

```bash
# Test CORS rejection of evil origin
curl -H "Origin: http://evil.com" http://localhost:3001/api/auth/me -v

# Test CSRF token requirement
curl -X POST http://localhost:3001/api/content -b cookies.txt  # Without X-CSRF-Token → 403
curl -X POST http://localhost:3001/api/content -b cookies.txt -H "X-CSRF-Token: valid-token"  # With valid token → 200

# Test httpOnly cookie
# In DevTools → Application → Cookies → refreshToken should have HttpOnly checked

# Test CSP
curl -I http://localhost:3000  # Should have Content-Security-Policy header
```