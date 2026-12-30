# Full-Stack Questions

Same theme: follow one request from the button to the database and back.

Frontend candidates get the first half. Full-stack candidates get all of it.

---

## Discussion: Walk me through "Place order" (Must know)

**Ask:** The user clicks the button. Tell me everything that happens.

**Answer:**

In the browser, the form is validated and the button is disabled. The client then sends a POST request with the order, the session cookie, and an idempotency key.

The server first checks who the user is and whether the data is valid. It reads the prices from its own database, because a price sent by the client could have been manipulated. Within one transaction, it reduces the stock and creates the order, so either both happen or neither does. The idempotency key ensures that a repeated request does not create a second order.

Tasks that take longer, such as the confirmation email, are placed in a queue. The server responds with 201 and the new order. The client then updates its cache and displays the confirmation.

I would finish by explaining what happens when something fails. If an item is sold out, for example, the server returns a conflict, and the user sees which item is affected.

---

## Discussion: Design a REST API for comments (Must know)

**Ask:** How would you design a REST API for the comments of a post?

**Answer:**

| Method | Path | Success |
| --- | --- | --- |
| GET | `/posts/:id/comments?after=cursor` | 200 |
| POST | `/posts/:id/comments` | 201 |
| PATCH | `/comments/:id` | 200 |
| DELETE | `/comments/:id` | 204 |

The paths contain nouns, and the HTTP method describes the action. Reading and creating comments belongs to a post, so the path includes the ID of the post. For editing and deleting, the ID of the comment is sufficient.

The list is always limited and uses a cursor, because a popular post can have thousands of comments. All errors have the same format, with a code, a message, and the affected fields, so the frontend can handle them in one place.

The server must check that only the author can change a comment. For deleted comments that have replies, I would ask whether they should disappear completely or remain visible as "deleted".

---

## Discussion: Status codes you must know (Must know)

**Ask:** Which HTTP status codes should a frontend developer know?

**Answer:**

| Code | Meaning |
| --- | --- |
| 200, 201, 204 | OK, created, no content |
| 304 | Not changed, use your cache |
| 400, 422 | Bad request, failed validation |
| 401, 403 | Not logged in, not allowed |
| 404, 409 | Not found, conflict |
| 429 | Too many requests |
| 500, 502, 503, 504 | Server bug, bad upstream, not available, upstream too slow |

The first digit already gives a good indication. Codes starting with 2 mean success, 3 means a redirect or a cached response, 4 means a problem with the request, and 5 means a problem on the server.

The distinction between 401 and 403 is asked about most often. With 401, the server does not know who the user is, so logging in helps. With 403, it knows the user, but the user does not have permission.

For the frontend, the difference between 4xx and 5xx is also important. Repeating a request with invalid data is pointless, while a temporary server error may be gone at the next attempt.

---

## Discussion: PUT vs PATCH vs POST (Must know)

**Ask:** What is the difference between PUT, PATCH, and POST?

**Answer:**

POST creates something new. If the same request is sent twice, there may be two entries. PUT replaces an existing resource completely, so I have to send all of its fields. PATCH changes only the fields that I send.

The important term here is idempotent. A request is idempotent if repeating it leads to the same result as sending it once. This is the case for PUT and DELETE, but not for POST. PATCH depends on how it is implemented.

This matters when the connection is lost and the client does not know whether the request arrived. An idempotent request can simply be repeated. For a POST, we need an additional idempotency key.

---

## Discussion: REST vs GraphQL (Likely)

**Ask:** When would you choose GraphQL over REST?

**Answer:**

With REST, each resource has its own address and the server decides what it returns. This is simple, and normal HTTP caching works well. The disadvantage is that a page may receive more data than it needs, or may need several requests.

With GraphQL, the client describes exactly which fields it wants and receives everything in one response. This is useful when several clients, such as a website and a mobile app, have different needs. In return, caching is more complicated, and the server has to limit expensive queries.

For a single web application with its own backend, I would normally choose REST. I would consider GraphQL when many different clients or data sources are involved.

---

## Discussion: What is the N+1 problem? (Must know)

**Ask:** A page with 50 orders runs 51 queries. Why?

**Answer:**

The first query loads the 50 orders. Then the code loads the customer of each order separately, which leads to 50 additional queries. This usually happens unintentionally, because the ORM hides the queries inside a loop. With a small amount of test data, nobody notices it.

The solution is to load the related data together. I can use a join or a second query that fetches all needed customers at once with `WHERE id IN (...)`. Most ORMs have an option for loading a relation in advance. In GraphQL, a DataLoader combines the individual requests.

To find the problem, I log the number of queries for each request. If the number grows with the number of rows, it is a clear sign.

---

## Discussion: What is an index? (Must know)

**Ask:** What is an index?

**Answer:**

An index is an additional, sorted structure that helps the database find rows quickly. It works like the index of a book: I look up a term and go directly to the right page, and I do not have to read the whole book.

Indexes make sense for columns that are often used for filtering, joining, or sorting. They are not free, because they need storage and have to be updated on every write. I would therefore not create one for every column.

With an index on several columns, the order is important. An index on `(customer_id, created_at)` helps when I search by customer, or by customer and date, but it usually does not help when I search by date alone. With `EXPLAIN ANALYZE`, I can check whether the database really uses it.

---

## Discussion: What is a transaction? (Must know)

**Ask:** What is a transaction?

**Answer:**

A transaction combines several changes into one unit. Either all of them are saved, or none of them are. The standard example is a bank transfer. If the money is taken from one account and the next step fails, the first step has to be undone.

A common follow-up is what happens when two customers buy the last item at the same time. If I first read the stock and then write the new value, both could see one remaining item. I would do it in a single statement: `UPDATE products SET stock = stock - 1 WHERE id = $1 AND stock > 0`. Then I check whether one row was changed. If not, the item is sold out.

Transactions should be short. I would never wait for an external API inside one, because rows may stay locked during that time.

---

## Discussion: SQL or NoSQL? (Likely)

**Ask:** How do you decide between a SQL and a NoSQL database?

**Answer:**

My default would be a relational database such as PostgreSQL. Most applications have related data, such as customers, orders, and products. SQL provides transactions, clear rules for the data, and flexible queries, even for questions we did not think of in the beginning.

A NoSQL database can be the better choice when the amount of data is extremely large and the way it is accessed is known in advance, or when each record has a different structure.

Flexible fields alone are not a reason to leave PostgreSQL, because it can also store and search JSON. I would base the decision on how we want to read the data and not on what is currently popular.

---

## Discussion: How do you store passwords? (Must know)

**Ask:** How do you store passwords?

**Answer:**

A password must never be stored as readable text. I would use a function that was designed for passwords, such as Argon2id or bcrypt. These functions are intentionally slow and add a random salt to every password.

The slowness is the actual protection. A fast function such as SHA-256 allows an attacker with a stolen database to try billions of passwords in a short time. The salt ensures that two users with the same password have different hashes.

In addition, I would limit the number of login attempts and always show the same message, so nobody can find out which email addresses are registered. If possible, I would use an existing authentication service or library and not build everything myself.

---

## Discussion: What is SQL injection? (Must know)

**Ask:** What is SQL injection?

**Answer:**

SQL injection occurs when user input is inserted directly into a query. An attacker can then enter text that the database understands as part of the command, and may read or delete data.

The protection is to use parameters: `db.query("SELECT * FROM users WHERE email = $1", [email])`. The database then receives the command and the value separately, and the value can never become part of the command.

An ORM does this automatically for its normal functions. I have to be careful with raw queries, and also with things that cannot be passed as parameters, such as the name of a column for sorting. For those, I only accept values from a fixed list.

---

## Discussion: Where can you cache? (Must know)

**Ask:** Where can data be cached in a web application?

**Answer:**

There are several levels between the user and the database. The browser can store files and responses. A CDN stores them close to the user. In the frontend, a library such as TanStack Query keeps data in memory. On the server, Redis can hold results that are expensive to calculate.

The difficult part is not storing the data but knowing when it is outdated. The simplest solution is a short lifetime. If the data has to be current immediately, I delete the entry whenever the underlying data changes.

Personal data must not end up in a shared cache. I would mark such responses with `Cache-Control: private` or `no-store`. I would also only add a cache after measuring, because it is another possible source of errors.

---

## Discussion: How does Node handle many requests on one thread? (Must know)

**Ask:** How does Node handle many requests on one thread?

**Answer:**

Most requests spend their time waiting, for example for the database or another API. Node does not block during this time. It starts the operation, continues with other requests, and handles the result as soon as it arrives. The event loop coordinates this, so a single thread can serve many users.

The weakness is work that needs a lot of processor time, such as processing an image or a very large JSON file. While it runs, no other request can be handled. I would move such work to a worker thread or to a separate process with a queue.

To use all processor cores, we run several instances of the application behind a load balancer. The instances must then not keep important data only in their own memory.

---

## Discussion: What is middleware? (Likely)

**Ask:** What is middleware?

**Answer:**

Middleware is a function that runs between receiving a request and the actual handler. It is used for tasks that many routes have in common, such as logging, checking the session, reading the request body, or limiting the number of requests.

Each middleware can change the request, send a response itself, or pass the request on. The order is therefore important. The session has to be checked before a handler uses the current user.

In Express, the error handler is registered last and has four parameters. Since version 5, errors from asynchronous handlers reach it automatically. In version 4, I have to pass them on with `next(error)`, because otherwise the request never receives a response.

---

## Discussion: What do you put in a queue? (Likely)

**Ask:** Which work would you move into a background queue?

**Answer:**

I would move everything that takes a long time or depends on another service and that the user does not have to wait for. Examples are sending emails, resizing images, and creating large reports. The API can then respond quickly, and a separate worker does the job.

Most queues guarantee that a job is processed at least once, which means that it can also run twice. A job must therefore be safe to repeat, for example by checking whether the email has already been sent.

If a job fails, it is repeated after an increasing delay. After several failures, it goes into a separate queue, where somebody can look at it. In the interface, I show that the work is in progress and update the status through polling or a push message.

---

## Discussion: How do you handle live updates on the server? (Likely)

**Ask:** What changes when you run WebSockets on several servers?

**Answer:**

With a single server, all connections are in one place, and it can send a message to every user directly. With several servers, two users in the same chat may be connected to different ones. The servers then need a way to exchange messages, and Redis with its publish and subscribe function is a common solution.

Security is also different from normal requests. I check the user when the connection is opened and again when they join a room, because knowing the ID of a room must not be enough.

Finally, connections break regularly, especially on phones. After reconnecting, the client sends the ID of the last message it received, and the server returns everything that was missed.

---

## Discussion: How do you change an API without breaking the frontend? (Must know)

**Ask:** How do you change an API without breaking the frontend?

**Answer:**

Adding a new field is safe, because existing clients ignore it. Removing or renaming a field is not, because old code still expects it.

I would make such a change in three steps. First, the API offers both the old and the new field. Then the frontend is changed to use the new one. When the old field is no longer used, it can be removed.

This is necessary even if frontend and backend are deployed together. Some users keep a tab open for days, and that tab still runs the old code. The same procedure applies to database changes, where it is known as expand, migrate, and contract. For a public API, I would use versions and announce changes early.

---

## Discussion: What happens from git push to production? (Must know)

**Ask:** What happens from git push to production?

**Answer:**

After the push, the CI pipeline installs the exact versions from the lockfile. It then runs the linter, the type check, the tests, and the build. Usually, a preview environment is created as well, so that others can try the change.

After the review and the merge, the application is deployed. The static files are uploaded to a CDN, and the backend is replaced step by step, so there is no interruption. Database migrations run beforehand, and they must be compatible with the old version, because both versions run at the same time for a while.

After the deployment, I watch the error rate and the response times. If they get worse, we go back to the previous version. With feature flags, we can deploy code first and activate the feature later for a small group of users.

---

## Discussion: What is Docker for? (Likely)

**Ask:** What problem does Docker solve?

**Answer:**

Docker packages an application together with everything it needs to run, such as the right version of Node and the system libraries. It then behaves the same way on my computer, in the CI pipeline, and in production. An image is the finished package, and a container is a running instance of it.

For a Node application, I would first copy only the `package.json` and the lockfile and install the packages. The source code is copied afterwards. Docker can then reuse the installed packages as long as they have not changed, which makes builds much faster.

I would also use a multi-stage build, so the final image does not contain the build tools, and I would not run the application as the root user. Secrets are passed in when the container starts and never belong in the image.

---

## Discussion: The API is slow. How do you find out why? (Must know)

**Ask:** An API endpoint is slow. How do you find out why?

**Answer:**

I would first find out which endpoint is affected and how many users notice it. The average can be misleading, so I look at the 95th percentile, which shows how slow the slowest requests are.

Then I need to know where the time is spent. Tracing, or logs with a request ID, shows how long the database, other services, and our own code take. In many cases it is the database, because an index is missing, because there are N+1 queries, or because too many rows are loaded. Other possible causes are a slow external service or calculations that block the event loop.

I would also check the frontend. Sometimes every single request is fast, but the page sends ten of them one after another.
