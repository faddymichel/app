# Review of `index.js`

## Summary

Small, readable dispatcher: a manifest object maps names to services, and `main ( ... argv )` walks the manifest with the head of `argv` and delegates the tail. The `$` prefix on string keys is a neat guard against reaching `__proto__` / `constructor` by accident, and caching sub-apps in a `WeakMap` avoids rebuilding the tree on every call. Below are the points worth fixing before this grows.

## Blocking

1. **`main` symbol is not exported.** The default manifest uses `[ main ]`, but a user writing their own manifest has no reference to it. They have to guess `Symbol .for ( 'app/main' )`. Either `export const main = Symbol .for ( 'app/main' )` or expose it as `App .main`.
2. **`Symbol .for` is a global registry.** Any other library using the same string gets the same symbol, across the whole realm. If the key is meant to be private, use `Symbol ( 'app/main' )` and export it; if it is meant to be a shared protocol, document that on purpose.
3. **`const fallback` lives in the same block as `case 'object'`.** All `case` clauses share one lexical scope, so `fallback` is in TDZ while the `'object'` branch runs. It works today only because that branch returns first. Move the declaration out of the `switch` (or wrap each case in braces).
4. **Implicit fall-through from `'object'` to `'undefined'`.** This is intentional (a `null` service is "missing"), but it is invisible to a reader and most linters will flag it. Add an explicit `// falls through` comment, or handle `service === null` by jumping to a named helper.

## Smaller issues

5. **`let subapp;` is dead code.** Remove it.
6. **Double `WeakMap` lookup.** `has` then `get` can be one `get` with a nullish check:

```js
let subapp = this .#cache .get ( service );
if ( subapp === undefined ) this .#cache .set ( service, subapp = new App ( service ) );
return subapp .main ( ... rest );
```

7. **Symbol names bypass the `$` guard.** `'$' + name` protects string lookups, but a symbol name is used raw, so `app .main ( Symbol .iterator )` or `app .main ( main )` reaches inherited / internal slots — passing the `main` symbol returns the fallback invoked with `rest` instead of full `argv`. Decide whether symbol names are a feature; if yes, at least exclude the `main` symbol.
8. **Non-string, non-symbol names are stringified silently.** `'$' + name` coerces objects via `toString` (`'$[object Object]'`) and can throw for a `Symbol .toPrimitive` trap or a `null` prototype object. Validate `name` is a string or symbol, or normalise it explicitly.
9. **`app .main ()` with no arguments looks up `'$undefined'`.** It lands on the fallback, which is probably right, but it is accidental. Handle `argv .length === 0` explicitly.
10. **Functions are rejected as manifests.** `typeof manifest !== 'object'` excludes callable objects, which otherwise behave like fine containers. `typeof manifest === 'function'` could be allowed. Arrays, on the other hand, are accepted and will mostly surprise.
11. **`new App ( service )` hardcodes the base class.** The comment admits it; `new this .constructor ( service )` would respect subclasses, at the cost of assuming the subclass keeps the one-argument signature. Pick one and document it.
12. **Everything is async.** A constant service still returns a promise because `#main` is `async`. That is a reasonable uniform contract, but it should be stated in the docs, since `app .main ( 'version' )` returning a promise is surprising.
13. **`ReferenceError` for a missing service.** It reads oddly for a runtime lookup failure; a dedicated error class (or `TypeError`) carries more intent and lets callers branch on it. The message should probably also include the path consumed so far, not just the last name — debugging a three-level miss is painful otherwise.
14. **`main` is an own bound property per instance.** It gives the immutability the comment wants, but costs one closure per instance and prevents overriding in subclasses. A non-writable prototype method would be cheaper if that trade-off is acceptable.

## Nits

15. Stray semicolons after the class body, the constructor body, the method body and the `switch`/`if` blocks. Harmless, but noisy.
16. No tests and no JSDoc. The dispatch rules (prefix convention, fallback contract, caching, promise-returning `main`) are exactly the kind of thing a short test file would pin down.
