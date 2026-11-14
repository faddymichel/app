# Review — `index.js`

Overall the shape is good: a tiny recursive service locator, no dependencies, private state, a `WeakMap` cache for sub-apps, and a bound `main` that can be destructured. The notes below go from blocking to cosmetic.

## Bugs

### 1. The `$` / `$_` prefixes *do* collide

```js
const key = typeof name === 'symbol' ? '$_' + Symbol .keyFor ( name ) : '$' + name;
```

The comment claims the `_` makes collisions impossible, but string names are arbitrary:

```js
app .main ( '_ping' )                 // looks up '$_ping'
app .main ( Symbol .for ( 'ping' ) )  // looks up '$_ping' too
```

Both resolve to the same entry. Simplest fix: stop stringifying symbols and use them as keys directly, which also makes the manifest literal read better and matches how the fallback is already looked up.

```js
const key = typeof name === 'symbol' ? name : '$' + name;
```

If you want to keep the string encoding, at least make the first character disjoint (`'$' + name` vs `'@' + Symbol .keyFor ( name )`).

### 2. Unregistered symbols all map to the same service

`Symbol .keyFor ( Symbol ( 'x' ) )` and `Symbol .keyFor ( Symbol .iterator )` are `undefined`, so every non-registered symbol resolves to `'$_undefined'`. Either use the symbol itself as the key (see above) or reject it explicitly with a `TypeError`.

### 3. `bigint` services silently return `undefined`

The `switch` has no `default`, and `bigint` is not listed with the other primitives, so a service holding `10n` falls out of the function and resolves to `undefined` instead of either returning the value or throwing. Add `case 'bigint':` next to `'number'`, and add a `default:` that throws so no type can ever fail quietly.

### 4. Subclasses are not propagated

`new App ( service )` is hard-coded, so `class MyApp extends App` builds plain `App` sub-apps. Use `new this .constructor ( service )` (or `new.target`-aware factory) if subclassing is meant to be supported.

## Correctness risks

* **`const` inside a `switch` without a block.** `const fallback` lives in the lexical scope of the whole `switch`; it works today only because every earlier case returns. Wrap each case body in `{ }`.
* **Implicit fall-through** from `case 'object'` (when `service === null`) into `case 'undefined'`. Intentional, but add an explicit `// falls through` comment — linters and future readers will both flag it.
* **`async` with no `await`.** `#main` never awaits, so the `async` only serves to wrap results and turn throws into rejections; recursion then adds one microtask tick per nesting level. Make it sync and let callers wrap, or keep it and document that `main` always returns a promise.
* **Primitive services ignore `rest`.** `app .main ( 'version', 'oops' )` silently drops the extra arguments. Decide: ignore, or throw on surplus arguments.
* **Getters in the manifest** are invoked on every lookup (`manifest [ key ]`) and may throw. Worth a line in the docs.
* **Validation rejects functions.** `typeof manifest !== 'object'` refuses a callable manifest even though the message says “an object of any class”. Either accept `'function'` or reword the message.

## Nits

* `let subapp;` is dead — remove it.
* Triple `WeakMap` access; one lookup is enough:
  ```js
  let subapp = this .#cache .get ( service );
  if ( subapp === undefined ) this .#cache .set ( service, subapp = new App ( service ) );
  return subapp .main ( ... rest );
  ```
* `Symbol .for ( 'app/main' )` is built twice (default manifest + fallback). Hoist it to a module-level `const MAIN`.
* The default manifest declares `main` under the raw symbol while every other service is reached through the `'$'` scheme, so the default `main` is reachable only as a fallback, never by name. Fixing bug 1 makes the two schemes consistent.
* The `ReferenceError` message is helpful; adding the key actually probed (`'$ping'`) would make debugging nested manifests faster.
* `Object .defineProperty ( this, 'main', { value } )` makes `main` non-writable/non-enumerable/non-configurable — fine and probably deliberate; a one-line comment saying so would prevent someone “simplifying” it into a class field.
* No tests and no JSDoc for the public surface (`constructor`, `main`, the `app/main` contract). Worth adding before this grows.
