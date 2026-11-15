# Review — `App`

*Reviewed: `index.js` (the whole implementation) and `README.md`.*

## Verdict

The idea is sharp and the implementation is small enough to hold in one's head: a manifest of `$`‑prefixed properties, one bound engine per app, lazy and cached sub‑apps, and a routing table driven by `typeof`. The `$` prefix neatly sidesteps `__proto__`/`constructor` style name attacks, and the private `Path` marker class is a genuinely clever way to pass hidden state through a public function without letting callers forge it.

What follows is ordered by how much it matters, not by where it appears in the file.

## 1. Correctness and semantics

### 1.1 `path` is relative, not absolute — and it silently changes meaning

This is the one real semantic wrinkle.

When a call descends from the parent, the sub‑app is handed the live path, so the service sees the full route:

```js
$ ( 'user', 'create' );   // path === [ 'user', 'create' ]
```

But when a service re‑enters through its own context, `context.$` is the *sub‑app's* engine, which starts a fresh path:

```js
$create: ( { $ } ) => $ ( 'check' )   // inside that call, path === [ 'check' ], not [ 'user', 'check' ]
```

So `path` means "route from the root" or "route from this app" depending on who called, and a service cannot tell which. Either document it as *path within the current app*, or make it stable. The cheapest way to make it stable is to hand each service an engine that remembers where it stands:

```js
const here = [ ... path ];

const context = {

$: ( ... argv ) => this .#processor ( App .#Path .from ( here ), ... argv ),
path: here

};
```

(`Path.from` needs `Symbol.species` left alone or an explicit `new`, since species is `Array` here.)

### 1.2 A frozen function silently becomes a class

Class detection is `Object.getOwnPropertyDescriptor ( service, 'prototype' ) ?.writable === false`. That is the right test for `class` declarations, and correctly calls arrows, bound functions, methods and generators. It also means:

```js
const service = function ( context ) { return 1 };

Object .freeze ( service );   // now constructed with `new`
```

Freezing a function — a reasonable thing to do to a service — flips its calling convention and the first argument it receives. Worth a line in the README under the class row, since the failure is silent (`new` on a plain function returns an object, not `1`).

### 1.3 The `TypeError` for a bad name can throw a different error

```js
throw new TypeError ( 'service name must be a string or a number. Provided is ' + String ( name ) );
```

`String ( name )` throws "Cannot convert object to primitive value" for `Object.create ( null )`, and for any object with a hostile `toString`/`Symbol.toPrimitive`. The diagnostic path should never be the thing that blows up:

```js
throw new TypeError ( `service name must be a string or a number. Provided is of type ${ typeof name }` );
```

### 1.4 Number names round‑trip through string coercion

`'$' + name` means `$ ( 'item', 1e21 )` looks up `$1e+21`, `-0` looks up `$0`, and `NaN` looks up `$NaN`. All defensible, none documented. A sentence in the README ("numbers are used as given and then coerced to a string, exactly as a property key would be") closes the gap.

### 1.5 Invalid names cannot be caught by `$`

A missing service falls back to `$`, but a *badly typed* name throws before any fallback is considered. That asymmetry is fine, but a reader of the README's "catches calls to missing services" paragraph will not expect it. Say so explicitly.

### 1.6 Things I checked and that hold

- The strict comparisons in `name !== ''` are load‑bearing: with `!=`, the name `0` would be swallowed as the default service. Good.
- The fallback `this .engine ( path, '', ... argv )` cannot recurse forever: the re‑entry name is `''`, so nothing is pushed onto `path` and `$` either resolves to a function or the `ReferenceError` is thrown.
- `service === manifest ? this : ...` keeps a self‑referencing manifest from spawning a tower of apps.
- `[ ... path ]` always yields a plain `Array` regardless of species, so no `Path` instance ever leaks to user code; `Symbol.species` covers the internal `.map` in the error message. Belt and braces, and cheap.
- Field initialisers (`#engine`, `#cache`) run before the constructor body, but neither reads `#manifest`, so the ordering is safe.

## 2. Design

### 2.1 The context is thin for arrow services

An ordinary function reaches the manifest through `this`; a class gets it as an explicit argument; an **arrow** function gets neither. Since arrows are the most idiomatic way to write a short service, the context should carry the manifest too:

```js
const context = { $: this .engine, manifest, path: [ ... path ] };
```

That also makes the class and function signatures tell the same story.

### 2.2 `spawn` is unguarded

If an override returns something that is not an `App`, the failure surfaces as `subapp.engine is not a function` several frames away from the mistake. One check pays for itself:

```js
const subapp = this .spawn ( service );

if ( ! ( subapp instanceof App ) )
throw new TypeError ( 'spawn must return an App' );
```

### 2.3 Getters and proxies are an undocumented feature

`manifest [ key ]` means a manifest can expose **dynamic services** through getters, and a `Proxy` manifest can implement a catch‑all far more precisely than `$`. That is a strength of the design and deserves a short README section. The caveat belongs with it: the getter runs on *every* resolution, including the `typeof manifest .$ === 'function'` probe, so it must stay cheap and side‑effect free.

### 2.4 No introspection

There is no way to ask an app what it answers to. For a project that frames itself as "apps as languages", something like a read‑only list of service names would help tooling, REPLs and error messages ("did you mean…"). Not urgent, but it is the first thing a user will miss.

## 3. Small things in `index.js`

- `let key = '$' + name;` is never reassigned — `const`.
- `argv .length &&` is redundant: an empty `argv` always yields `name === undefined`, which the next test already rejects.
- The local `process` shadows Node's global `process` inside that block. Rename it to `context`, which is also the word the README uses.
- `path .map ( name => String ( name ) )` can be `path .map ( String )` — `String` ignores the index argument — though keeping the arrow is defensible as a habit.
- Consider `Object.freeze` on the context object so a service cannot quietly mutate what its siblings receive.

## 4. Documentation

The README is unusually good: the resolution table is the right shape, and the `undefined` vs `null` vs `''` examples are exactly the ones a user trips over. I verified every example against the implementation and they all produce the stated results. Gaps to close, all of them additive:

- `path` is relative to the app that handled the call (§1.1).
- freezing a function service turns it into a constructed one (§1.2).
- an invalid name throws before `$` is consulted (§1.5).
- the unresolved name is already in `path` when `$` catches the call.
- numbers are coerced to property keys (§1.4).
- getters and `Proxy` manifests (§2.3).

## 5. Repository

There is no `package.json`, no test suite and no type declarations. For a library whose whole contract is "which of these five `typeof` branches do I land in", a table‑driven test file would be short and would pin every edge case listed above. A hand‑written `index.d.ts` — or JSDoc generics — would also let editors show the context argument, which is the least discoverable part of the API.

## 6. Priority

1. Decide and document what `path` means (§1.1).
2. Fix the `String ( name )` hazard in the `TypeError` (§1.3).
3. Add `manifest` to the context (§2.1).
4. Document the frozen‑function gotcha and the getter/proxy capability (§1.2, §2.3).
5. Tests, `package.json`, types (§5).

Nothing here is a defect that breaks a documented use; the implementation does what the README promises. The findings are about the edges where behaviour is surprising or silent.
