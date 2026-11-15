# Review — `App`

*Reviewed: `index.js` (the `App` class) against `README.md`.*

## Summary

The idea is sharp and the implementation is small enough to hold in the head: one bound function per app, one private router, one `WeakMap` of lazily spawned sub-apps. The `$` prefix is a genuinely good decision — it makes inherited and `Object.prototype` members unreachable as services, so the whole class of `__proto__` / `constructor` routing bugs simply does not exist. The private `Path` subclass is a neat trick for an unforgeable internal argument.

The code matches the README on every documented path I traced. What follows is mostly about undocumented edges, a few silent behaviours, and some ergonomics.

## What works well

- **Encapsulation.** `#manifest`, `#cache` and `#processor` are private; `engine` is a stable bound function, safe to detach — the README promise holds.
- **Unforgeable path.** `new App .#Path` is a private static class, and services only ever receive `[ ... path ]`, a plain array (the `Symbol .species` override keeps `map` from rebuilding a `Path`). A user cannot inject a path by passing an array — they get a `TypeError` instead.
- **`this` binding.** Function services are called with `this` set to the manifest, so class manifests with private fields work (the `Store` example in the README is correct).
- **Functions never route.** Stopping routing at a function is the right call; it keeps the grammar unambiguous.
- **Lazy, cached sub-apps.** One sub-app per sub-manifest object, keyed weakly — hot-swapping a branch by replacing the object works as the README claims.
- **`spawn` as the extension point.** Overriding construction instead of hard-coding `new App` is the correct seam for subclasses.

## Findings

### 1. Cyclic default service recurses until the stack blows — *low severity*

```js
const m = {}; m .$ = m;

new App ( m ) .engine ();   // RangeError: Maximum call stack size exceeded
```

Each level spawns a *new* `App` (a sub-app's cache is its own), so the cycle is never detected. A one-line guard would cover the common case:

```js
let subapp = service === manifest ? this : this .#cache .get ( service );
```

It will not catch longer cycles, but it kills the self-referential one and saves an allocation.

### 2. Classes as services fail cryptically — *low severity*

`typeof class {} === 'function'`, so a class service is reached by `service .call ( ... )` and throws `TypeError: Class constructor cannot be invoked without new`. Either document it, or detect it and throw a message that names the service.

The cheapest reliable test is the `prototype` property descriptor: a class always owns a non-writable `prototype`, while an ordinary function's `prototype` is writable and arrow functions, methods and bound functions own none at all.

It is worth saying why the obvious identity test is not the one to use. `service === service .prototype .constructor` does hold for a class by default — but it holds for an ordinary function just as much, so it separates nothing; it throws on arrow functions, methods and bound functions, which own no `prototype` at all; and `constructor` is writable and configurable on a class prototype, so a single assignment falsifies it. The descriptor test below has none of those weaknesses.

```js
const isClass = service =>
	typeof service === 'function'
	&& Object .getOwnPropertyDescriptor ( service, 'prototype' ) ?.writable === false;
```

A source sniff — `/^class[\s{]/ .test ( Function .prototype .toString .call ( service ) )` — reads more obviously but breaks on bound classes and on any environment that strips sources, so it is better kept as a fallback than as the test itself. Either way the guard belongs right before `service .call ( ... )`, so the thrown message can name the service and the path that reached it.

### 3. Extra arguments are silently dropped — *low severity*

`$ ( 'version', 'oops', 1 )` returns `'1.0.0'` and ignores the rest; the same holds for a sub-manifest reached with no remaining name. Silence here is a debugging cost. A strict mode — or at least a documented note — would help.

### 4. Explicit `undefined` as a name is undocumented — *cosmetic*

`$ ( undefined, 1 )` is accepted and routes to `$` with `rest = [ 1 ]`, while `$ ( null, 1 )` throws a `TypeError`. The asymmetry is defensible (`undefined` means "absent") but the README only mentions omitted names and empty strings.

### 5. A getter sub-manifest defeats the cache — *cosmetic*

`manifest [ key ]` runs getters on every lookup. A getter returning a fresh object each time spawns a fresh sub-app each call. The `WeakMap` keeps it from leaking, but the per-call allocation is invisible. Worth a line in the Notes section, since dynamic manifests (getters, `Proxy`) are otherwise a lovely emergent feature.

### 6. Re-entrant calls reset the path — *by design, undocumented*

The `$` handed to a service is `this .engine`, so `$ ( 'add', 1, 2 )` from inside `$double` starts a new path: `add` sees `[ 'add' ]`, not `[ 'double', 'add' ]`. The README's `$where` example is consistent with this, but the rule itself is never stated. If a nested path is ever wanted, the context would need a second entry point that carries the current `path`.

### 7. Error message for a bad name is unhelpful — *cosmetic*

```js
'service name must be a string or a number. Provided is ' + String ( name )
```

`String ( [ 'a', 'b' ] )` gives `a,b`, `String ( {} )` gives `[object Object]`, and neither tells the caller *where* the bad name was used. Including `typeof name` and the path so far would make it actionable.

### 8. Dead condition — *cosmetic*

In `if ( argv .length && name !== '' && name !== undefined )`, the `argv .length` test can never decide the outcome: an empty `argv` already gives `name === undefined`. Safe to drop.

### 9. Redundant `map` — *cosmetic*

`path .map ( name => String ( name ) ) .join ( ' ' )` — `join` stringifies already. `path .join ( ' ' )` is equivalent.

### 10. `spawn`'s return value is trusted — *cosmetic*

A subclass returning something that is not an `App` surfaces as `subapp .engine is not a function`, several frames away from the mistake. A cheap `instanceof App` check with a clear message would pay for itself the first time someone forgets to override `spawn`.

### 11. `! subapp` instead of a presence check — *trivial*

`if ( ! subapp )` would respawn forever if `spawn` ever returned a falsy value. `this .#cache .has ( service )` is the exact test.

## Edge cases I checked and that behave correctly

- Whitespace-only names trim to `''` and reach `$` without polluting the path.
- `null` service and missing service take the same fallback branch.
- Numeric names work as keys and as path entries, including `0` (strict `!==` keeps `0` from being swallowed).
- `$ ( '' )` drops the empty name, while a *missing* service forwards the whole `argv` — the two differ, and the README is right about both.
- A non-function `$` (say `$: 5`) answers `$ ()` but does **not** catch missing services; the `ReferenceError` is thrown instead. Correct per the table, though the table could say so explicitly.
- `manifest` as an array, a `Proxy`, or a class instance all work.

## Cross-realm note

`argv [ 0 ] instanceof App .#Path` is identity-based. If an overridden `spawn` ever returns an `App` from a *second copy* of this module, the internal path is rejected and surfaces as the "service name must be a string or a number" `TypeError`. Unlikely, but it is the kind of failure nobody debugs quickly — worth a sentence next to `spawn` in the README.

## Suggestions

- **Introspection.** There is no way to ask an app what it answers to. A `services` getter returning the `$`-prefixed keys (own and inherited) would make the language discoverable and testing far easier, without exposing the manifest itself.
- **Path on failures.** Services throw raw; a service deep in a tree gives no hint of its path. Optionally wrapping (or just annotating `error .path`) would make large manifests debuggable.
- **Symbols as names.** They are rejected today. Not needed, but `'$' + symbol` is the only reason — a `typeof name === 'symbol'` branch keyed on the symbol itself is a natural extension if private services are ever wanted.
- **Tests.** The behaviour table in the README is practically a test plan: one case per row, plus the edges listed above.

## Verdict

Solid. The core routing is correct, the privacy boundaries hold, and the documentation is accurate on every path I traced. Nothing here blocks use; the only real defect is the cyclic-`$` stack overflow, and it takes a deliberately self-referential manifest to hit. The rest is polish: louder errors, a note or two in the README, and a way to list services.
