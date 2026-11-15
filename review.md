# Review — `App`

*scope: `index.js` and `README.md`*

## Summary

The idea is tight and the implementation is small enough to hold in the head: one private `#processor`, one bound `#engine`, one `WeakMap` of sub-apps. Routing, the call context and the fallback to `$` are all handled in a single `switch`, and the private `Path` subclass is a neat trick to tell an internal recursive call from a user call without exposing a second entry point.

It works as documented for the common cases. What follows are the rough edges.

## Correctness

### 1. An explicitly passed `undefined` name throws

```js
$ ( undefined, 1 );   // TypeError
$ ();                 // default service
```

`argv .length` is used to detect "no name", so `undefined` reaching the engine from a spread or a variable is rejected while the README promises that "an omitted name … selects the default service". Treating `undefined` (and arguably `null`) like an omitted name would remove a surprise for callers building argument lists dynamically.

### 2. `path .map ( ... )` returns a `Path`, not a plain array

`Path extends Array`, so `Array .prototype .map` builds the result through the species constructor and yields another `Path`. Harmless today — the result is immediately joined — but it means a `Path` instance can be produced outside the class, which is exactly what the sentinel check relies on being impossible. Either use `Array .from ( path, String )`, or defend the invariant:

```js
static #Path = class Path extends Array { static get [ Symbol .species ] () { return Array } };
```

### 3. `spawn` hardcodes `App`

`spawn ( manifest ) { return new App ( manifest ) }` forces every subclass with the same constructor signature to override `spawn` for no reason. `new this .constructor ( manifest )` would make the common case work by default and still let the documented override handle different signatures.

### 4. Self-referential manifests grow a chain of apps

The cache is per app and keyed by the sub-manifest object, so `{ $self: manifest }` spawns a brand new `App` at every level of `$ ( 'self', 'self', 'self', ... )`. A one-line guard covers it:

```js
if ( service === manifest ) return this .engine ( path, ... rest );
```

### 5. `$` can be read twice

When `name` is `''` and `$` is missing, `manifest [ '$' ]` is read once in the switch and once again in the fallback check. With a getter-based manifest the side effect happens twice. Caching the lookup in a local would fix it.

## Documentation

- The `TypeError` list in *Instance properties* should mention `undefined` while behaviour 1 above stands, or the behaviour should change to match the prose.
- Worth stating explicitly that `path` is per call chain, not per stack: a service re-entering through `context .$` starts a fresh path, so `$double` calling `$add` gives the latter `[ 'add' ]`, not `[ 'double', 'add' ]`. The current example quietly shows the single-level case only.
- Worth stating that a missing service falls back to the `$` of *its own* app, never to the root one.
- The two ways to reach `$` (`$ ( '', 'bye' )` and `$ ( 'bye' )` when `$bye` is missing) deliver the same argument list, so a default service cannot tell a name from an argument. That is a deliberate and pleasant property — say so.

## Nits

- `let key = '$' + name` is never reassigned; `const`.
- `let [ name, ... rest ] = argv` allocates a second array on every call; `argv [ 0 ]` plus `argv .slice ( 1 )` only where needed is cheaper on hot paths.
- The engine ends up named `bound #processor`; `Object .defineProperty ( this .#engine, 'name', { value: '$' } )` reads better in stack traces.
- `path` is mutated in place and shared down the chain. It is never observable — every context gets `[ ... path ]` — but a comment saying so would save the next reader a few minutes.

## Suggestions

- No tests ship with the code. The branch table is small and total: primitives, function, object, `null`, missing, with and without `$`, trimmed names, numeric names, forged array names, sub-app caching, cache invalidation on manifest replacement. That is maybe sixty lines of assertions and it would pin the whole contract.
- A `.d.ts` would help consumers, since the engine signature is variadic and the context shape is part of the public API.
- Consider exposing something read-only for introspection (the manifest, or a `has ( name )`), otherwise tooling around an app has no way to list the language it speaks.

## Verdict

Solid core, good separation between routing and manifest. Items 1 and 2 are the ones I would fix before calling the API stable; the rest is polish.
