# Review — `index.js`

## Summary

`App` is a small dispatcher: a *manifest* maps keys to handlers, and `main ( key, ... rest )` resolves the key, calls the handler, or recurses into a nested manifest wrapped in a sub-`App`. The design is compact and the recursion is clean. The points below are mostly about edge cases, predictability and subclassing.

## What works well

* **Own-property lookup.** Using `Object .hasOwn ( manifest, key )` instead of `key in manifest` avoids resolving `toString`, `constructor` or `__proto__` as services. Good instinct.
* **Bound entry point.** `Object .defineProperty ( this, 'main', { value: this .#main .bind ( this ) } )` makes `main` detachable (`const { main } = app`) and non-writable / non-enumerable. Nice.
* **Sub-app caching.** The `WeakMap` keyed by the nested manifest object avoids re-allocating a sub-`App` on every call and lets the entry be collected with the manifest.
* **No race in the cache.** There is no `await` between `has` / `get` and `set`, so concurrent calls cannot create two sub-apps for the same manifest.
* **Symbol-safe error.** `String ( key )` in the `ReferenceError` prevents the implicit-conversion `TypeError` a symbol key would otherwise throw.

## Issues

### 1. Empty `argv` silently becomes the key `"undefined"` — *minor*

`app .main ()` destructures `key === undefined`, which `Object .hasOwn` coerces to the string `"undefined"`. A manifest that happens to define `undefined` as a key would be invoked by an argument-less call. Treat a missing key as "go straight to the fallback":

```js
if ( ! argv .length || ! Object .hasOwn ( manifest, key ) ) { /* fallback */ };
```

### 2. The fallback lookup is inconsistent with the service lookup — *minor*

Services must be own properties, but `manifest [ Symbol .for ( 'app/main' ) ]` is read through the prototype chain. Either guard it the same way, or document that the fallback is deliberately inheritable (it is actually a useful feature — a shared base manifest could provide one — but it should be a decision, not an accident).

### 3. `new this .constructor ( service )` is fragile — *moderate*

Two problems:

* a subclass with a different constructor signature (`new Logger ( manifest, stream )`) breaks on every nested manifest;
* `constructor` is just an own/inherited property — a manifest-driven subclass can redefine it.

Safer options: hard-code `new App ( service )`, or expose an overridable protected hook:

```js
#spawn ( manifest ) { return new App ( manifest ); };
```

### 4. A non-callable, non-object service swallows the remaining arguments — *moderate*

```js
return service; // `rest` is dropped, no warning
```

`app .main ( 'version', 'extra', 'args' )` returns the version and silently ignores the rest. Constant services are a legitimate feature, but extra arguments are almost certainly a caller bug — consider throwing when `rest .length` is non-zero, or at least documenting the behaviour.

### 5. `typeof service === 'object'` is broader than "nested manifest" — *minor*

Arrays, `Date`, `Map`, class instances and `Promise`s all take the recursion branch and end up as sub-apps. An array manifest actually works (indices are own properties), but `app .main ( 'createdAt', 'getTime' )` throwing `unknown service 'getTime'` on a `Date` is confusing. Consider restricting recursion to plain objects (`Object .getPrototypeOf ( x ) === Object .prototype || x === null`) or marking nested manifests explicitly with a symbol.

### 6. Manifest validation rejects callables — *minor*

`typeof manifest !== 'object'` throws for a function, yet a function is a perfectly good manifest carrier (it can hold properties and a `Symbol .for ( 'app/main' )`). If that is intentional, fine; otherwise:

```js
if ( manifest === null || ( typeof manifest !== 'object' && typeof manifest !== 'function' ) ) throw new TypeError ( 'manifest must be an object' );
```

### 7. The manifest is captured by reference — *informational*

Callers keep a live handle and can add, remove or replace services after construction. The `WeakMap` then caches a sub-app for a manifest that is no longer reachable from the parent. Shallow-freezing or copying on construction would make instances predictable; keeping the reference is fine if hot-reloading services is a goal — just state which one it is.

### 8. Missing introspection — *informational*

There is no way to ask an app what it can do. A `Reflect .ownKeys`-based `services` getter (or including the available keys in the `ReferenceError` message) would make the error far more actionable:

```js
throw new ReferenceError ( `unknown service '${ String ( key ) }' — expected one of: ${ Reflect .ownKeys ( manifest ) .map ( String ) .join ( ', ' ) }` );
```

## Nits

* `let [ key, ... rest ]` — `key` is never reassigned, `const` is enough.
* `new WeakMap` — the parentheses are optional but `new WeakMap ()` reads better and is consistent with the rest of the call style.
* Trailing `;` after the class methods and after `if` / `else` blocks is syntactically harmless but unusual; worth settling in one direction.
* `#main` is `async`, so even the synchronous paths (constant services, the `ReferenceError`) are deferred to a microtask / rejected promise. That is consistent, but callers must always `await` — document it.
* JSDoc on the constructor and on `main` would pay for itself here, since the manifest contract (functions, nested objects, constants, `Symbol .for ( 'app/main' )`) is entirely conventional.

## Verdict

Solid core. Nothing is broken for well-formed input; the risks are all in under-specified edges — empty `argv`, non-plain objects, extra arguments to constant services, and subclass construction. Fixing items 1, 3 and 4 and writing down the manifest contract would make this comfortable to depend on.
