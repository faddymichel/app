# Review of `index.js`

## Overview

`App` is a tiny service resolver: a *manifest* object maps names to services, and `main ( name, ... rest )` resolves one of them. Nested objects become sub-manifests handled by sub-apps, so a manifest is really a tree and `main` walks it one segment per argument. The design is small, readable and dependency free.

## What works well

* **Immutable entry point.** `main` is installed with `Object .defineProperty`, so it is non-writable, non-enumerable and non-configurable, and it is pre-bound: it can be destructured and passed around safely.
* **Private state.** `#manifest` and `#cache` are real private fields, so a manifest cannot be swapped after construction.
* **Namespacing of string keys.** Prefixing with `'$'` keeps user names away from `Object .prototype` members (`toString`, `constructor`, `__proto__`…), while still allowing inherited properties to act as services on purpose.
* **Sub-app caching.** The `WeakMap` keyed by the sub-manifest object avoids rebuilding a sub-app on every call and lets garbage collection do its job.
* **Extensibility.** Sub-apps are created with `new this .constructor ( … )`, so a subclass keeps its own type all the way down the tree.
* **Argument validation.** The constructor rejects non-objects, and `main` now rejects names that are not a symbol, a string or a number, so a bad call fails early with a clear `TypeError` instead of silently resolving `'$[object Object]'`.

## Points to watch

* **Intentional fall-through.** `case 'object'` only returns when the service is non-null; a `null` service falls through to `case 'undefined'`. This is deliberate ("null is treated as missing") but it is the kind of thing a linter flags and a future reader breaks — the comment helps, an explicit `// falls through` would help more.
* **`async` without `await`.** `#main` never awaits; `async` is used only to wrap every result in a promise. That is a fine contract, but it means even constant services cost a microtask, and synchronous errors become rejections.
* **Number keys.** `1` and `'1'` resolve to the same `'$1'` service. Acceptable, probably intended, worth documenting.
* **Default manifest.** The default parameter builds a fresh object per construction, so two default apps never share a cache entry. Harmless, just not shared.
* **Error messages.** The missing-service error only reports the last segment, not the path walked so far; on a deep tree that makes debugging harder.
* **Extra arguments.** When a service is a primitive, `rest` is silently ignored; no warning is emitted.

## Suggestions

1. Add an explicit `// falls through` comment before `case 'undefined'`.
2. Include the resolved path in the `ReferenceError` message.
3. Document the public contract (always a promise, name types, `App .main` fallback) in a short header comment or a README.
4. Add tests for: primitive services, function services and their `this`, nested manifests, sub-app caching identity, `null`/`undefined` services, the `App .main` fallback and the two `TypeError` cases.
