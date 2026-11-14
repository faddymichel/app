# Review of `index.js`

## Blocking bugs

* **Syntax error in the `throw`** — `` `'${ String ( name ) }'` service is missing` `` closes the template literal right after the quote, so the file does not even parse. It should be `` `'${ String ( name ) }' service is missing` ``.
* **Cache condition is inverted** — `if ( this .#cache .has ( service ) ) this .#cache .set ( service, new App ( service ) )` rebuilds the sub-app every time it is already cached, and never stores it the first time, so `this .#cache .get ( service )` returns `undefined` on the first call and `.main` throws. It must be `if ( ! this .#cache .has ( service ) )`.
* **`App .#TestManifest` is never declared** — the default parameter references a private static class that does not exist, so `new App` without arguments throws.

## Correctness / robustness

* **`case 'object'` falls through on purpose only for `null`**, which works but is fragile; a comment or an explicit `if ( service === null )` + `break` would make the intent obvious to the next reader.
* **`const fallback` is declared inside a `case` without a block** — it lives in the whole `switch` scope, so any future `case` placed above it hits a temporal dead zone error. Wrap each case body in `{ ... }`.
* **`bigint` services are not handled** — they fall out of the `switch` and the method silently resolves to `undefined` instead of returning the value or reporting a missing service. Add `case 'bigint':` next to the other primitives, and a `default:` for safety.
* **Non registered symbols** — `Symbol .keyFor ( name )` returns `undefined` for symbols created with `Symbol ( ... )`, producing the key `'$_undefined'`. Either reject them with a `TypeError` or look the symbol up directly on the manifest.
* **No validation of `name`** — calling `main ()` builds the key `'$undefined'`; an early check would give a much clearer error.

## Dead code / style

* **`let subapp` is never used** — remove it.
* `Object .defineProperty ( this, 'main', ... )` is a sound way to expose a bound private method, but a public `async main ( ... argv )` delegating to `#main` would be simpler and keeps the method on the prototype.
* The `#main` method is `async` while every branch simply returns a value or another promise; that is fine, but it also turns the `TypeError` / `ReferenceError` into rejections, which callers must handle with `catch`.
