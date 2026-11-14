# Review — `index.js`

## What the code does

`App` wraps a *manifest* object and exposes a single frozen entry point, `this.main`, which walks the manifest by name: primitives are returned as values, functions are invoked as services, objects are lazily wrapped into sub-apps and recursed into, and anything missing falls back to the manifest's `App.main` service or throws a `ReferenceError` naming the resolved path.

Overall the design is clean and compact: one public method, no mutable public surface, private state behind `#` fields, and a cache that avoids re-spawning sub-apps.

## Strengths

* **Sealed entry point** — `Object.defineProperty(this, 'main', { value: … })` makes `main` non-writable, non-enumerable and non-configurable, and the bound `#main` keeps the private state unreachable from outside.
* **Private `Path` marker class** — `App.#Path` cannot be forged by callers, so the internal first argument can never be confused with a user-supplied array. Nice trick.
* **`$` prefix for string/number keys** — side-steps `constructor`, `toString`, `__proto__` and friends on `Object.prototype`, which is an easy prototype-pollution footgun in name-dispatch code.
* **`WeakMap` cache** — sub-apps are memoised per service object without retaining it.
* **`spawn` as the single extension seam** — subclasses override one method to control how children are created.

## Issues and risks

1. **Implicit fall-through from `case 'object'` to `case 'undefined'`.** It is deliberate (a `null` service is "missing"), but it is only reachable because the inner `if` returns on every other path. Any future `return` removed from that branch silently changes behaviour, and most linters will flag it. Suggest an explicit `if (service === null) { /* fall through to missing */ }` or hoisting the missing-service handling into a small private method called from both places.

2. **Numbers and strings do collide.** The comment says "string and number names collide safely", but `1` and `'1'` both resolve to `'$1'`, and `-0` resolves to `'$0'`. If the collision is intended, the comment should say *merge*, not *collide safely*; if it is not, stringify numbers through a distinct prefix (`'#' + name`).

3. **Symbol names are not namespaced.** Unlike strings, symbol keys are looked up raw, so well-known symbols (`Symbol.iterator`, `Symbol.toPrimitive`, `Symbol.toStringTag`) inherited from the manifest's prototype chain are reachable as services. Worth either documenting or filtering to `Symbol.for`-registered symbols.

4. **`App.main` fallback can recurse forever.** `this.main(path, App.main, ...argv)` is safe as written, but if the manifest's own `main` service re-dispatches the same missing name, the pair loops with no depth guard and the `path` array grows on every pass. A simple recursion/`path.length` ceiling, or passing a flag that disables a second fallback, would make failures diagnosable.

5. **`path` is mutated and shared.** The same `Path` instance is pushed to by every level, so a sub-app's failure reports the full chain — good — but a service that keeps a reference to it (it cannot today, but could if `path` ever leaks) would observe later mutations. Consider `path.concat(name)` for an immutable trail; cost is negligible at these depths.

6. **Getters are read twice on the missing path.** `manifest[key]` and then `manifest[App.main]`, plus `manifest[App.main]` again inside the recursive call. With side-effecting or expensive getters that is three accesses for one lookup. Caching `fallback` and calling it directly instead of recursing would cut it to one.

7. **Every non-null object is a sub-manifest.** Arrays, `Date`, `Map`, class instances, even `Promise` are wrapped and recursed into. That may be the intent, but it means a service that legitimately *returns* an object must be expressed as a function. Worth a line in the docs.

8. **`spawn` trusts `this.constructor`.** The comment acknowledges it; it is still a hard contract that every subclass must keep a `(manifest)` first parameter. Making `spawn` the documented override point (and not relying on `this.constructor` at all in subclasses) is the safer phrasing.

9. **Minor** — the default `HelloManifest` class expression is re-evaluated per construction; harmless but it allocates a fresh class each time, so hoisting it to a module-level constant is marginally cheaper and easier to test. The `TypeError` for the name also stringifies symbols fine but prints `undefined` for a missing argument, which reads oddly when the real cause is an empty call after a `Path`.

## Verdict

Solid, deliberate code with good encapsulation. Nothing here is broken for the intended usage; the items above are hardening and clarity, in rough priority order: the fall-through comment, the number/string key wording, fallback recursion guard, and symbol key namespacing.
