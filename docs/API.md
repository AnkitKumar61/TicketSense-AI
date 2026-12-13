# TicketSense API

The browser calls the same-origin `/api` prefix. Vite proxies it to Express on port 4000. All paths below are relative to that prefix except for the internal classifier.

## Sessions and errors

Send JSON with `Content-Type: application/json` for every write, including an empty object on logout. Register or log in to receive an eight-hour HttpOnly, SameSite=Strict JWT cookie scoped to `/api`. Clients must retain cookies. Production enables Secure cookies and requires HTTPS. An account version check invalidates existing sessions on logout and administrative access changes. The API reads current roles from MongoDB. Login and registration share a rate limit of 40 attempts per IP per 15 minutes.

Errors use `{"error":"message"}`. Expect 400 for validation, 401 for missing or expired sessions, 403 for forbidden operations, 404 for missing or inaccessible tickets, 409 for conflicting changes, 413 for large bodies, 429 for throttling and 503 for an unavailable evaluation service. Request bodies are limited to 32 KiB.

| Method and path | Access | Input and result |
| --- | --- | --- |
| POST /register | Public | name, email, password. Creates a customer and starts a session (201). |
| POST /login | Public | email, password. Returns the user and starts a session. |
| GET /me | Signed in | Current profile without password or session version. |
| POST /logout | Signed in | Empty JSON object. Clears cookie and invalidates existing sessions (204). |
| GET /tickets | Signed in | Newest update first. Summaries omit messages, description and review history. |
| POST /tickets | Customer | subject (3–140 characters), description (8–5,000). Returns the created ticket (201). |
| GET /tickets/:id | In scope | Ticket, customer, assignee and message history. Internal predictions and reviews are hidden from customers. |
| POST /tickets/:id/messages | In scope | text (1–5,000 characters). Appends a public reply (201). |
| PATCH /tickets/:id | Staff | One operation per call. Claim, status or category, as shown below. |
| GET /departments | Staff | Category vocabulary and all team mappings. |
| GET /admin/users | Admin | User directory including roles and active status. |
| PATCH /admin/users/:id | Admin | role, active, department (ObjectId for agents, null otherwise). Cannot edit own access. |
| POST /admin/departments | Admin | name, categories array. Creates a department (201). |
| PATCH /admin/departments/:id | Admin | Replace name and categories. Duplicate assignments conflict. |
| GET /admin/analytics | Admin | Counts grouped by category, status and unresolved department, plus review and routing decision counts. |
| GET /admin/metrics | Admin | Current artifact's evaluation report including confusion matrices. |

Use MongoDB `_id` values in URLs, not the short display code. Names must contain 2–60 characters. Passwords require at least 10 characters and at most 72 UTF-8 bytes. Account roles are `customer`, `agent` and `admin`.

## Example workflow

A signed-in customer submits a ticket.

```http
POST /api/tickets
Content-Type: application/json

{"subject":"Missing invoice","description":"Can you send me a copy of my invoice?"}
```

Customers see their own tickets. Agents see their assignments, their department's unclaimed tickets and unclaimed manual reviews. Admins see every ticket. An agent must claim before replying or changing routing. A competing claim can return 404 or 409. Refresh before retrying.

```http
PATCH /api/tickets/:id
Content-Type: application/json

{"claim":true}
```

A staff member confirms or corrects routing in a separate request. This preserves the original prediction. A transfer to another department releases the previous agent when needed.

```http
PATCH /api/tickets/:id
Content-Type: application/json

{"category":"INVOICE"}
```

```http
POST /api/tickets/:id/messages
Content-Type: application/json

{"text":"I have sent the invoice to your registered address."}
```

```http
PATCH /api/tickets/:id
Content-Type: application/json

{"status":"Resolved"}
```

Allowed states are `Open`, `In progress` and `Resolved`. An agent reply moves an open ticket to In progress. A customer reply reopens it. Unreviewed tickets cannot be resolved.

## Internal FastAPI service

Keep this service on a private interface. Express sends the subject and description together. The classifier has no direct database access. Interactive OpenAPI documentation is available at [localhost port 8000](http://127.0.0.1:8000/docs).

| Method and path | Result |
| --- | --- |
| POST /predict | Accepts `{"text":"I want a refund"}` (1–5,200 characters). Returns category and confidence between 0 and 1. Empty normalized text returns null category and zero confidence. |
| GET /metrics | Returns the report bundled with the loaded classifier. |

FastAPI returns 422 on malformed input and 503 when the artifact is missing. Express waits up to 3.5 seconds for predictions. A timeout, invalid prediction, missing mapping or service failure sends the ticket to manual review. The customer still receives a ticket ID.
