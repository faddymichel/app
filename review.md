# Review — `App`

*Reviewed: `index.js` (engine) and `README.md` (documentation).*

## Summary

The design is small, sharp and coherent: one private processor bound once per app, a `$` prefix that makes the manifest a closed vocabulary, lazy and cached sub‑apps, and a private `Path` class used as an unforgeable continuation token. Resolution rules are regular enough to be held in the head, and the documentation reads like a spec rather than a tour.

One real bug, one infinite‑recursion trap, and a handful of smaller points follow.

## Bugs

### 1. `new App .#Path ( ... path )` breaks on a single numeric name — *high*

```js
$: this .engine .bind ( new App .#Path ( ... path ) ),
```

`Path` extends `Array`, so spreading a one‑element path into its constructor hits the `Array ( length )` overload:

```js
const app = new App ( { $3: ( { $, path } ) => path } );

app .engine ( 3 );     // context path is [ <3 empty items> ], not [ 3 ]
```

and a name that is not a valid array length throws before the service is even entered:

```js
new App ( { $NaN: () => 1 } ) .engine ( NaN );    // RangeError: Invalid array length
new App ( { '$-1': () => 1 } ) .engine ( -1 );    // RangeError: Invalid array length
new App ( { '$1.5': () => 1 } ) .engine ( 1.5 );  // RangeError: Invalid array length
```

This contradicts the README, which promises that `NaN` names `$NaN` and that numbers are legal names everywhere. It only shows up when the *whole* path is a single number, which is exactly why it would survive a casual test suite.

Fix — build the copy without the length overload:

```js
$: this .engine .bind ( App .#Path .from ( path ) ),
```

`Array.from` constructs with no arguments and then fills, so the subclass is preserved and the single‑number case is safe.

### 2. A manifest whose `$` is itself loops forever — *medium*

```js
const manifest = {};

manifest .$ = manifest;

new App ( manifest ) .engine ();   // RangeError: Maximum call stack size exceeded
```

`service === manifest` short‑circuits the spawn and re‑enters `this .engine ( path, ... rest )`; with an empty `rest` the next call resolves `$` again, unchanged. The README advertises the self‑referential manifest as a feature ("the app routes the call back into itself") without noting that the default service is the one case where it cannot terminate. Either reject `service === manifest` when `name === ''`, or document the hazard.

### 3. The `$` probe can disagree with the `$` that is used — *low*

The fallback checks `typeof manifest .$ === 'function'` and then re‑enters the processor, which reads `$` a second time. For a getter or a `Proxy` manifest the two reads can return different values: an object on the second read is routed as a sub‑manifest, a primitive is returned as is, and `undefined` throws a `ReferenceError` whose path now ends in an extra empty segment. The README warns that the trap runs twice, but not that the two results are not reconciled.

## Design notes

- **Internal calls go through the public API.** The processor re‑enters via `this .engine` and spawns via `this .spawn`. A subclass that overrides either one is handed the private `Path` instance as a first argument — a leak of the token the design otherwise guards well, and a way to break routing by accident. Using `this .#engine` for the internal hops would keep the protocol private while leaving `spawn` as the documented extension point.
- **Context cost.** Every function service pays for an object literal, a `bind` and an `Object .freeze`, whether or not it reads the context. Lazy getters on a frozen object (`get $ ()`, `get path ()`) would keep the contract and drop the cost for the common `( context, a, b ) => a + b` shape.
- **`path` keeps raw numbers.** The key is coerced (`'$' + -0` → `'$0'`) but `path` holds `-0`, so `context .path` and the key can disagree for `-0`, `1e21` or `NaN`. Pushing `String ( name )` would make `path` exactly the list of resolved names.
- **`undefined` swallows the rest.** `$ ( undefined, 'add', 2, 3 )` does not route to `add`; it calls `$` with `( 'add', 2, 3 )`. That follows from the rules as written, but it is the one place where an accidental `undefined` silently changes the meaning of a call instead of failing.
- **No introspection.** There is no way to ask an app which services it answers, which makes help text, completion and dispatch tables impossible to build from the outside. A `services` getter over `$`‑prefixed keys (owned and inherited) would fit the spirit of the thing — though it cannot work for a `Proxy` manifest.

## Documentation notes

- The exceptions list for `engine` should mention the `RangeError` (until bug 1 is fixed) and the recursion of bug 2.
- Worth stating explicitly that `context .manifest` is the live manifest, not a copy: the context is frozen, what it points at is not.
- Worth stating that a sub‑app is cached per parent app, so the same sub‑manifest reached under two different names shares one sub‑app — harmless, since the path travels with the call, but surprising to a reader of `spawn`.
- `boolean` services are returned as is, so `$ready: false` is a valid service, while `$ready: null` is "missing". The table says it; a sentence under *Service resolution* would make the `null`/`false` asymmetry hard to miss.

## Nitpicks

- `subapp = this .spawn ( service )` is missing its semicolon; ASI saves it, but it is the only statement in the file without one.
- `let [ name, ... rest ] = argv` allocates a second array on every call and on every hop; `argv .slice ( 1 )` after the type check would do the same work once the name is known to be valid.
- The bound engine reports as `bound #processor` in stack traces; a named wrapper would read better in errors from user code.

## Suggested tests

1. `$ ( 3 )`, `$ ( NaN )`, `$ ( -1 )`, `$ ( 1.5 )` on function and class services — covers bug 1.
2. `context .path` after a single numeric name, and after `context .$` re‑entry.
3. A manifest with `$` pointing at itself — covers bug 2.
4. A getter `$` that returns a function once and `undefined` afterwards — covers bug 3.
5. `$ ( null )`, `$ ( true )`, `$ ( Symbol () )`, `$ ( [] )` — the name `TypeError` must win over the `$` fallback.
6. A frozen plain function service — must be constructed, per the documented rule.
7. A sub‑manifest replaced between two calls — must spawn a new sub‑app.
8. `spawn` overridden to return a non‑`App` — `TypeError` at the call site.
