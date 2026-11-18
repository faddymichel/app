# Review of `App`

## Summary

The engine is small, readable and does one thing well: it turns a `$`‑prefixed object graph into a callable router. The two ideas that carry the whole design — the private `Path` class so a caller can never forge an ancestry, and the `WeakMap` of sub‑apps keyed by sub‑manifest so cyclic manifests terminate — are both sound and cheap.

What follows is ordered by how much it would hurt in production.

## What works well

* **The `$` prefix is a real namespace.** `'__proto__'`, `'constructor'` and `'toString'` all become `'$__proto__'`, `'$constructor'`, `'$toString'`, so prototype keys can never be reached by accident and prototype pollution cannot turn into a callable service.
* **Paths are unforgeable.** `#Path` is a private class, instances are only ever produced by `#path ()`, the path is re‑copied on entry, and `Symbol .species` makes `map` / `filter` / `slice` fall back to plain arrays so a derived value can never be mistaken for a path again. `context .path` is a fresh copy every call.
* **Self‑reference is free.** `service === manifest ? this : cache .get ( service )` means `$ ( 'self', 'self', 'self', 'ping' )` costs nothing and allocates nothing.
* **The manifest is read once per call.** `manifest [ key ]` is evaluated a single time, so a getter service cannot be observed twice in the normal path.
* **`engine` is pre‑bound and read‑only**, which makes `const { engine } = app` the natural idiom instead of a footgun.

## Issues

### 1. The “missing service” error does not name the missing service

```js
throw new ReferenceError ( `'${ path .map ( String ) .join ( ' ' ) }' service is missing` );
```

`$ ( 'nope' )` at the root reports `'' service is missing`, and `$ ( 'math', 'nope' )` reports `'math' service is missing`. The one word the user needs — `nope` — is the one word that is dropped. The constructor error two branches above already does it right; reuse that shape:

```js
throw new ReferenceError ( `'${ [ ... path, name ] .filter ( name => name !== '' ) .join ( ' ' ) }' service is missing` );
```

This changes the message for the root case from `''` to `'nope'`, so the assertion in `test.js` (`/'' service is missing|service is missing/`, `/'math' service is missing/`) has to be tightened at the same time — and tightening it is an improvement, the current regex passes on almost anything.

### 2. Class detection leans on engine‑specific error text

```js
if ( error instanceof TypeError && /without 'new'|requires 'new'/ .test ( error .message ) )
```

Those are V8 wordings. SpiderMonkey says *class constructors must be invoked with 'new'* and JavaScriptCore says *Cannot call a class constructor without |new|* — neither matches, so on those engines the fallback rethrows instead of retrying. The same applies to `/is not a constructor/`.

In practice the structural test (`prototype` non‑writable, or source starting with `class`) catches every real class, so the message matching only fires for exotic callables: bound classes, `Proxy`‑wrapped classes, `Reflect .construct` shims — exactly the cases where portability matters most. Either widen the test to something engine‑tolerant (`error instanceof TypeError && /\bnew\b|\|new\|/ .test ( error .message )`) or drop the text match and decide on structure alone, accepting that an undetectable class simply fails.

### 3. The call‑then‑construct fallback can run a service twice

```js
try { return service .call ( manifest, context, ... rest ) }
catch ( error ) { if ( … ) return new service ( context, ... rest ) }
```

The `try` wraps the *entire body* of the service, not just its invocation. A plain function that performs a side effect and then throws a `TypeError` mentioning `new` — say it instantiates something itself and gets that wrong — is re‑executed, side effect included. The same hazard exists in the class branch: a constructor that internally hits *is not a constructor* is reported as `'… service cannot be constructed'`, hiding the real bug.

It cannot be fully fixed with `try` / `catch`, because the thrown value is the only signal. Narrowing helps a lot though: check `error .constructor === TypeError` and require the message to also mention the service name, or probe the form once with `Reflect .construct ( service, [], service )` in a guarded way and cache the verdict per function in a `WeakSet`, so the decision is made before any user code runs.

### 4. `instanceof App` is not a brand check

```js
if ( ! ( subapp instanceof App ) ) throw new TypeError ( 'spawn must return an App' );
```

`Symbol .hasInstance` makes this trivially spoofable. Right after the guard, `subapp .engine ( path, ... rest )` goes through a public getter a subclass may override, so a hostile or merely careless `spawn` can return an object that passes the check and then does anything. Since `#manifest` is in scope, the honest test costs nothing:

```js
if ( ! ( #manifest in subapp ) )
throw new TypeError ( `'${ [ ... path, name ] .filter ( name => name !== '' ) .join ( ' ' ) }' spawn must return an App` );

…

return subapp .#engine ( path, ... rest );
```

Naming the path in that error would help too — today it says only `spawn must return an App`.

### 5. Internal calls go through the public `engine` getter

`#processor` uses `this .engine` for both `context .$` and the main‑service fallback. A subclass overriding `get engine` silently rewrites the semantics of every nested call, including ones it never sees. Use `this .#engine` internally and keep `engine` as the published surface.

While there: `this .engine .bind ( this, path )` binds a `this` that is already bound and therefore ignored. `this .#engine .bind ( undefined, App .#path ( path ) )` says what it means.

### 6. Only a *function* main service catches a miss

```js
if ( typeof manifest .$ === 'function' )
return this .engine ( path, '', ... argv );
```

A manifest whose `$` is a sub‑manifest object — a perfectly legal service everywhere else — does not act as a fallback; the call throws instead. Either accept any non‑`null` `$` here, or state the restriction in the README. Note also that `manifest .$` is read twice (the `typeof` test, then the recursive lookup), so a getter can observe the probe.

### 7. Extra arguments are silently swallowed

`$ ( 'version', 1, 2 )` returns `'1.0.0'` and discards `1, 2`; `$ ( 'math', 'add', 2, 3, 4 )` discards `4` only because `add` ignores it. Dropping arguments on a *primitive* service is the one case where the user almost certainly made a mistake, and the engine is in a position to say so. Worth at least a line in the docs.

## Smaller notes

* `name` may only be a string. Symbols are rejected by the `typeof` guard even though `manifest [ '$' + symbol ]` would throw anyway — the error message (`service name must be a string. Provided is of type symbol`) is fine, but the README should say symbol‑named services are not supported.
* Everything is synchronous. An `async` service simply returns its promise, and a promise can never be a sub‑manifest. That is a reasonable choice; say it out loud in the README so nobody expects `$ ( 'db', 'query' )` to await.
* There is no introspection. A `* services ()` generator walking the prototype chain for `$`‑prefixed keys would make `$help` implementations trivial and costs about six lines.
* The `WeakMap` value holds a strong reference to its own key (`subapp .#manifest === service`). Modern engines implement ephemerons so this does not leak, but it is worth a comment since it looks like a leak at a glance.
* `path .push ( ... names )` spreads the whole path; fine at these sizes, but it is the only place with an argument‑count ceiling.

## Test gaps

The suite is well targeted — the numeric‑name case and the path‑copy case are exactly the right paranoid tests. Missing:

* a plain `function Service () { … }` used as a service (the `call` path for something that *is* constructible), and an old‑style constructor that throws without `new`,
* a bound class and a `Proxy` around a class, which are the only reasons the message matching exists,
* nesting three levels deep, to prove `context .path` accumulates rather than resets,
* `context .$` used from a sub‑app *after* that sub‑app has been cached, to prove the cached instance still receives the right path,
* `$` as an object sub‑manifest (currently a miss, see issue 6),
* a service that re‑enters the engine recursively, to prove the entry copy of the path really isolates calls,
* `Symbol .hasInstance` faking an `App` out of `spawn` (currently passes the guard).

## Documentation nits

* The README claims the fallback triggers on “a rejection of the form itself — and only of the form”. As written it triggers on *any* `TypeError` whose message happens to mention `new`, from anywhere inside the service. Soften the claim or fix the code.
* The missing‑service section shows `'math' service is missing` as the message for an unresolved name; once issue 1 is fixed that example becomes `'math nope' service is missing`.
* `package.json` ships no type declarations and has no `types` field. For a package this small an `index.d.ts` is half a page and makes the manifest shape self‑documenting.
