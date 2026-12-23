# WebSockets: System Design

> **In one line:** a WebSocket is **one long-lived connection** where **both the browser and the server can send messages at any time**, with no request/response back-and-forth. It is used for chat, live dashboards, multiplayer games, collaborative editors and notifications.

---

## Table of contents

1. [Explain it simply](#1-explain-it-simply)
2. [The problem: HTTP can't push](#2-the-problem-http-cant-push)
3. [WebSocket basics](#3-websocket-basics)
4. [The opening handshake (HTTP Upgrade)](#4-the-opening-handshake-http-upgrade)
5. [Design detail 1: the magic key and GUID](#5-design-detail-1-the-magic-key-and-guid)
6. [Design detail 2: why reuse HTTP at all?](#6-design-detail-2-why-reuse-http-at-all)
7. [Design detail 3: client-to-server masking](#7-design-detail-3-client-to-server-masking)
8. [Frames: what actually goes over the wire](#8-frames-what-actually-goes-over-the-wire)
9. [Design detail 4: ports 80 and 443](#9-design-detail-4-ports-80-and-443)
10. [Design detail 5: no built-in multiplexing](#10-design-detail-5-no-built-in-multiplexing)
11. [Choosing: polling vs SSE vs WebSocket vs others](#11-choosing-polling-vs-sse-vs-websocket-vs-others)
12. [Code: browser client + Node.js server](#12-code-browser-client--nodejs-server)
13. [Scaling WebSockets in system design](#13-scaling-websockets-in-system-design)
14. [Security checklist](#14-security-checklist)
15. [Common mistakes and misconceptions](#15-common-mistakes-and-misconceptions)
16. [How it connects to other topics](#16-how-it-connects-to-other-topics)
17. [Cheat sheet / revision](#17-cheat-sheet--revision)

---

## 1. Explain it simply

> 📮 **HTTP is like sending letters.** You write to the server, and the server writes back. The server can **only reply**; it can never write to you first.
>
> 📞 **A WebSocket is like a phone call.** You dial once (the handshake). After that, the line stays open and **either side can talk whenever it wants**, until someone hangs up.

The rest of this note is details on top of that picture:

- **How the call gets set up:** it starts as a normal HTTP request that asks to "upgrade".
- **Why some odd rules exist:** the magic key and masking protect old network equipment that doesn't understand WebSockets.
- **How to run millions of open calls** across many servers.

---

## 2. The problem: HTTP can't push

Imagine building a chat app with plain HTTP. When your friend sends a message, **the server has no way to tell your browser**: HTTP only lets the browser ask and the server answer.

Developers worked around it:

![Polling vs long polling vs WebSocket](images/01-polling-vs-websocket.svg)

| Technique | How it works | Problem |
|---|---|---|
| **Short polling** | Ask every few seconds: "anything new?" | Most answers are "nothing": wasted requests, bandwidth and server CPU. Messages are also delayed by up to one polling interval. |
| **Long polling** | Ask, and the server **holds the request open** until it has data, then replies. The client immediately asks again. | Better, but every message still costs a full HTTP request/response with headers, plus reconnect churn. |
| **WebSocket** | Open **one connection** and keep it. Both sides send whenever they want. | The connection is long-lived and **stateful**, which makes scaling different (section 13). |

---

## 3. WebSocket basics

- **Full duplex:** both directions at the same time, independently.
- **One TCP connection** stays open for minutes or hours.
- URLs: `ws://` (plain, port 80) and **`wss://`** (over TLS, port 443). **Always use `wss://` in production.**
- Messages are **text (UTF-8) or binary**, with only **2–14 bytes** of framing overhead each, vs hundreds of bytes of HTTP headers per polling request.
- Standardised in **RFC 6455** (2011). Every modern browser has the `WebSocket` API built in.

---

## 4. The opening handshake (HTTP Upgrade)

WebSockets don't invent a new way to connect. They **start as a normal HTTP GET** that asks the server to switch protocols:

![Upgrade handshake](images/02-upgrade-handshake.svg)

1. The browser sends `GET /chat` with `Upgrade: websocket`, `Connection: Upgrade` and a random `Sec-WebSocket-Key`.
2. If the server agrees, it replies **`101 Switching Protocols`** with a matching `Sec-WebSocket-Accept`.
3. From then on, the **same TCP connection** carries WebSocket frames, not HTTP.

If the server returns anything other than 101 (e.g. `401`, `403`, `404`), the WebSocket fails to open. This is the point to **authenticate** the user (section 14).

---

## 5. Design detail 1: the magic key and GUID

Why send a random key, only for the server to send back a different string?

![Key and accept](images/03-accept-key.svg)

**How the accept value is computed:**

```js
const crypto = require('crypto');
const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11'; // fixed in the spec

function acceptFor(key) {
  return crypto.createHash('sha1').update(key + GUID).digest('base64');
}

acceptFor('dGhlIHNhbXBsZSBub25jZQ=='); // → 's3pPLMBiTxaQ9kYGzzhZRbK+xOo=' (the RFC's own example)
```

**Why it exists:**

1. **Defeats caching proxies.** Some networks have "transparent" proxies (ISP or corporate) that cache HTTP responses. If a proxy cached one user's `101` response and replayed it to another user, that user would think they had a WebSocket when they didn't. Because the key is random per connection, a replayed response has the **wrong accept value** and the browser rejects it.
2. **Proves the server really speaks WebSocket.** A random HTTP server that doesn't understand WebSocket can't produce the right value by accident, so it can't be tricked into accepting a WebSocket connection.

> ⚠️ **It's not authentication or encryption.** Anyone can compute it, and the GUID is just an arbitrary string the spec authors picked. It is a **freshness check**, nothing more.

---

## 6. Design detail 2: why reuse HTTP at all?

Starting from HTTP was a deliberate, practical choice:

- **Same ports (80/443):** it works through firewalls and proxies that only allow web traffic (section 9).
- **Same infrastructure:** existing web servers, load balancers, TLS certificates, cookies and URLs just work.
- **Same connection:** once upgraded, there is **no second connection or extra handshake**, just one HTTP round trip on top of the normal TCP/TLS setup.

### About "the handshake warms up TCP"

Some videos (including the one these notes come from) claim the HTTP upgrade "warms up TCP slow start" and that a custom protocol would "pay slow start twice". **That isn't accurate**, so here is the precise version:

- **TCP slow start:** a new TCP connection starts by sending a small amount of data, then grows its sending window as acknowledgements come back.
- **Slow start happens once per TCP connection,** whatever protocol runs on top. A custom protocol on its own TCP connection would also pay it once, not twice.
- **The upgrade request is a few hundred bytes,** and modern TCP already starts with a window of about 10 packets (~14 KB), so the handshake barely grows it.

**The real performance win** is that the connection is **long-lived**: you pay TCP setup, TLS setup and slow start **once**, then reuse the warm connection for thousands of messages. Polling, by contrast, can repeatedly pay for new requests or connections. (One nuance: after a long idle period, Linux by default shrinks the window again, so a busy connection stays fastest.)

---

## 7. Design detail 3: client-to-server masking

Every frame **from the browser** must be XOR-ed with a random 4-byte key. Frames **from the server** must not be. Why the asymmetry?

![Masking](images/04-masking.svg)

**The attack it prevents (cache poisoning):**

1. A malicious web page opens a WebSocket to a server the attacker controls.
2. It sends bytes crafted to look exactly like an HTTP request or response, e.g. one for `jquery.js`.
3. An **old proxy in the middle** that doesn't understand WebSockets reads those bytes as HTTP and **caches the attacker's content** under that URL.
4. Every later user behind that proxy who requests `jquery.js` gets the attacker's code.

**The fix:** the **browser** (not the page's JavaScript) picks a fresh random mask for every frame. The attacker's script can't predict what bytes will actually appear on the wire, so it **can't craft fake HTTP**.

**Why only client → server?** The attacker's code runs in **browsers** (any web page can open a WebSocket). Server code is under the site owner's control, not the attacker's, so there's nothing to defend against in that direction.

> ⚠️ Masking is **not encryption**: the key is sent in the frame itself. For privacy, use `wss://` (TLS).

---

## 8. Frames: what actually goes over the wire

After the handshake, data travels as **frames**:

![Frame format](images/05-frame.svg)

**Control frames you should know:**

| Frame | Purpose |
|---|---|
| **Ping / Pong** | Heartbeat: "are you still there?" Detects dead connections and stops idle timeouts from closing the socket. Browsers answer pings automatically. |
| **Close** | Graceful shutdown with a status code. `1000` = normal, `1001` = going away (e.g. server restart). `1006` = closed abnormally without a close frame; you only see it locally, it is never sent. |

Large messages can be split into **fragments** (`FIN = 0` until the last piece).

---

## 9. Design detail 4: ports 80 and 443

![Ports and firewalls](images/06-ports-firewall.svg)

- Corporate firewalls often **block everything except web ports** 80 and 443.
- WebSockets use those same ports and **start as an ordinary HTTP request**, so they pass where a custom protocol on port 9000 would be blocked.
- **Prefer `wss://` (443):** with TLS, middleboxes can't see or interfere with the traffic, so connections succeed much more reliably than plain `ws://`.

---

## 10. Design detail 5: no built-in multiplexing

The WebSocket protocol is just one pipe of messages. It has no concept of separate **streams** inside one connection.

![Multiplexing](images/07-multiplexing.svg)

- **Naive approach:** one socket per feature. Each costs extra handshakes, server memory and reconnect logic.
- **What apps actually do:** **one socket per tab**, with a `type` or `channel` field in each message (libraries like Socket.IO provide rooms and namespaces for this).
- **HTTP/2** multiplexes many independent streams over one TCP connection. For **mostly server → client** updates, **Server-Sent Events (SSE)** over HTTP/2 is often simpler.

> ℹ️ **HTTP/2 Server Push** (mentioned in the video) is something else: it pre-sent files such as CSS, and **major browsers have removed it**. For real-time server push, use **SSE** or WebSockets.

---

## 11. Choosing: polling vs SSE vs WebSocket vs others

| | Direction | Built on | Best for | Watch out |
|---|---|---|---|---|
| **Short polling** | Client asks | Plain HTTP | Rare updates, simplest possible setup | Wasteful, delayed |
| **Long polling** | Server replies when ready | Plain HTTP | Fallback when nothing else works | Reconnect churn |
| **SSE (`EventSource`)** | **Server → client** only | Plain HTTP (stream) | Notifications, live feeds, stock tickers, **LLM token streaming** | Text only; on HTTP/1.1 browsers allow only ~6 connections per domain (fine on HTTP/2) |
| **WebSocket** | **Both ways** | HTTP Upgrade → own framing | Chat, multiplayer games, collaborative editing, trading UIs | Stateful connections are harder to scale |
| **WebTransport** | Both ways, multiple streams | HTTP/3 (QUIC) | Games and media that need low latency and unreliable/unordered data | Newer; browser and infrastructure support still maturing |

**Rule of thumb:**

- Do both sides send often and unpredictably? → **WebSocket**.
- Is it mostly the server pushing updates? → **SSE**. It gets auto-reconnect and normal HTTP auth, and works with existing infrastructure.
- Rare updates and you want the simplest thing? → **Polling** is fine.

---

## 12. Code: browser client + Node.js server

### Browser client with reconnect and backoff

```js
function connect(attempt = 0) {
  const ws = new WebSocket('wss://chat.example.com/ws');

  ws.onopen = () => {
    attempt = 0; // reset backoff after a successful connect
    ws.send(JSON.stringify({ type: 'join', room: '42' }));
  };

  ws.onmessage = (event) => {
    const msg = JSON.parse(event.data);
    if (msg.type === 'chat') render(msg);
  };

  ws.onclose = (event) => {
    if (event.code === 1000) return; // closed on purpose
    // exponential backoff with jitter: 1s, 2s, 4s … capped at 30s
    const delay = Math.min(30000, 1000 * 2 ** attempt) * (0.5 + Math.random() / 2);
    setTimeout(() => connect(attempt + 1), delay);
  };
}

connect();
```

### Node.js server (`ws` library) with heartbeat

```js
const { WebSocketServer } = require('ws');
const wss = new WebSocketServer({ port: 8080 });

wss.on('connection', (ws, req) => {
  ws.isAlive = true;
  ws.on('pong', () => (ws.isAlive = true));

  ws.on('message', (data) => {
    const msg = JSON.parse(data);
    // broadcast to everyone connected to THIS server
    for (const client of wss.clients) {
      if (client.readyState === client.OPEN) client.send(JSON.stringify(msg));
    }
  });
});

// heartbeat: every 30 s ping everyone; drop anyone who didn't answer the last ping
setInterval(() => {
  for (const ws of wss.clients) {
    if (!ws.isAlive) { ws.terminate(); continue; }
    ws.isAlive = false;
    ws.ping();
  }
}, 30000);
```

> The broadcast above only reaches users on **this** server. Section 13 shows how to reach everyone.

---

## 13. Scaling WebSockets in system design

HTTP servers are usually **stateless**: any server can handle any request. WebSocket servers are **stateful**: each open connection lives on **one specific server**, and that changes the design.

![Scaling WebSockets](images/08-scaling.svg)

### Problem 1: users on different servers

Alice is connected to server 1 and Bob to server 2. When Alice sends a message, server 1 has no direct way to reach Bob.

**Fix: a pub/sub backbone** (Redis Pub/Sub, NATS, Kafka):

1. Server 1 **publishes** Alice's message to channel `room:42`.
2. Every server **subscribed** to `room:42` receives it and pushes it to its own connected users.

For 1:1 messages, keep a **presence/session registry** (e.g. in Redis: `user:bob → server-2`) and route the message to the right server.

### Problem 2: load balancing long-lived connections

- The load balancer must support the **Upgrade** header and **long idle timeouts** (e.g. AWS ALB, NGINX with `proxy_set_header Upgrade`). Otherwise it silently drops "idle" sockets after ~60 s. Heartbeats help here too.
- Balancing happens **only when a connection opens**. After a deploy or scale-out, new servers start empty and old ones stay full. Use "least connections" routing, and occasionally ask clients to reconnect elsewhere.
- **Sticky sessions** are needed if you use a long-polling fallback (as Socket.IO does), so every request of one session reaches the same server.

### Problem 3: capacity per server

- Each open connection uses memory (buffers, per-user state) and a file descriptor. One well-tuned server can hold **tens to hundreds of thousands** of mostly idle connections. Raise OS limits (`ulimit -n`).
- Size capacity by **concurrent connections** and **messages per second**, not requests per second.

### Problem 4: deploys and failures

- When a server restarts, **all of its users disconnect at once**, and they all reconnect at the same moment (a **thundering herd**). Clients must use **backoff + jitter** (see the code above).
- **Drain** servers during deploys: stop accepting new connections, send close code `1001`, and let clients reconnect to other servers gradually.
- **Missed messages:** a client that was offline for 10 seconds needs to catch up. Give messages **IDs or sequence numbers** and let the client send "last seen ID" when it reconnects. Store recent messages in a database or stream so they can be replayed.

---

## 14. Security checklist

- ✅ **Use `wss://`** (TLS). Masking is not encryption.
- ✅ **Authenticate during the handshake.** The browser `WebSocket` API **can't set custom headers**, so use a **cookie** (sent automatically), or a **short-lived token** in the URL or in the first message. Reject with `401`/`403` before upgrading.
- ✅ **Check the `Origin` header.** Otherwise any website can open a socket to your server using the victim's cookies (**Cross-Site WebSocket Hijacking**).
- ✅ **Validate every message.** It is untrusted input, just like an HTTP body.
- ✅ **Rate limit messages per connection** and cap message size, so a single client can't flood the server.
- ✅ **Re-check permissions** for long-lived connections (e.g. when a user is removed from a room or logs out).

---

## 15. Common mistakes and misconceptions

| Mistake / myth | Reality |
|---|---|
| "WebSockets are always better than polling." | They cost stateful infrastructure. For rare updates, polling or SSE is simpler. |
| "Masking encrypts my data." | No. The key is in the frame. Only `wss://` encrypts. |
| "`Sec-WebSocket-Accept` authenticates the server." | No. It's a freshness and "speaks WebSocket" check. TLS certificates authenticate the server. |
| Opening a new socket for every feature or component | Use one socket per tab with message types or channels. |
| No heartbeat | Dead connections stay open "forever", and proxies cut idle ones silently. |
| Reconnecting immediately in a loop | Thousands of clients hammer the server at once after an outage. Use backoff + jitter. |
| Broadcasting only to local clients | Users on other servers miss messages. Use pub/sub. |
| Assuming messages are never lost | Disconnects happen. Use message IDs and replay on reconnect. |
| Setting an `Authorization` header in the browser | The browser API can't. Use cookies or a token. |

---

## 16. How it connects to other topics

- **Rate limiting:** limit **messages per second per connection** with a token bucket, just like requests per second for HTTP (see [rate limiting](../03-rate-limiting/rate-limiter.md)).
- **Consistent hashing:** route each **chat room** or **game session** to a specific server, so the users of a room tend to share one server and cross-server traffic drops (see [consistent hashing](../04-consistent-hashing/consistent-hashing.md)).
- **CDN:** many CDNs can proxy WebSocket connections, giving TLS termination close to the user and DDoS protection, but they **don't cache** WebSocket messages (see [CDN](../01-cdn/cdn.md)).
- **Object storage:** don't send big files over the socket. Upload them to S3 with a pre-signed URL and send only the **link** in the chat message (see [object storage](../02-object-storage-s3/object-storage-s3.md)).

---

## 17. Cheat sheet / revision

```text
WHAT        One long-lived TCP connection, full duplex, either side sends anytime
WHY         HTTP can't push → polling (wasteful) / long polling (churn) → WebSocket
HANDSHAKE   GET + Upgrade: websocket + Sec-WebSocket-Key → 101 Switching Protocols + Accept
KEY/ACCEPT  base64(SHA1(key + fixed GUID)) → defeats cached/replayed 101s; NOT security
REUSE HTTP  ports 80/443, existing infra, same connection; real win = long-lived warm connection
            (slow start happens once per TCP connection, not "twice" for custom protocols)
MASKING     client→server XOR with random 4-byte key → blocks proxy cache poisoning; not encryption
FRAMES      2–14 byte header · text/binary · ping/pong heartbeat · close codes 1000/1001
PORTS       80/443 to pass firewalls · use wss://
MULTIPLEX   none built in → one socket + message types; SSE over HTTP/2 for server push
SCALE       stateful → pub/sub (Redis) across servers · LB with Upgrade + long timeouts
            heartbeats · reconnect with backoff+jitter · drain on deploy · message IDs for replay
SECURITY    wss · auth at handshake (cookie/token) · check Origin · validate · rate limit
CHOOSE      both sides chatty → WS · server push only → SSE · rare updates → polling
```

### 30-second interview answer

> "For real-time bidirectional features like chat, I'd use WebSockets: one long-lived connection, upgraded from an HTTP request with a `101` response, so it works on ports 80/443 through firewalls. Connections are stateful, so each WebSocket server publishes incoming messages to a pub/sub layer like Redis, and every server pushes them to its own connected users. The load balancer must support Upgrade and long idle timeouts. Clients send heartbeats, reconnect with exponential backoff and jitter, and resume from the last message ID. We authenticate at the handshake and check the Origin. If updates were only server-to-client, I'd consider SSE instead, since it's simpler."

### Self-check questions

1. Why can't plain HTTP push a chat message to the browser? How do polling and long polling work around it?
2. What do `Upgrade: websocket` and `101 Switching Protocols` do?
3. What problem does `Sec-WebSocket-Key` / `Sec-WebSocket-Accept` solve? Is it a security feature?
4. Why are only client-to-server frames masked?
5. Alice is on server 1 and Bob on server 2. How does Alice's message reach Bob?
6. A server restarts and 50,000 clients reconnect at once. What goes wrong, and how do you prevent it?
7. When would you pick SSE over WebSockets?
