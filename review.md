# Review — `index.js`

## Summary

A small service locator: a manifest object is walked with `app .main ( 'a', 'b', ... args )`, where every path segment is looked up on the manifest, plain objects become nested sub-apps, functions are the actual services, and primitives are returned as-is. The design is compact and the privacy discipline (`#manifest`, `#cache`, `#main`, `#Path`) is good — the path sentinel can never be forged from the outside, and `main` is locked with `Object .defineProperty`. Below: what I think is wrong, what is risky, and what is only taste.

## Bugs

### 1. `'$undefined'` is a reachable service name

When `argv` is empty, the `switch` on `typeof name` is skipped but `key` is still computed:

```js
const key = typeof name === 'symbol' ? name : '$' + name;   // name === undefined → '$undefined'
```

So `app .main ()` looks up `manifest [ '$undefined' ]` before falling back to `manifest [ App .main ]`. A manifest that happens to declare `$undefined` hijacks the no-argument call. Better to short-circuit before the lookup:

```js
if ( ! argv .length ) return this .main ( path, App .main );
```

### 2. String and number names collide

`1` and `'1'` both produce `'$1'`. That may be intended, but nothing says so; either document it or keep numbers out of the accepted types.

### 3. Error paths are asynchronous, the constructor’s is not

`#main` is `async`, so the `TypeError` for a bad service name and the `ReferenceError` for a missing service are rejections, while the constructor’s `TypeError` is thrown synchronously. Callers therefore need two different error-handling styles. Also, every primitive service is wrapped in a promise, which forces `await` on calls that are purely synchronous. Worth deciding explicitly: either stay async everywhere (and say so in the docs) or make `#main` sync and let services return promises on their own.

## Risks / rough edges

### 4. `typeof manifest !== 'object'` rejects functions and class objects

The message says *“manifest must be an object of any class”*, but `typeof` reports `'function'` for functions and classes, so a class used as a namespace (`new App ( class { static [ App .main ] () {} } )`) is refused. If that is deliberate, the message should say “must be a non-function object”. Note `null` is already handled, and arrays currently pass.

### 5. `new this .constructor ( service )`

The comment acknowledges it, but it is still a hard constraint on every subclass: the first parameter must stay the manifest. `Symbol .species`, or a protected `#spawn ( manifest )` hook, would make the contract explicit instead of implicit.

Related: since `main` is defined as a **non-configurable own property** in the constructor, a subclass cannot re-define it on the instance (`defineProperty` would throw) and cannot shadow it from its prototype. That is the point, but it should be written down.

### 6. The fallback re-enters the public `main`

```js
if ( typeof fallback === 'function' ) return this .main ( path, App .main, ... argv );
```

This costs an extra dispatch round and pushes `App .main` onto `path`, so any error raised deeper reports a path containing `Symbol(app/main)`. Calling `fallback .call ( manifest, ... argv )` directly would be cheaper and keep the path clean — unless re-entry is wanted so that `App .main` itself can be a sub-manifest, in which case say so in the comment.

### 7. The manifest is shared, not owned

`#manifest` keeps a live reference; mutating the manifest after construction silently changes the app, and `#cache` still hands out the sub-app built from the *old* object only if the object identity is kept. Consistent, but worth a line of documentation.

### 8. Symbol names are used unprefixed

Strings get a `'$'` prefix, which nicely keeps `toString`, `__proto__`, etc. out of reach. Symbols are passed straight through and inherited properties are explicitly allowed, so well-known symbols inherited from a prototype (e.g. a custom `Symbol .iterator`) are reachable as services. Low risk, but it breaks the symmetry the `'$'` prefix establishes.

## Nits

* The fall-through from `case 'object'` to `case 'undefined'` is intentional and commented, but most linters will flag it; a `// falls through` marker on the line before `case 'undefined'` silences them.
* `path .map ( name => String ( name ) )` can be `path .map ( String )`.
* `const [ name, ... rest ] = argv;` copies the array on every hop; `argv [ 0 ]` plus `argv .slice ( 1 )` is the same cost, and `rest` is only needed on two branches.
* `Path extends Array` means `path .map ( ... )` returns a `Path`, not an `Array`. Harmless here, but a `WeakSet` of path arrays, or a private symbol tag, would avoid the subclass semantics entirely.
* `App .main = Symbol .for ( 'app/main' )` uses the global registry, so the key is shared with anything else that picks `'app/main'`. That is presumably the interop goal; mention the trade-off.
* Binding `main` per instance adds one closure per app and per sub-app. With the cache that is bounded, but a prototype method guarded by the private `#Path` check would be free.

## Good

* Recursion always consumes one `argv` element, so cyclic manifests cannot loop forever.
* `#cache` as a `WeakMap` keyed by the sub-manifest gives stable sub-app identity without retaining dead manifests.
* The accumulated `path` produces genuinely useful `ReferenceError` messages.
* The default `HelloManifest` makes `new App () .main ()` work out of the box — a nice smoke test.

## Suggested next steps

1. Fix the `'$undefined'` lookup.
2. Decide and document the sync/async error contract.
3. Add JSDoc (or types) for `main`’s signature, the `App .main` fallback, and the subclass constructor contract.
4. Add tests for: missing service, `null` service, primitive service, nested sub-manifest reuse from the cache, invalid name type, and the no-argument call.
