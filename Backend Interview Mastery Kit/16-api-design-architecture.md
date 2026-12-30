# 16. API design and architecture

More detail: lessons [63 to 66](../Nodejs%20Backend%20Kit/63-rest-principles-constraints-resources-statelessness.md), [112](../Nodejs%20Backend%20Kit/112-graphql-basics.md), [113](../Nodejs%20Backend%20Kit/113-microservices-in-node.md), and the [HLD notes](../HLD/system-design-questions.md).

---

### 1. What is REST?
**Say it:** A style for APIs on HTTP. URLs name resources, such as `/orders/5`. HTTP methods say what to do. The server keeps no client state between requests, so each request carries everything needed, and any server can answer it.

**Good URLs:** plural nouns, no verbs. `POST /orders`, not `/createOrder`. For real actions that do not fit, `POST /orders/5/cancel` is fine.

### 2. REST or GraphQL?
**Say it:** With REST, the server decides the shape of each endpoint. With GraphQL, the client asks for exactly the fields it needs, in one request. GraphQL helps when many different screens need different data. REST is simpler, and HTTP caching works directly. I would choose REST by default.

**GraphQL costs:** N+1 queries (solved with DataLoader), expensive nested queries (limit depth and cost), and harder caching.

### 3. PUT or PATCH?
**Say it:** PUT replaces the whole resource, so missing fields are cleared. PATCH changes only the fields I send. PUT is idempotent. PATCH may not be, for example "add 1".

### 4. POST or PUT?
**Say it:** With POST, the server chooses the id, and sending twice creates two. With PUT, the client names the exact URL, and sending twice gives the same result.

### 5. What are idempotent APIs?
**Say it:** Calling them once or several times leaves the server in the same state. GET, PUT and DELETE are idempotent by definition, POST is not. This matters because networks fail and clients repeat requests. I make a POST safe with an idempotency key.
**Trap:** the *response* may differ. A second DELETE can answer 404 and is still idempotent.

### 6. HTTP status codes

| Code | Use |
|---|---|
| 200, 201, 202, 204 | OK, created, accepted for later, no content |
| 301, 302, 304 | Moved for good, moved for now, not modified |
| 400, 422 | Broken request; readable but against the rules |
| 401, 403 | Not logged in; not allowed |
| 404, 409 | Not found; conflict with the current state |
| 429 | Too many requests |
| 500 | A bug on our side |
| 502, 503, 504 | Bad answer from upstream; not available now; upstream too slow |

**502 or 504?** 502: the balancer got a broken or no connection. 504: the connection was there, but the answer took too long.

### 7. What is API versioning?
**Say it:** Letting old clients work while I change the API. I use the path, `/v1/users`, because it is easy to see and route. A new version is only for breaking changes: removing or renaming a field, or changing its type. Adding an optional field needs none.
**Retiring a version:** measure who uses it, announce a date with the `Sunset` header, then remove it. Mobile apps stay on old versions for a long time.

### 8. What is HATEOAS?
**Say it:** The response contains links to the next possible actions, so the client does not build URLs itself. It is part of the original REST idea, but few APIs do it completely. The common part we do see is `next` and `prev` links for pages.

### 9. What is Swagger / OpenAPI?
**Say it:** OpenAPI is a standard file that describes an API: paths, inputs, outputs. Swagger is a set of tools around it, such as the documentation page. I create the file from the validation schemas, so it cannot get out of date, and I can generate a typed client for the frontend.

### 10. What is an API gateway?
**Say it:** One entrance in front of many services. It does routing, TLS, authentication, rate limiting and logging in one place. Examples are AWS API Gateway and Kong.
**Risk:** it can become a single point of failure and must not contain business rules.
**BFF** (backend for frontend) is a small gateway for one client, which combines several calls for one screen.

### 11. What is microservices architecture?
**Say it:** The system is split into small services by business area. Each has its own data, and can be deployed alone. They talk over HTTP, gRPC or messages.

### 12. Monolith or microservices?
**Say it:** I would start with a well-structured monolith. It is easier to build, test and deploy, and transactions just work. I split a part off when there is a real reason: a team is blocked by others, or one part needs very different scaling.

| | Monolith | Microservices |
|---|---|---|
| Deploy | All together | Each alone |
| Data change across areas | One transaction | Saga, eventual consistency |
| Failure | One process | Partial failures, network errors |
| Debugging | One log, one stack trace | Tracing needed |
| Team size | Small to medium | Several independent teams |

**Warning sign:** if two services must always be deployed together, or share tables, you have a *distributed monolith*: the costs of both.

### 13. What is service-to-service communication?
**Say it:** Synchronous, with HTTP or gRPC, when I need the answer now. Asynchronous, with a queue or events, when I do not. Asynchronous is more robust: if the other service is down, the message waits. Each synchronous call needs a timeout.

**The math:** four services in a chain, each available 99.9% of the time, give about 99.6% together.

### 14. What is the circuit breaker pattern?
**Say it:** When a service keeps failing, I stop calling it for a while and fail at once. This protects my own server from requests that all wait for a timeout, and it gives the other service time to recover. After a pause, one test request decides if it closes again.

<!-- code: queues/circuit-breaker.js#circuitBreaker -->
```js
export class CircuitBreaker {
  #state = 'closed'; // closed = normal, open = stop calling, half-open = try once
  #failures = 0;
  #openedAt = 0;

  constructor(action, { failureThreshold = 5, resetAfterMs = 10_000, now = Date.now } = {}) {
    Object.assign(this, { action, failureThreshold, resetAfterMs, now });
  }

  get state() { return this.#state; }

  async call(...args) {
    if (this.#state === 'open' && this.now() - this.#openedAt >= this.resetAfterMs) {
      this.#state = 'half-open'; // this request is the test. Others are refused until it finishes.
    } else if (this.#state !== 'closed') {
      throw new Error('Circuit is open'); // fail fast: do not wait for a timeout we expect
    }
    try {
      const result = await this.action(...args);
      this.#state = 'closed';
      this.#failures = 0;
      return result;
    } catch (error) {
      this.#failures++;
      if (this.#state === 'half-open' || this.#failures >= this.failureThreshold) {
        this.#state = 'open';
        this.#openedAt = this.now();
      }
      throw error;
    }
  }
}
```

**Three states:** closed (normal), open (refuse), half-open (one test). In half-open, only **one** request may go through. Many examples on the internet let all of them pass.
**In a project:** the `opossum` package. **What the user sees meanwhile:** cached data, a default, or a clear message.

### 15. What is the Saga pattern?
**Say it:** A transaction over several services, made of local steps. If a step fails, the steps before it are undone by *compensating* actions. For example: reserve stock, charge the card, book the delivery. If booking fails, refund and release the stock.

**Two kinds:** *orchestration*, where one coordinator calls each step and is easy to follow, and *choreography*, where services react to events, with less coupling, but hard to see as a whole.
**Trap:** compensation is not a rollback. Others may have seen the state in between, and an email cannot be unsent. So put steps that cannot be undone last.

### 16. What is dependency injection?
**Say it:** A function or class receives what it needs instead of creating it. `createUserService({ users })` does not know if `users` is PostgreSQL or a fake. So tests are easy and parts can be changed. It needs no framework. NestJS has a container that does the joining automatically.

### 17. What is the repository pattern?
Chapter [12b](12b-database-integration.md), question 8.

### 18. What is the service layer?
**Say it:** The place for business rules, between the controller and the repository. It knows nothing about HTTP or SQL. The same service can be called from an API, a job or a command line.
**Test for it:** if you see `req` or `res` in a service, it is in the wrong place.

### 19. What is MVC?
**Say it:** Model is the data and rules, View is what the user sees, Controller takes input and connects the two. In a JSON API, the view is the response format, and the React app is the real view.

### 20. What is separation of concerns?
**Say it:** Each part has one reason to change. If the database changes, I touch the repository. If the URL changes, I touch the route. The code is easier to read, test and split among people. Too many layers for a small app is also a mistake.

---

# Extra questions I added

### 21. Explain SOLID with a backend example

| Letter | Meaning | Example in this kit |
|---|---|---|
| Single responsibility | One reason to change | Controller, service, repository |
| Open/closed | Add without editing old code | A new handler with `queue.process(...)` |
| Liskov substitution | A replacement behaves the same | `RedisStore` for `MemoryStore` |
| Interface segregation | Small interfaces | The rate limiter needs only `increment` |
| Dependency inversion | Depend on an idea, not a detail | `createApp({ pool, store })` |

### 22. WebSocket, Server-Sent Events or polling?
**Say it:** Polling asks again and again: simple, fine for a slow change. SSE is one long HTTP response from server to client, with automatic reconnect: good for notifications and progress. WebSocket is two-way: chat, games, editing together. With several servers, WebSockets need a shared channel such as Redis pub/sub, because users are connected to different servers.

### 23. What is the CAP theorem?
**Say it:** When the network between nodes breaks, a distributed system must choose: refuse some requests and stay correct, or answer and risk old data. A bank balance needs the first, a like counter is fine with the second.

### 24. How do you upload or download large files in an API design?
Presigned URLs directly to S3, multipart upload for big files, and the database stores only the key and the status.

### 25. How would you design a long-running operation?
**Say it:** `POST /exports` creates a job and answers 202 with a link to `/exports/9`. The client asks there for the status, or gets a WebSocket message. When it is done, the answer contains a download link that expires.
