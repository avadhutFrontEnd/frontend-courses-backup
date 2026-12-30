# 20. AWS, Docker, CI/CD and system design (added: it is on your CV)

More detail: lessons [101 to 106](../Nodejs%20Backend%20Kit/101-pm2-docker.md) and the [HLD notes](../HLD/system-design-questions.md). The AWS answers were not run against a real account. The Lambda handler was tested locally.

---

# A. AWS for a full-stack developer

### 1. Which services would you use for a normal web app?

| Need | Service |
|---|---|
| React files | S3 + CloudFront |
| API containers | ECS Fargate behind an ALB |
| Small or event-driven code | Lambda |
| PostgreSQL | RDS or Aurora |
| Cache | ElastiCache |
| Files | S3 |
| Jobs | SQS, plus SNS or EventBridge for events |
| Secrets | Secrets Manager |
| Logs and alarms | CloudWatch |

### 2. Lambda or a container?
**Say it:** Lambda for work that comes in peaks or is triggered by events: I pay per use and it scales alone. Containers for steady traffic, long jobs over 15 minutes, or WebSockets. With steady high traffic, containers are usually cheaper.

### 3. What is a cold start?
**Say it:** When no warm instance is free, AWS starts a new one, loads my code and runs the startup part. That adds some hundred milliseconds or more. I make it smaller with a small bundle, and clients created once, outside the handler. If needed, I pay for provisioned concurrency.

### 4. Lambda and PostgreSQL: what is the problem?
**Say it:** Each running instance has its own connection. A thousand instances want a thousand connections, and the database refuses. RDS Proxy shares connections between them. In each Lambda, the pool size is 1.

### 5. SQS with Lambda
**Say it:** Lambda takes messages in batches. If one of ten fails and I throw, all ten come back. So I report only the failed ones. The visibility timeout should be at least six times the Lambda timeout, and a dead-letter queue takes messages that fail several times.

<!-- code: extras/sqs-handler.js#sqsHandler -->
```js
// AWS Lambda reading from SQS. Returning the failed ids makes SQS retry only those messages.
export function createHandler({ processMessage, logger = console }) {
  return async function handler(event) {
    const results = await Promise.allSettled(
      event.Records.map(async (record) => processMessage(JSON.parse(record.body), record.messageId)));

    const batchItemFailures = [];
    results.forEach((result, i) => {
      if (result.status === 'rejected') {
        logger.error({ messageId: event.Records[i].messageId, error: result.reason.message });
        batchItemFailures.push({ itemIdentifier: event.Records[i].messageId });
      }
    });
    return { batchItemFailures }; // needs ReportBatchItemFailures on the event source mapping
  };
}
```

Standard SQS queues can deliver twice, so the handler must be idempotent.

### 6. IAM: roles or keys?
**Say it:** Roles. The container or Lambda gets temporary credentials from its role, so no secret key is stored anywhere. I give each role only the actions and resources it needs.

### 7. S3 presigned URL
**Say it:** A link that is signed by my server and valid for a few minutes. With it the browser can upload or download one object, without AWS credentials. The bucket itself stays private.

### 8. Security group or NACL? Public or private subnet?
A security group is a firewall for one resource and remembers connections. A NACL is for a subnet and does not. The load balancer is in a public subnet. The API and database are in private ones, and the database accepts connections only from the API's security group.

---

# B. Docker and CI/CD

### 9. A good Dockerfile for Node

```dockerfile
FROM node:24-slim AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:24-slim
ENV NODE_ENV=production
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev
COPY --from=build /app/dist ./dist
USER node
EXPOSE 3000
CMD ["node", "dist/server.js"]
```
*This file was not built here, because Docker is not installed on this machine.*

**Explain each choice:** `package.json` is copied first, so the install step is cached until dependencies change. Two stages keep build tools out of the final image. `USER node` means not root. `CMD` in brackets starts Node directly, so it receives SIGTERM. A `.dockerignore` with `node_modules`, `.git` and `.env` belongs to it.

### 10. Image or container?
An image is the package: files and settings, read-only. A container is a running process made from it.

### 11. What is in your CI/CD pipeline?
**Say it:** On each pull request: install with `npm ci`, lint, type check, tests with a real PostgreSQL, build. After the merge: build one image with the commit id as its tag, deploy to staging, run a few smoke tests, then to production. The same image goes through all stages.

### 12. Rolling, blue-green or canary?
**Rolling:** replace instances one by one. **Blue-green:** a complete second environment, then switch; fast way back, double cost for a while. **Canary:** a small part of the traffic first.

### 13. Git questions
- **Merge or rebase?** Merge keeps the history as it was. Rebase makes it straight, but rewrites commits. Do not rebase a branch others use.
- **`reset` or `revert`?** `revert` adds a commit that undoes another, safe for shared branches. `reset` moves the branch back.

---

# C. System design at three years

You are not expected to design Google. You should design one feature completely.

**The plan for 30 to 40 minutes**
1. **Requirements (5 min).** What must it do? How many users? Is it more reading or writing?
2. **Numbers (2 min).** One million requests a day is about 12 per second on average, and perhaps 5 times that at the peak. That is one or two servers.
3. **API and data model (8 min).** Endpoints, tables, keys, indexes.
4. **Simple drawing (5 min).** Browser, load balancer, API, database, cache, queue.
5. **Go deep (10 min).** The hard part: the race, the slow query, the failure.
6. **Failures and trade-offs (5 min).** What if this part is down? What did you not do, and why?

## Example 1: URL shortener

- **API:** `POST /links {url}` gives `{code}`. `GET /:code` redirects.
- **Table:** `links(id, code UNIQUE, url, user_id, created_at, expires_at)`.
- **How to create the code:** seven random characters from 62 give about 3.5 trillion codes. Insert, and on a unique violation try again. Or convert the id to base 62: no collisions, but people can guess the next code.
- **Reading is the main load:** cache `code → url` in Redis. It hardly ever changes.
- **301 or 302?** With 301, browsers remember the target and you cannot count clicks. Use 302 if you need statistics.
- **Counting clicks:** send an event to a queue and add up in batches. Do not update the row on every click.
- **Risks:** links to harmful sites, and `javascript:` URLs. Allow only `http` and `https`.

## Example 2: notification service

- **API:** `POST /notifications {userId, type, data}` answers 202.
- **Flow:** check the user's settings, choose channels, one queue per channel, workers call the providers.
- **Hard parts:** no duplicates (unique key per event, user and channel), provider limits (rate limit in the worker), failures (retry, dead letters), quiet hours (delayed jobs), urgent messages such as OTP (their own fast queue).
- **Table:** `notifications(id, user_id, type, channel, status, read_at)`, for the list in the app.

## Example 3: rate limiter as a service

- **Where:** in the gateway, before the API.
- **Algorithm:** token bucket or sliding window in Redis, with a Lua script. See chapter [03](03-js-advanced.md) and [14](14-performance-scalability.md).
- **If Redis is down?** Let requests pass (users are happy, no protection) or refuse them (safe, but an outage). Usually pass, but refuse for login. **Saying this choice out loud is what gets the points.**

## Example 4: chat

- WebSocket servers, and Redis pub/sub so that users on different servers reach each other.
- Save the message **first**, then send it. After a reconnect, the client asks for everything after its last message id.
- `messages(id, conversation_id, sender_id, body, created_at)`, with an index on `(conversation_id, id)`.

---

# D. Full-stack connection points

### 14. What happens when you type a URL and press Enter?
**Say it:** The browser finds the IP with DNS, opens a TCP connection and agrees on TLS keys, or does both together with HTTP/3. It sends the GET request. A CDN or load balancer receives it, the server answers with HTML. The browser reads it, loads CSS and JavaScript, builds the DOM and the style tree, calculates the layout and paints. React then renders and fetches data from the API.

### 15. How does the frontend handle server state?
**Say it:** With TanStack Query or RTK Query, not by hand in `useEffect`. They cache, remove duplicate requests, retry, and refresh old data. After a change, I invalidate the matching key.

### 16. How do you stop old search answers from replacing new ones?
**Say it:** I debounce the input, and cancel the previous request with an AbortController in the effect's cleanup. Otherwise a slow answer for "re" can arrive after "react".

### 17. SSR, CSR or SSG?
CSR: the browser builds the page; good for dashboards behind a login. SSR: the server builds HTML per request; good for SEO and personal pages. SSG: built once at deploy time; best for content that rarely changes.

For React itself, use your [React Interview Kit](../React%20Interview%20Kit/01-what-is-react-virtual-dom-reconciliation.md).
