# Own-profile API

The authenticated own-profile endpoint is `/api/v1/me/profile`.

## Read the signed-in user's profile

`GET /api/v1/me/profile` requires a valid Barkalmo Connect session cookie. It returns the caller's Connect profile, or `profile: null` with `profileReady: false` when Central Account identity has not yet been provisioned into `connect.profiles`.

## Update the signed-in user's profile

`PATCH /api/v1/me/profile` requires:
- a valid Connect session cookie;
- an exact same-origin `Origin` header and same-site Fetch Metadata when supplied;
- `Content-Type: application/json`;
- a JSON body no larger than 8 KiB.

Only `displayName`, `bio`, and `visibility` are accepted. The authenticated session subject is always used as the SQL owner key; callers cannot supply a subject, handle, role, or avatar object key. Display names are trimmed and limited to 1–80 characters, bios to 500 characters, and visibility to `public` or `private`.

Example:

```http
PATCH /api/v1/me/profile
Content-Type: application/json

{"displayName":"Your name","bio":"A short introduction","visibility":"public"}
```

The endpoint updates an existing profile only. It does not silently create a profile or alter Central Account records. If the profile is not provisioned, it returns `404 PROFILE_NOT_PROVISIONED`. If the dedicated Connect database is unavailable, it returns a no-store 503 response. No browser access to the Connect schema is granted by this endpoint.
