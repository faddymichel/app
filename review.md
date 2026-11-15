# Review — `App`

Scope: `index.js` (the whole implementation) and `README.md` (the documented contract).

## Verdict

The idea is strong and the implementation is small enough to be read in one sitting. A manifest is plain data, the `$` prefix keeps the service namespace away from the rest of the object, nesting falls out of the design for free, and `main` is bound once so it can be destructured. Nothing here fights the language.

What holds it back is a handful of edge cases around the empty name, the internal `Path` value travelling in the public argument list, and the absence of tests and types. None of them are deep: they are all local fixes.

## What works well

- **Data over control flow.** The manifest is inert; `App` is the only moving part. Easy to serialise, inspect, compose.
- **`$` prefix as a namespace.** Reading `manifest [ '$' + name ]` makes it impossible to reach `constructor`, `toString` or any other inherited member by crafting a name. This is the single best decision in the file.
- **Inherited properties are honoured**, so a class instance is a valid manifest and services can use `this`. The `service .call ( manifest, ... rest )` receiver is the right choice.
- **Functions are never sub-manifests.** Explicit, documented, and it removes the ambiguity of callable objects.
- **Recursion goes through the public `main` getter**, so a subclass that overrides `main` stays in control of nested calls.
- **`spawn ()` as the extension seam** is a clean answer to the "my subclass has a different constructor" problem.
- **`WeakMap` cache** keyed by the sub-manifest object: identity is stable and nothing is retained artificially.

## Issues

### 1. `$` is called with two different shapes — *medium*

As the main service it receives `... rest`; as the fallback it receives the full `... argv`, name included:

```js
main ( '', 'a' );      // $ ( 'a' )
main ( 'nope', 'a' );  // $ ( 'nope', 'a' )
```

A single function cannot tell the two apart, so it cannot reliably read `argv [ 0 ]` as a command name. Either always pass `... argv` (and let the main-service case receive the empty name), or pass the resolution state explicitly, for example `$ .call ( manifest, { name, path, argv } )`. Pick one and document it.

### 2. The internal `Path` travels in the public argument list — *medium*

`subapp .main ( path, ... rest )` prepends a private `Array` subclass to the arguments. For `App` this is invisible, but the README states that `spawn ()` may return *"any object exposing a compatible `main`"* — such an object receives a mystery array as its first argument, and there is no documented way to recognise or forward it. A well-known `Symbol` property on an options object, or a second (non-variadic) parameter, would keep the public signature honest. At minimum, document that the sub-application contract is `main ( path, ... rest )`.

### 3. Cyclic manifests overflow the stack — *low, but it is a hang*

```js
const m = {}; m .$db = m;
new App ( m ) .main ( 'db', 'db', 'db' ); // fine
new App ( { get $ () { return this } } ) .main (); // RangeError
```

The cache prevents respawning but not re-entry. A depth guard in `#main`, or refusing a sub-manifest already present on the current path, would fail loudly instead of crashing.

### 4. Empty-name requests vanish from the reported path — *low*

A name that trims to `''` is dropped before `path .push`, so an error raised later reports a route the user never typed. Pushing the normalised name — or recording the raw one — makes the message match the command line.

### 5. Error message for a top-level miss is empty — *low*

When `path` is empty the thrown text reads `'' service is missing`. Special-case it: `main service is missing`.

### 6. Falsy result from a custom `spawn ()` is respawned forever — *low*

`if ( ! subapp )` treats any falsy cached value as absent. `if ( ! this .#cache .has ( service ) )` is the exact test.

### 7. `undefined` as an explicit name throws — *low, worth documenting*

`main ( undefined, 'x' )` raises a `TypeError`, while `main ()` resolves `$`. Defensible, but surprising when arguments are forwarded from somewhere else; spell it out in the README.

## Smaller notes

- `path .map ( name => String ( name ) ) .join ( ' ' )` — `join` already stringifies; `path .join ( ' ' )` is equivalent here since symbols are rejected upstream.
- `let key = '$' + name` is never reassigned: `const`.
- The default `spawn ()` hardcodes `new App ( manifest )`. `new this .constructor ( manifest )` would make single-argument subclasses work with no override at all, and the documented override still covers the rest.
- `instanceof App .#Path` is realm-bound. Irrelevant today, relevant the day a manifest crosses a `vm` boundary.
- Services are read with a plain property access, so getters on the manifest run on every resolution. Intentional and useful (lazy sub-manifests), but it means resolution is not side-effect free — say so.

## Missing around the code

- **Tests.** The resolution table in the README is a ready-made test matrix: one case per row, plus trimming, nesting, caching identity, fallback, and each throw site.
- **Types.** A hand-written `index.d.ts` would be a few lines and would document `spawn ()` better than prose.
- **Packaging.** No `package.json` / `exports` field in the provided files; the README imports `'./index.js'` while the examples speak of a `tool` binary.

## Documentation

- Step 4 says the fallback receives *"the whole untouched argument list"*. Inside a sub-application that is only the arguments left for that level — worth a sentence, since the error messages do show the full path and the asymmetry is confusing.
- The caching paragraph says the entry is released *"as soon as the manifest itself becomes unreachable"*. True for the `WeakMap`, but the parent `App` holds the root manifest strongly, so any sub-manifest reachable from it is retained for the life of the app. Reword as "keys are held weakly".
- The `Resolution` table does not mention that `$` must be a **function** to act as a fallback; an object `$` answers `main ()` but is skipped when a named lookup fails.

## Suggested order of work

1. Settle the `$` calling convention (issue 1) — it is the only one that changes the public contract.
2. Formalise how `path` reaches a sub-application (issue 2).
3. Add the test suite, then fix issues 3–6 against it.
4. Ship types and the README corrections.
