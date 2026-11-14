# Review — `index.js`

Small, elegant service-locator. The private `#Path` protocol, the `'$'` prefix for string/number keys and the `WeakMap` cache are good ideas. Below are the issues I found, worst first.

## Blocking

### 1. Syntax error in the `ReferenceError` message

```js
throw new ReferenceError ( `'${ path .map ( name => String ( name ) .join ( ' ' ) }' service is missing` );
```

The `.join` is applied to `String ( name )` instead of to the mapped array, and `map (` is never closed, so the whole module fails to parse. Fix:

```js
throw new ReferenceError ( `'${ path .map ( name => String ( name ) ) .join ( ' ' ) }' service is missing` );
```

Note that `path` is a `Path` (an `Array` subclass), so `map` returns a `Path`, not a plain array — harmless here, but worth keeping in mind.

## Correctness

### 2. Implicit fallthrough `'object'` → `'undefined'`

It works (a `null` service is meant to be "missing"), but it is invisible to a reader and most linters will flag it. Make it explicit:

```js
case 'object':

if ( service === null ) return this .#missing ( path, argv );

// ... sub-manifest handling
```

or simply test `service === null` before the `switch`.

### 3. Sub-manifest reached with no remaining name

`app .main ( 'db' )` where `db` is an object resolves to `subapp .main ( path )`: `name` is `undefined`, so it throws `TypeError: service name must be a symbol, a string or a number` instead of the more useful behaviour of delegating to the sub-manifest's `[ App .main ]` (or a `ReferenceError`). Suggested: when `argv` is empty after the path, route to `App .main` of that manifest.

### 4. `'$' + name` collides string and number keys

`main ( 1 )` and `main ( '1' )` both resolve to `$1`. Fine if intended, but it should be documented; otherwise encode the type in the key.

### 5. Infinite-ish recursion guard for the fallback

`this .main ( path, App .main, ... argv )` is safe only because `manifest [ App .main ]` was just checked to be a function. If a subclass overrides `#main`'s lookup, or if `App .main` is later re-assigned to a non-function between the check and the call, the recursion is no longer guaranteed to terminate. Calling the fallback directly (`return fallback .call ( manifest, ... argv )`) is simpler and removes the risk — at the cost of not re-entering the `switch`.

## API / design notes

### 6. `#main` is `async`, so every service becomes a promise

Even `main ( 'name' )` on a plain string service returns a `Promise`. That is a legitimate choice (uniform API), but it should be stated in the docs: the default `HelloManifest` returns a promise, which surprises first-time users.

### 7. Function services get no access to the app

`service .call ( manifest, ... rest )` gives the service its manifest as `this` but no way to resolve other services (no `app`, no `path`). A service that needs a dependency has to reach it through `this .$other`, which is a raw value, not a resolved one. Passing the app (or a bound resolver) as the last argument would make the container actually composable.

### 8. Class services

A service that is a `class` is `typeof 'function'` and is therefore *called* without `new`, which throws. Either document it or detect `prototype`-bearing functions.

### 9. `new this .constructor ( service )`

The comment acknowledges it, but it is a real constraint: any subclass must keep the single-argument signature. Consider a protected static factory (`static #create` / `static from`) so subclasses have one explicit extension point.

### 10. `Symbol .for ( 'app/main' )`

The global symbol registry makes the key cross-realm and cross-library shareable — good for interop, but `'app/main'` is a very generic name and may clash. Something like `'@scope/app#main'` is safer.

### 11. Symbol keys are not prefixed

String/number names are namespaced with `'$'`, but symbol names are used as-is, so `main ( Symbol .toPrimitive )` or `main ( Symbol .iterator )` can hit inherited prototype members. Minor, but it breaks the "only declared services are reachable" invariant.

## Nits

* `main` is defined with `Object .defineProperty` but has no `name`/docs; `{ value: ..., writable: false, enumerable: false, configurable: false }` spelled out would document the intent better than relying on defaults.
* `const [ name, ... rest ] = argv;` allocates a new array on every call; `argv [ 0 ]` + `argv .slice ( 1 )` is equivalent and no clearer, so this is fine — just noting the hot path.
* `NaN` as a name produces the key `$NaN`; probably worth rejecting non-finite numbers in the name validation.
* The `TypeError` in the constructor also rejects functions as manifests, although a function is a perfectly usable namespace object. `typeof manifest !== 'object' && typeof manifest !== 'function'` would be more permissive.

## Verdict

One blocker (#1, the file does not parse), two real behaviour bugs (#2, #3), the rest are documentation and design choices. Once #1 is fixed the design holds up well.
