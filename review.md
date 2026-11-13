# Review of `index.js`

## Overall

The design is clean and compact: a manifest object exposes services behind a `$` prefix, `main` walks the argument list, functions are invoked, plain objects are turned into nested `App` instances (cached in a `WeakMap`), and anything else is returned as-is. The `Symbol.for('app/main')` fallback is a nice touch for default behaviour. The notes below are mostly about edge cases and robustness.

## Bugs / correctness

1. **Symbol names crash the lookup.** `const key = '$' + name;` throws a `TypeError` ("Cannot convert a Symbol value to a string") if the first argument is a symbol, before any of the error handling runs. Build the key from `String(name)` or bail out early when `typeof name !== 'string'`.

2. **Inherited properties are treated as services.** `manifest [ key ]` walks the prototype chain, so a manifest created from a class instance (or polluted `Object.prototype`) can expose services that were never declared. Prefer `Object .hasOwn ( manifest, key )`.

3. **A service whose value is `undefined` is indistinguishable from a missing one.** The check `manifest [ key ] === undefined` sends it to the fallback / `ReferenceError` path. Using `Object .hasOwn` fixes this too.

4. **Every non-null object is treated as a sub-manifest.** Arrays, `Date`, `Map`, `Set`, typed arrays, etc. all match `typeof service === 'object'` and get wrapped in a new `App`, so `main ( 'arrayService' )` returns the array's `Symbol.for('app/main')` lookup failure instead of the array. Consider restricting recursion to plain objects (`Object .getPrototypeOf ( x ) === Object .prototype || x` has no prototype) and returning anything else verbatim.

5. **Functions can't carry sub-services.** A function service is always called, so `$f.$sub` is unreachable. Fine if intentional, worth documenting otherwise.

6. **Leaf manifests without a main give a confusing message.** Calling the deepest `$objectService` with no arguments produces `unknown service 'undefined'`. A dedicated message ("this manifest has no main service") would be clearer.

## API / behaviour

7. `#main` is `async`, so *all* results — including `$stringService` and `$numberService` — come back as promises and all throws become rejections. That is consistent, but it means `$throwingService` can never be caught synchronously; make sure that is the intended contract.

8. `Object .defineProperty ( this, 'main', { value: ... } )` makes `main` non-writable, non-enumerable and non-configurable. Binding is only needed so the method can be detached; if that isn't required, a plain public method `main ( ... argv ) { return this .#main ( ... argv ) }` is simpler and shows up on the prototype.

9. The constructor rejects functions (`typeof manifest === 'function'`) even though a function-with-properties would be a plausible manifest. Either allow it or state the restriction in the error message.

10. The fallback receives the full `argv`, including the unresolved name — correct, but worth a comment since the service branch receives only `rest`.

11. Cycles in a manifest are safe (each hop consumes one argument), but there is no depth or argument guard; nothing to fix, just noting it.

## Style / minor

12. `let [ name, ... rest ] = argv;` — neither binding is reassigned, use `const`.

13. `! argv .length ||` is redundant with the `undefined` check (`'$undefined'` will not exist in practice), though it does document the "no arguments" case.

14. The sub-app creation block reads better as `if ( ! this .#cache .has ( service ) ) this .#cache .set ( service, new App ( service ) ); return this .#cache .get ( service ) .main ( ... rest );`.

15. Trailing `;` after method definitions in the class bodies is harmless but inconsistent with the field declarations.

16. `#TestManifest` being the default manifest is handy for demos, but it ships test data in production code; consider exporting it separately or gating it behind an explicit factory.
