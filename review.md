# Review — `index.js`

## What the code does

`App` wraps a *manifest* object and exposes a single `main` entry point. `main` takes an
argument list, uses the first argument as a key into the manifest, and either calls the
matching function, recurses into a nested manifest (memoised in a `WeakMap`), or returns
the raw value. The bottom of the file instantiates the class and runs it against
`process.argv`.

The idea is good: the manifest is a declarative command tree, the recursion is clean, and
caching sub-apps by manifest object is a nice touch. The notes below are about
correctness, safety and packaging.

## Issues

1. **Inherited keys are reachable.** `manifest [ key ]` walks the prototype chain, so
   `node index.js toString`, `constructor`, `valueOf`, `hasOwnProperty`… all resolve and the
   first three even get *called*. Guard the lookup:
   `if ( ! Object .hasOwn ( manifest, key ) ) return undefined;` (or build the manifest with
   `Object .create ( null )`).

2. **Library and executable are mixed.** Importing the module runs the CLI as a side
   effect, so `import App from './index.js'` immediately parses `process.argv` and prints.
   Move the last two lines to a `bin.js` (with a `#!/usr/bin/env node` shebang), or guard
   them with an `import.meta.main` / `process.argv[1]` check.

3. **Hardcoded `new App`.** Sub-manifests are always instantiated as `App`, so a subclass
   loses its behaviour one level down. Use `new this .constructor ( service )`.

4. **Unknown commands fail silently.** A typo returns `undefined` and exits 0. A CLI should
   print the available keys and exit non‑zero. Related: there is no `help`/`--help` support
   and no way to list the manifest.

5. **No async handling.** If a service returns a promise, nothing awaits it; rejections
   become unhandled and the exit code stays 0. Decide whether `main` is async and, in the
   CLI wrapper, `await` the result and set `process.exitCode` on failure.

6. **`main ()` with no arguments returns `this`.** Handing the instance back leaks the app
   object into caller code for what is really "no command given". Returning a help string,
   or throwing, would be clearer.

7. **`this` inside services is the manifest.** `service .call ( manifest, ... rest )` is
   undocumented and pointless for arrow functions (the default `hello` ignores it). Either
   document it or pass the app instance, which is more useful for a service that wants to
   call siblings.

8. **Loose `manifest` validation.** `typeof manifest !== 'object'` rejects functions but
   accepts arrays, `Date`, `Map`, etc. Arrays in particular then behave as command trees
   keyed by index. Consider checking for a plain object, and apply the same check to nested
   values instead of the bare `typeof service === 'object'`.

9. **No error boundary.** A throwing service produces a raw stack trace. Catch in the CLI
   wrapper and print a clean message.

## Minor

* `Object .defineProperty ( this, 'main', ... )` works, but a public class field
  `main = ( ... argv ) => this .#main ( ... argv );` is shorter and achieves the same
  destructurability.
* Stray semicolons after class, method and `if` blocks are harmless but noisy.
* The default manifest allocates a new object per instance; hoisting it to a module
  constant would make the default shareable and testable.
* `#cache` is never pruned, but since it is a `WeakMap` keyed by the manifest objects this
  is fine.
* No tests and no JSDoc for the public surface (`constructor`, `main`).

## Suggested order of work

1. Fix the prototype-chain lookup (security/correctness).
2. Split the CLI out of the module.
3. Add unknown-command handling and an exit code.
4. Add async support and an error boundary.
5. `new this.constructor`, validation tidy-up, tests.
