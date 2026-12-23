# Idempotency: System Design

> **In one line:** an operation is **idempotent** if doing it **twice has the same effect as doing it once**. In distributed systems, requests get **repeated** (double-clicks, retries after timeouts, redelivered messages), so anything that moves money, creates orders or books seats **must be made safe to repeat**, usually with an **idempotency key**.

### Recommended resources

- 📝 **Stripe Engineering: [Designing robust and predictable APIs with idempotency](https://stripe.com/blog/idempotency)**, the classic article on idempotency keys.
- 📄 **Stripe docs: [Idempotent requests](https://docs.stripe.com/api/idempotent_requests)**: how a real payments API behaves (header, key expiry, replayed responses).
- 🎥 **roadmap.sh: [How Idempotency Works](https://roadmap.sh/videos/how-idempotency-prevents-duplicate-payments)**: a short video on retrying a payment without double-charging.
- 🔎 More videos: [YouTube search: idempotency keys payments](https://www.youtube.com/results?search_query=idempotency+keys+payments+system+design)

---

## Table of contents

1. [Explain it simply](#1-explain-it-simply)
2. [What idempotency means](#2-what-idempotency-means)
3. [Why duplicate requests happen](#3-why-duplicate-requests-happen)
4. [The core problem: timeouts are ambiguous](#4-the-core-problem-timeouts-are-ambiguous)
5. [Idempotency keys](#5-idempotency-keys)
6. [Server-side logic, step by step](#6-server-side-logic-step-by-step)
7. [Handling concurrent duplicates (the double-click race)](#7-handling-concurrent-duplicates-the-double-click-race)
8. [Code: a tested idempotency-key handler](#8-code-a-tested-idempotency-key-handler)
9. [Other ways to make operations idempotent](#9-other-ways-to-make-operations-idempotent)
10. [Payment processing end to end](#10-payment-processing-end-to-end)
11. [Messages and events: exactly-once effect](#11-messages-and-events-exactly-once-effect)
12. [Orders and booking systems](#12-orders-and-booking-systems)
13. [From the frontend's point of view](#13-from-the-frontends-point-of-view)
14. [More points worth knowing](#14-more-points-worth-knowing)
15. [Common mistakes and misconceptions](#15-common-mistakes-and-misconceptions)
16. [How it connects to other topics](#16-how-it-connects-to-other-topics)
17. [Cheat sheet / revision](#17-cheat-sheet--revision)

---

## 1. Explain it simply

> 🛗 **Elevator button vs light switch.**
>
> - Pressing the elevator's **"floor 5"** button three times is the same as pressing it once: the elevator goes to floor 5. **Idempotent.**
> - Pressing a **toggle light switch** twice undoes what you wanted. **Not idempotent.**

> 🧾 **Ordering food with an order number.** You call a restaurant: "This is order **#A17**, one pizza." The line drops, so you call again: "Order **#A17**, one pizza." Because you gave the **same order number**, they say "we already have #A17" and make **one** pizza. Without the number, you might get two.
>
> That order number is an **idempotency key**.

---

## 2. What idempotency means

**Definition:** an operation is idempotent if applying it once or many times leaves the system in the **same state**. In maths: `f(f(x)) = f(x)`. For example, `abs(abs(-5)) = abs(-5) = 5`.

![Idempotent vs not](images/01-idempotent-vs-not.svg)

### HTTP methods

| Method | Idempotent? | Safe (read-only)? | Why |
|---|---|---|---|
| `GET`, `HEAD`, `OPTIONS` | ✅ | ✅ | Only reads |
| `PUT` | ✅ | ❌ | "Set the resource to exactly this", so repeating sets the same thing |
| `DELETE` | ✅ | ❌ | Deleted once or three times, it's gone (later calls may return `404`, but the **state** is the same) |
| `POST` | ❌ | ❌ | "Create something new / do an action": repeating creates more |
| `PATCH` | ❌ (not guaranteed) | ❌ | `{ "name": "A" }` is idempotent, `{ "op": "increment" }` isn't |

> ⚠️ **Idempotent ≠ same response.** The second `DELETE` may return `404` instead of `204`. Idempotency is about the **effect on the server**, not identical responses. (Idempotency-key systems go further and **replay the exact same response**.)

### Absolute vs relative changes

| Idempotent ✅ (absolute) | Not idempotent ❌ (relative) |
|---|---|
| `SET balance = 400` | `SET balance = balance - 100` |
| `status = 'shipped'` | `retry_count = retry_count + 1` |
| "Add item 7 to cart **as quantity 2**" | "Add one more of item 7" |

---

## 3. Why duplicate requests happen

Duplicates are **normal**, not rare bugs:

| Source | Example |
|---|---|
| **The user** | Double-clicks "Pay", refreshes the page, presses back and resubmits |
| **Client retries** | A request times out, and the app (or React Query, or an SDK) retries |
| **Infrastructure retries** | Load balancers, proxies and service meshes retry failed requests |
| **Mobile networks** | A request is sent, the network switches from WiFi to 4G, and the app retries |
| **Message queues** | Kafka/SQS deliver **at least once**: a consumer crash before acknowledging → redelivery |
| **Webhooks** | Payment providers resend webhooks until you return `2xx`; your `200` may get lost |
| **Cron / batch jobs** | A job crashes halfway and is re-run from the start |

> 🧠 **Design assumption:** *every* request and message may arrive **more than once**. The question is only whether your system handles it.

---

## 4. The core problem: timeouts are ambiguous

![Timeout ambiguity](images/02-timeout-ambiguity.svg)

When a request **times out**, the client can't tell which of these happened:

1. **Lost on the way in:** nothing happened, so retrying is safe.
2. **Server crashed mid-way:** maybe a partial effect.
3. **Response lost on the way back:** **the payment went through**, and a naive retry charges again.

The client **has** to retry (otherwise case 1 loses the payment), but retrying is only safe if the **server can recognise a repeat**. That's exactly what idempotency keys do.

---

## 5. Idempotency keys

**Idea:** the client attaches a **unique ID for this logical operation** to the request. The server remembers which IDs it has already processed and **returns the saved result** instead of doing the work again.

```http
POST /v1/payments
Idempotency-Key: 6f1c2a8e-3b0d-4c4e-9a51-2f7d8c0e1b9a
Content-Type: application/json

{ "orderId": "ord_42", "amount": 4999, "currency": "INR" }
```

![Idempotency key flow](images/03-key-flow.svg)

**Rules for the key:**

| Rule | Why |
|---|---|
| **Generated by the client**, usually a UUID v4 (`crypto.randomUUID()`) | Only the client knows "this is the same attempt" |
| **One key per logical operation** (one checkout attempt) | Retries of that attempt reuse it |
| **Reuse the SAME key for every retry** | That's the whole point |
| **New key for a genuinely new operation** | E.g. the user changes the cart and pays again |
| Can also be a **natural ID** you already have | E.g. `order_id`, or `checkout_session_id` |

**What Stripe does** (from its docs): idempotency keys are supported on `POST` requests. The **status code and body of the first request** are saved, and later requests with the same key get that saved result, **including errors**. Reusing a key with **different parameters** is rejected, and keys can be removed once they are **at least 24 hours old**.

---

## 6. Server-side logic, step by step

![Server logic](images/04-server-logic.svg)

1. **Read the key** from the header. Required for unsafe endpoints like payments.
2. **Atomically claim it:** insert `{key, request_hash, status: in_progress}` in one step, using a unique constraint or Redis `SET NX`.
3. **If the claim succeeded (new key):** do the work, then **save the response** with the key and mark it `done`.
4. **If the key already exists:**
   - **Different request body** (hash mismatch) → `422`: the key was reused for a different request.
   - **Still `in_progress`** → `409 Conflict`: "already processing, try again shortly".
   - **`done`** → **return the saved response**. No work is done.
5. **Expire old keys** (e.g. after 24 hours to 7 days) to keep the table small.

### The storage table

```sql
CREATE TABLE idempotency_keys (
  key           TEXT PRIMARY KEY,          -- or (user_id, key) to scope keys per user
  request_hash  TEXT NOT NULL,             -- sha256 of method + path + body
  status        TEXT NOT NULL,             -- 'in_progress' | 'done'
  response_code INT,
  response_body JSONB,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
```

> 💡 **Scope keys per user/account** (`PRIMARY KEY (user_id, key)`), so one client can't collide with or read another client's saved responses.

### What if the server crashes mid-way?

- The key stays `in_progress`, and retries get `409` forever.
- **Fix:** record **when** it started. If it has been `in_progress` longer than a timeout, a recovery job checks the real outcome (e.g. **ask the payment provider**) and completes or resets the key.
- Even better, keep the key update and the business change in the **same database transaction**, so they can't disagree. For multi-step flows, Stripe's article describes **"atomic phases" and recovery points**: each step is saved, so a retry resumes from where it stopped.

---

## 7. Handling concurrent duplicates (the double-click race)

Two identical requests can arrive **at the same moment**, before either has saved anything.

![Concurrent race](images/05-concurrent-race.svg)

- ❌ `SELECT` "does the key exist?", then `INSERT`: both requests see "no" and both charge. (It's the same read-then-write race as in the rate limiter note.)
- ✅ **Let the database decide in ONE step:**

```sql
-- PostgreSQL / SQLite
INSERT INTO idempotency_keys (key, request_hash, status)
VALUES ($1, $2, 'in_progress')
ON CONFLICT (key) DO NOTHING;     -- 1 row inserted → you own it; 0 rows → it's a duplicate
```

```bash
# Redis equivalent: only one caller gets "OK"
SET idem:6f1c2a8e… in_progress NX EX 86400
```

---

## 8. Code: a tested idempotency-key handler

Node.js with the built-in `node:sqlite` module, tested with a double-click, a retry and a misuse:

```js
import { DatabaseSync } from 'node:sqlite';
import { createHash } from 'node:crypto';

const db = new DatabaseSync('app.db');
db.exec(`CREATE TABLE IF NOT EXISTS idempotency_keys (
  key TEXT PRIMARY KEY, request_hash TEXT NOT NULL, status TEXT NOT NULL,
  response TEXT, created_at INTEGER NOT NULL)`);

const hash = (body) => createHash('sha256').update(JSON.stringify(body)).digest('hex');

export async function handlePayment(key, body) {
  if (!key) return { status: 400, body: { error: 'Idempotency-Key header required' } };
  const reqHash = hash(body);

  // 1. claim the key atomically (PRIMARY KEY makes this race-safe)
  const claimed = db.prepare(
    `INSERT INTO idempotency_keys (key, request_hash, status, created_at)
     VALUES (?, ?, 'in_progress', ?) ON CONFLICT(key) DO NOTHING`
  ).run(key, reqHash, Date.now()).changes === 1;

  if (!claimed) {
    const row = db.prepare('SELECT * FROM idempotency_keys WHERE key = ?').get(key);
    if (row.request_hash !== reqHash) return { status: 422, body: { error: 'Key reused with different parameters' } };
    if (row.status === 'in_progress') return { status: 409, body: { error: 'Request with this key is still in progress' } };
    return JSON.parse(row.response);                               // 2. replay the saved response
  }

  // 3. first time: do the work, then save the response under the key
  try {
    const result = await chargeCard(body, { idempotencyKey: key });  // pass the key downstream too!
    const response = { status: 201, body: result };
    db.prepare(`UPDATE idempotency_keys SET status = 'done', response = ? WHERE key = ?`)
      .run(JSON.stringify(response), key);
    return response;
  } catch (err) {
    // Only safe because the provider ALSO dedupes on our key: a retry can't double charge.
    db.prepare('DELETE FROM idempotency_keys WHERE key = ?').run(key);
    return { status: 500, body: { error: 'Payment failed, safe to retry with the same key' } };
  }
}
```

> 📊 **Test results:**
>
> | Scenario | Result |
> |---|---|
> | Two simultaneous requests, key `k-1` (double-click) | `201` and `409` |
> | Retry with `k-1` after the first finished | `201`, **same `pay_1` replayed** |
> | `k-1` with a different amount | `422` |
> | New key `k-2` | `201`, new `pay_2` |
>
> **Card charged once per real attempt.**

---

## 9. Other ways to make operations idempotent

Idempotency keys are the general-purpose tool. Often the **data model itself** can make things idempotent:

| Technique | Example | Why it works |
|---|---|---|
| **Use absolute values** | `PUT /cart/items/7 {quantity: 2}` instead of "add one" | Same final state every time |
| **Unique constraints on business keys** | `UNIQUE (order_id)` on `payments`; `UNIQUE (show_id, seat_no)` on `bookings` | The database rejects the second insert |
| **Upserts** | `INSERT … ON CONFLICT (id) DO UPDATE` | Create-or-update gives the same result when repeated |
| **Conditional state transitions** | `UPDATE orders SET status='paid' WHERE id=? AND status='pending'` | Only the first call changes anything; the rest affect 0 rows |
| **Optimistic concurrency / versions** | `UPDATE … WHERE id=? AND version=7`, HTTP `If-Match: <ETag>` | A replayed old request no longer matches |
| **Client-generated IDs** | Client sends `id: uuid` when creating a resource; `PUT /orders/{uuid}` | Creating the same ID twice is a no-op or conflict |
| **Dedup table for messages** | `processed_events(event_id PRIMARY KEY)` | Skip events already handled |

---

## 10. Payment processing end to end

![Payment flow](images/06-payment-flow.svg)

**A robust checkout:**

1. **Browser:** generate an idempotency key **once per checkout attempt**, disable the Pay button while it's pending, and reuse the key on retries.
2. **API:** dedupe on the key. Create the order with a `UNIQUE` order ID, and track payment as a **state machine** (`pending → authorised → paid → refunded`). Only allow valid transitions.
3. **Payment provider:** **pass a key to the provider too** (Stripe, Razorpay and Adyen support idempotency keys). If your server crashes after charging but before saving, your retry is deduped **at the provider**.
4. **Webhooks:** the provider confirms with a webhook that **can arrive more than once, or out of order**. Store processed `event.id`s, and make updates conditional: `… WHERE status = 'pending'`.
5. **Reconciliation:** a daily job compares your records with the provider's, as the last safety net.

> 💰 **Money rule of thumb:** every step that touches money is **(a)** deduplicated by a key or unique constraint, **(b)** a conditional state transition, and **(c)** recorded in an append-only ledger you can reconcile.

---

## 11. Messages and events: exactly-once effect

Message brokers usually give **at-least-once delivery**: a consumer that crashes before acknowledging gets the message **again**.

![Exactly once](images/07-exactly-once.svg)

- **Exactly-once delivery** over a network is practically impossible in general.
- **Exactly-once effect** is achievable: **at-least-once delivery + idempotent consumers**.
- Put the **dedupe record and the business change in the same transaction**, so they succeed or fail together.
- Kafka's "exactly-once semantics" (idempotent producers + transactions) covers Kafka-to-Kafka pipelines. Side effects in **other** systems (sending an email, charging a card) still need idempotent handling.

---

## 12. Orders and booking systems

| System | Duplicate risk | Idempotent design |
|---|---|---|
| **E-commerce order** | Double order on double-click | Idempotency key per checkout + `UNIQUE (checkout_session_id)` |
| **Movie / flight / hotel booking** | Same seat sold twice; one user booking twice | `UNIQUE (show_id, seat_id)`; seat **hold** with expiry; key per booking attempt |
| **Inventory** | Stock decremented twice by a redelivered event | Processed-event table + conditional `UPDATE … WHERE stock > 0` |
| **Notifications / emails** | Same email sent 3 times | Store `(user_id, notification_id)` before sending; skip if present |
| **Wallet / balance transfer** | Money moved twice | Ledger entries keyed by transfer ID (`UNIQUE (transfer_id)`), never `balance = balance - x` from a retried request alone |

---

## 13. From the frontend's point of view

The frontend is where most duplicates **start**, and it holds the key.

```js
// Generate the key ONCE per checkout attempt and reuse it for every retry
const idempotencyKeyRef = useRef(crypto.randomUUID());

const pay = useMutation({
  mutationFn: (payload) =>
    fetch('/api/payments', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Idempotency-Key': idempotencyKeyRef.current },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(15000),
    }).then((r) => {
      if (!r.ok) throw Object.assign(new Error('Payment failed'), { status: r.status });
      return r.json();
    }),
  retry: (count, err) => (err.status === undefined || err.status >= 500 || err.status === 409) && count < 3,
  onSuccess: () => { idempotencyKeyRef.current = crypto.randomUUID(); }, // next purchase = new key
});

<button disabled={pay.isPending} onClick={() => pay.mutate(cart)}>Pay ₹49.99</button>;
```

**Checklist:**

- **Disable the button** while the request is pending. It helps, but it isn't enough on its own: refreshes and retries still happen.
- Generate the key **when the attempt starts** (or when the checkout page loads), **not inside the retry loop**.
- **New key when the operation changes** (different cart or amount). The server rejects a reused key with a different body anyway.
- Persist the key (e.g. `sessionStorage`) if the user might **refresh mid-payment**, so the resubmit is recognised.
- Use the **Post/Redirect/Get** pattern after form submits, so refresh doesn't resubmit.
- Show **"Payment processing…"** for a `409` instead of an error, and poll the order status.

---

## 14. More points worth knowing

### Idempotency vs deduplication vs exactly-once

| Term | Meaning |
|---|---|
| **Idempotency** | Property of an operation: repeating it is harmless |
| **Deduplication** | Mechanism: detect and drop repeats (keys, processed-ID tables) |
| **Exactly-once** | Goal: each logical action takes effect once, achieved via at-least-once delivery + idempotency/dedup |

### Choosing key retention

Keep keys **at least as long as clients may retry**: typically 24 hours to a few days. Too short, and a late retry is treated as new. Too long, and storage grows. Expire them with a TTL (Redis `EX`) or a cleanup job.

### Where to store keys

- **Same database as the business data:** you can update the key and the effect in **one transaction**. This is the safest option.
- **Redis:** fast and has built-in TTLs, but the key and the effect can't commit together. It's fine as a fast first-line duplicate check, with a database unique constraint as the final guard.

### Which endpoints need keys?

Any **non-idempotent `POST`** with real-world side effects: payments, transfers, orders, bookings, sending messages, creating accounts. Reads, `PUT`s and `DELETE`s are already idempotent.

---

## 15. Common mistakes and misconceptions

| Mistake / myth | Reality |
|---|---|
| "Disabling the button prevents duplicates." | Refreshes, network retries, proxies and back-button resubmits still happen. Enforce it on the **server**. |
| Generating a new key on every retry | Then every retry looks new → double charge. Generate once per attempt. |
| Check-then-insert for the key | Race: two concurrent requests both pass. Use an atomic insert or a unique constraint. |
| Storing the key in one system and the effect in another | A crash between them causes inconsistency. Same transaction where possible, plus pass the key downstream. |
| Not passing the key to the payment provider | Your server crashes after charging → your retry charges again at the provider. |
| Ignoring request-body mismatch | A buggy client reuses a key for a different amount and gets a wrong replayed result. Hash and compare. |
| Not scoping keys per user | Users could collide or read each other's replayed responses. |
| `balance = balance - 100` in a retried handler | Relative updates double-apply. Use ledger entries keyed by a transfer ID, or conditional updates. |
| Treating webhooks as exactly-once | Providers retry webhooks. Dedupe on `event.id`. |
| "Idempotent means the response is identical." | Idempotency is about server **state**. Key-based systems additionally replay the response. |

---

## 16. How it connects to other topics

- **Circuit breakers and retries:** retries are only safe for idempotent operations. Idempotency keys are what make retrying a `POST` safe (see [circuit breakers and retries](../08-circuit-breaker-retries/circuit-breaker-and-retries.md)).
- **Eventual consistency:** async replication and event-driven microservices redeliver messages, so idempotent consumers are what keep replicas and services correct (see [eventual consistency](../06-eventual-consistency/eventual-consistency.md)).
- **Rate limiting:** both have the same race (read-then-write) and the same fix (one atomic operation in Redis or the database) (see [rate limiting](../03-rate-limiting/rate-limiter.md)).
- **WebSockets:** reconnecting clients resend messages, so give chat messages a client-generated ID to dedupe (see [WebSockets](../05-websockets/websockets.md)).
- **Database indexing:** unique indexes (`UNIQUE (order_id)`, `UNIQUE (show_id, seat_id)`) are a powerful idempotency tool, enforced by the database itself (see [database indexing](../07-database-indexing/database-indexing.md)).
- **Object storage (S3):** `PUT` of the same key is naturally idempotent (it overwrites with the same bytes), and conditional writes (`If-None-Match: *`) give "create only once" (see [object storage](../02-object-storage-s3/object-storage-s3.md)).

---

## 17. Cheat sheet / revision

```text
DEFINITION  doing it N times = doing it once (same server STATE) · f(f(x)) = f(x)
HTTP        GET/HEAD/OPTIONS/PUT/DELETE idempotent · POST (and often PATCH) not
            absolute ("set to 400") is idempotent · relative ("minus 100") is not
DUPLICATES  double-click · refresh · client/proxy retries · at-least-once queues · webhook resends
CORE ISSUE  timeout = lost request? crashed mid-way? lost response? → can't tell → must retry safely
KEY         client UUID per logical operation, header Idempotency-Key, SAME key for every retry
SERVER      atomic claim (INSERT … ON CONFLICT DO NOTHING / SET NX) →
            new: do work, save status+body · done: replay · in_progress: 409 · body differs: 422
            scope per user · hash the request · expire after ~24 h+ · recover stuck in_progress
ATOMICITY   key + effect in ONE transaction · pass the key to downstream (payment provider)
OTHER WAYS  UNIQUE constraints · upserts · conditional updates (WHERE status='pending') · versions/ETags
PAYMENTS    key per checkout · state machine · provider key · dedupe webhooks by event.id · reconcile
MESSAGES    exactly-once EFFECT = at-least-once delivery + idempotent consumer (processed_ids in same tx)
FRONTEND    key once per attempt (useRef / sessionStorage) · disable button · new key for new purchase
```

### 30-second interview answer

> "Because requests can be repeated (double-clicks, retries after timeouts, at-least-once queues, webhook resends), every state-changing endpoint with side effects must be idempotent. For payments, the client sends an Idempotency-Key: a UUID generated once per checkout attempt and reused on every retry. The server atomically claims the key with a unique constraint. A new key means doing the work and storing the response; a repeat means returning the stored response, a 409 if it's still in progress, or a 422 if the body differs. Keys are scoped per user and expire after about a day. We pass the key to the payment provider too, dedupe webhooks by event ID, and use conditional state transitions and unique constraints so the database itself enforces 'only once'."

### Self-check questions

1. Define idempotency. Is `DELETE` idempotent if the second call returns `404`?
2. Which is idempotent: `balance = 400` or `balance = balance - 100`? Why does it matter?
3. List four sources of duplicate requests.
4. A payment request times out. What three things might have happened, and why does that force us to use idempotency keys?
5. Who generates the idempotency key, when, and when should a new one be generated?
6. Walk through the server logic for a new key, a completed key, an in-progress key, and a reused key with a different body.
7. Why is "SELECT then INSERT" unsafe for claiming a key? What's the fix?
8. Why pass the idempotency key on to the payment provider as well?
9. How do you get an "exactly-once effect" from an at-least-once message queue?
10. How would you prevent the same seat from being booked twice?
