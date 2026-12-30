# Build Tools and Architecture

Same theme: how the code gets to the browser, and how it stays easy to work on.

---

## Discussion: What does a bundler do? (Must know)

**Ask:** What does a bundler do, and how do Vite and Webpack differ?

**Answer:**

A bundler follows all the imports in a project and combines the many source files into a few files for the browser. On the way, it also translates JSX and TypeScript, removes unused code, makes the files smaller, and adds a hash to their names for caching.

The biggest difference between Vite and Webpack is noticeable during development. Webpack bundles the application before it can be displayed, which takes longer as the project grows. Vite serves the files as native modules and only processes what the browser requests, so it starts very quickly. For production, both create an optimised bundle.

For a new project without a framework, I would choose Vite. Webpack is still used in many existing projects, so it is useful to understand its configuration.

---

## Discussion: What is tree shaking? (Must know)

**Ask:** What is tree shaking?

**Answer:**

Tree shaking means that the bundler removes exported code that is never imported. If I use one function from a library with a hundred functions, only that one should be in the final bundle.

This works because `import` and `export` statements are fixed and can be analysed without running the code. With `require`, this is much harder, because it can be called anywhere and with any value.

The bundler must also be sure that removing a file has no other effect. A library can declare this with `"sideEffects": false` in its `package.json`.

A well-known example is lodash. The import `import _ from "lodash"` includes the complete library, while `import debounce from "lodash/debounce"` includes only this function and what it needs.

---

## Discussion: Babel, SWC, esbuild, tsc (Likely)

**Ask:** What are Babel, SWC, esbuild, and `tsc` used for?

**Answer:**

All of them translate modern JavaScript, TypeScript, and JSX into code that the target browsers understand. Babel is the oldest of them and has a very large number of plugins. SWC and esbuild were written in Rust and Go, and they are considerably faster.

It is important to know that Babel, SWC, and esbuild only remove the types and do not check them. A project with type errors can therefore still be built. The type check has to run separately, for example with `tsc --noEmit` in the CI pipeline.

I would also distinguish between translating and polyfilling. Translation changes the syntax. A missing function, such as `Array.prototype.toSorted` in an old browser, has to be added by a polyfill.

---

## Discussion: How do you structure a large React app? (Must know)

**Ask:** How do you structure a large React app?

**Answer:**

```text
src/
  app/          routes, providers
  features/
    orders/     components, hooks, api, tests
    billing/
  shared/       ui, utils, api client
```

I would organise the code by feature and not by file type. Everything that belongs to orders, such as the components, hooks, API calls, and tests, is in one folder. If I work on orders, I do not have to jump between five different directories.

Code that several features use is in the `shared` folder. I would only move something there when a second feature really needs it.

There should also be clear rules for dependencies. A feature may use shared code, but it should not access the internal files of another feature. I would enforce this with a lint rule, because a rule that exists only in the documentation is quickly forgotten.

---

## Discussion: What do dependencies, devDependencies, and peerDependencies mean? (Likely)

**Ask:** What is the difference between `dependencies`, `devDependencies`, and `peerDependencies`?

**Answer:**

The packages in `dependencies` are needed when the application runs, for example React. The packages in `devDependencies` are only needed during development, for example the test runner or the linter.

`peerDependencies` are mainly relevant for libraries. A component library lists React there to say that it needs React, but that the application has to provide it. This ensures that only one copy of React is used.

If two copies are loaded, hooks no longer work, and React reports an "Invalid hook call". In that case, `npm ls react` shows where the second copy comes from.

---

## Discussion: `^1.2.3` vs `~1.2.3` (Likely)

**Ask:** What do `^` and `~` mean in a `package.json`?

**Answer:**

A version number consists of a major, a minor, and a patch part. With `^1.2.3`, npm may install all newer versions below 2.0.0, so it accepts new features and bug fixes. With `~1.2.3`, it only accepts newer patch versions, which means anything below 1.3.0.

These symbols define only the permitted range. The lockfile records the exact version that was installed, and it should therefore always be committed.

In the CI pipeline, I use `npm ci`, because it installs exactly the versions from the lockfile and stops if it does not match the `package.json`. A normal `npm install` could change the lockfile.

---

## Discussion: What is a monorepo? (Likely)

**Ask:** What is a monorepo, and when is it useful?

**Answer:**

A monorepo contains several applications and packages in one repository, for example the website, the backend, and a shared component library. Tools such as pnpm workspaces and Turborepo manage the connections between them.

The main advantage is that related changes stay together. If I change a type in the API, I can update the frontend in the same pull request, and the type check shows immediately whether something no longer fits. With separate repositories, I would have to publish a new version first.

The disadvantage is the additional setup. The pipeline should only build and test what has changed, because otherwise it becomes slower with every new project. For projects that have little in common, separate repositories are simpler.

---

## Discussion: What are micro-frontends? (Bonus)

**Ask:** What are micro-frontends?

**Answer:**

With micro-frontends, several teams develop and deploy different parts of one website independently. One team is responsible for the search, for example, and another for the checkout.

This solves an organisational problem. It helps large companies in which many teams would otherwise wait for each other. It does not make the application itself faster or simpler.

The costs are considerable. Libraries may be loaded several times, the parts can look different, and errors across the boundaries are hard to find. For one or a few teams, I would build a single, well-structured application with clear modules. It can still be divided later if this really becomes necessary.

---

## Discussion: What do you run in CI for a frontend? (Must know)

**Ask:** Which checks should run for a frontend project before a merge?

**Answer:**

I would run the linter, the type check, the unit and component tests, and the production build. They are independent of each other, so they can run in parallel. In addition, a few end-to-end tests check the most important flows, ideally in a preview environment.

A check of the bundle size is also useful, because a large library is otherwise often noticed only much later.

The speed of the pipeline is important. If it takes half an hour, developers combine many changes into one or start to ignore it. I would therefore cache the installed packages and run very slow tests separately, for example once every night.

---

## Discussion: How do environment variables work in Vite? (Likely)

**Ask:** How do environment variables work in a Vite project?

**Answer:**

Vite only makes variables available in the browser if their name begins with `VITE_`. I read them with `import.meta.env.VITE_API_URL`. The prefix prevents a secret from being included by accident.

The values are written into the JavaScript files during the build. If I change a variable afterwards, nothing happens until I build the application again.

This is a disadvantage if the same build should be used for testing and for production. In that case, I would load a small configuration file when the application starts. In both cases, the values are visible to every user, so they must never contain anything secret.
