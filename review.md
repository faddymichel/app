# Review — `App`

**Scope:** `index.js`, `test.js`, `README.md`, `examples/*`, `package.json`.

**Verdict:** a genuinely small, coherent library — one file, no dependencies, one idea carried all the way through (*a manifest is an object, `$…` properties are services, objects nest, the path is a private token*). The implementation is careful: the path cannot be forged, subapps are cached in a `WeakMap`, `Symbol.species` keeps path slices plain, and the `new Array ( length )` trap is explicitly avoided. Most of my notes below are about the **API surface and the documentation**, not about broken code. There is one design wart I consider important (#1) and one documentation trap that will bite every first user (#2).

## What works well

- **Single entry point.** `app .$` is a stable bound function, so destructuring it and passing it around just works, and the test suite pins that down.
- **The private path token.** Making the path an instance of a private `Array` subclass is a neat way to have an internal first parameter that callers cannot spoof, while `[ ... path ]` hands out a harmless plain copy.
- **Prefix-scoped lookup.** Because the key is `'$' + name`, user-supplied names can never reach `constructor`, `__proto__` or any ordinary property. That is a real security property for a router, and it comes for free.
- **Lazy, cached subapps.** Nothing is built until a branch is actually walked, and `spawn` is the one seam subclasses need.
- **Self-reference handling.** `service === manifest ? this : cache .get ( service )` avoids a pointless extra app and makes cyclic manifests safe.
- **Tests.** ~30 focused cases, including the awkward ones (numeric names, unwritable `prototype`, forged path, inherited services, spawn contract).

## Correctness and design

### 1. The default service has two different signatures — high

Reached directly, `$` receives the arguments after the name:

```js
app .$ ( '', 'ping' );   // $ ( context, 'ping' )
```

Reached as a fallback, it receives the *name* and then the arguments:

```js
app .$ ( 'ping' );       // $ ( context, 'ping' )
```

These two calls are indistinguishable inside `$`, yet they mean opposite things. Worse, `app .$ ()` calls `$ ( context )` with nothing at all, which is why the README has to print `unknown service 'undefined'`.

The argument list is being overloaded to carry metadata. Put the metadata in the context instead, where it is unambiguous and costs nothing:

```js
const context = Object .freeze ( { $: …, path: [ ... path ], name } );
```

Then a router is simply `$ ( { name }, ... arguments )` and the fallback can forward `... rest` only. Adding `context .name` is backwards compatible and I would do it before 1.1.

### 2. An object service can never be a *value* — high (and the docs trap)

Every non-null object is a manifest, full stop. So this, straight from the README and `examples/13`:

```js
$store: new Store
```

is not "a store service", it is "a sub-manifest with no services". `app .$ ( 'store', 'get', 'k' )` throws `Service 'get' at [App: . store] is missing`. The example gets away with it only because it never calls the store.

Two things to do:

- fix the example (`$store: () => store`, or drop `Store` entirely — it adds nothing to that sample),
- state the rule explicitly in the README: **to expose an object as a value, wrap it in a function**. This is the single most surprising consequence of the design and it currently appears nowhere.

### 3. Trimming is not applied consistently — medium

`name` is trimmed for the lookup, but the fallback forwards the *raw* `argv`:

```js
return this .$ ( path, '', ... argv );
```

so `app .$ ( '  pong  ' )` hands `'  pong  '` to the default service while the engine itself searched for `$pong`. Forwarding the normalised name fixes it, at the cost of turning `app .$ ()` into `$ ( context, '' )` instead of `$ ( context )` — another reason to move the name into the context (#1) and forward `... rest` only.

### 4. `null` and `undefined` names are not symmetric — low

`app .$ ( undefined )` is the default service, `app .$ ( null )` is a `TypeError`. Callers doing `app .$ ( lookup () )` will hit this. Either accept both as "no name", or document the asymmetry next to the trimming note.

### 5. The path token does not survive two copies of the package — low

`argv [ 0 ] instanceof App .#Path` is identity based. If `spawn` ever returns an `App` from a different copy of the module (duplicated `node_modules`, two majors side by side, another realm), the path is read as a service name and the user gets `service name must be a string. Provided is of type object` — an error that points nowhere near the cause. Either brand the path with `Symbol .for ( '@faddymichel/app:path' )`, or document that a subapp must come from the same module instance and say so in the `spawn` section.

### 6. Accessor services are read twice on the fallback path — low

When the service is missing, `manifest .$` is read for the `typeof` check and then read again by the recursive call. A manifest exposing `$` as a getter with side effects runs it twice. Hoisting it into a local and switching on that avoids the double read.

### 7. Trivia

- `Object .defineProperty ( fn, 'name', { value } )` keeps the original attributes, so `name` stays `configurable: true` — outside code can redefine it. Harmless, but if the name is meant as a diagnostic anchor, pin it.
- `this .$ .bind ( this, … )` rebinds an already bound function; the `this` argument is a no-op. `this .#engine .bind ( null, path )` says the same thing more honestly.
- The comment "which makes stack traces readable" deserves a quick check: V8 frequently prints the *compiled* name of a bound function (`bound #processor`) rather than a redefined own `name` property. Worth confirming with a `console .trace ()` inside a nested service before relying on it.

## API ergonomics

### 8. A nested service cannot reach the root

`context .$` only sees siblings, and `context .path` tells a service *where* it is without giving it any way to go there. Today the only workaround is wiring `$root: manifest` by hand (the `$self` test shows the mechanism). A `context .root`, or an absolute form of lookup, would remove a lot of manual wiring in real apps. If this is deliberate — services should not reach upward — say so in the README, because readers will look for it.

### 9. Engine names are inconsistent

`app .$ .name` is `'app'`, but `context .$ .name` for a root service is `'App: .'`. Same object graph, two naming schemes. Pick one.

### 10. `path .value` mixes label and path

`'App: . math'` embedded in `at [App: . math]` reads as doubled punctuation. I would keep `Path` purely structural (`toString()` → `math.vector`) and let the error message supply the framing: `Service 'div' at [math.vector] is missing`.

### 11. Extra arguments are silently dropped

`app .$ ( 'version', 'oops' )` returns `'1.0.0'` and ignores the rest. Lenient is a defensible choice; it just needs one line in the README so it is a choice and not a surprise.

### 12. Subclasses cannot see their own manifest

`#manifest` has no accessor, so a subclass can act on the manifest it was *given* in `spawn` but never inspect its own. A `get manifest ()` (or a protected-by-convention one) would make subclassing meaningfully more useful.

### 13. No introspection, no symbol names

There is no way to ask "does this app have `x`?" without `try`/`catch`, and no way to enumerate services for a CLI or a help screen. A tiny `has ( name )` and `names ()` pair would be cheap. Symbol-keyed services are out by construction — fine, but worth stating.

## Performance

Per function-service call the engine allocates: two `Path` copies, one plain array copy, one bound function, one `defineProperty`, one `Object .freeze`, plus the `map ( String ) .join` behind `path .value` — and that join happens **even when nobody reads the name**. For a hot router that is a lot of garbage for a property lookup. Cheap wins, in order:

- make the engine name lazy (`{ get: () => path .value, configurable: true }`),
- build `context .path` lazily behind a cached getter,
- reuse the `Path` instance for the context engine instead of copying it twice.

None of this changes behaviour, and the test suite would catch it if it did.

## Tests

Solid. Gaps I would fill:

- the default service reached directly vs. as a fallback (locks down #1 whichever way it is resolved),
- a service exposed through a getter, and a manifest that is a `Proxy`,
- `$` as a nested manifest *and* a missing name — today that throws `ReferenceError` instead of routing, which is correct per the code but undocumented and untested,
- the same nested manifest object shared by two parent apps (each gets its own subapp — intended, but unpinned),
- `Object .create ( null )` manifest plus a polluted `Object .prototype .$evil`, to pin the prefix-scoping guarantee,
- recursion depth / a long path, to pin the `push` spread.

## Documentation

- The object-as-manifest rule (#2) needs its own short section.
- `examples/12`: `$config` is defined and never used; `$url` reads its siblings. Remove it or make `$url` actually read from `$config`.
- `examples/13`: `$store` is dead weight and misleading (#2).
- In the todo example, `` `${ path }` `` stringifies the array with commas (`'a,b'`). Use `path .join ( ' ' )` as the other snippets do.
- Add the lookup-safety note: names are prefixed with `$`, so untrusted names cannot reach ordinary properties — but inherited properties *are* services, so a polluted `Object .prototype` can inject them; `Object .create ( null )` is the hardened option.
- Document the trimming/`null` asymmetry together (#3, #4) in **Notes**.

## Packaging

- No `types` / `.d.ts`. The API is hard to type precisely, but even `$ ( ... argv: any[] ): any` plus the `spawn` signature makes editors useful.
- `files` ships `test.js` and `examples`. Intentional? If the examples are meant as documentation, keep them; `test.js` could go.
- Examples resolve `@faddymichel/app` from inside the package thanks to self-reference via `exports` — good. Add a script that runs every example (`node examples/*.js`) and wire it into `npm test`, so a snippet that lies (like #2) fails loudly instead of sitting in the README.
- Consider `"sideEffects": false` and a `CHANGELOG.md` now that the version is 1.0.0.

## Shortlist

1. Add `context .name` and settle the default-service signature (#1, #3).
2. Fix `$store` in the README and `examples/13`, and document objects-are-manifests (#2).
3. Decide on root/parent access, then document the decision (#8).
4. Run the examples in CI.
5. Lazy engine name and lazy `context .path` (performance).
