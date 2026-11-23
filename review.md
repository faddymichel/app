# Review of `App`

A third read of `index.js`, `test.js`, `index.d.ts`, `README.md`, the examples and `package.json`, after the second round of fixes.
Everything the previous pass flagged as a bug is gone, and the documentation has caught up with the engine, so this read is mostly a confirmation pass plus a short list of loose ends — none of which changes what the module does.

## What was fixed since the last read

- **A subapp is named after the service holding it.** `#resolve` pushes the segment before consulting the cache and spawns with a bare `name`, falling back to the name of the app holding it for a nameless branch. A symbol can no longer reach a template literal, an empty name no longer produces a trailing segment, and a subapp used on its own reports `App at inner provides no service named "nope"`.
- **The cache travels through the options object.** `constructor ( { name, manifest, cache = new WeakMap } )` validates it, keeps it, and registers the app under its own manifest; `#resolve` spawns with `cache: this .#cache` and the default `spawn()` forwards the whole object. The line that reached into the private field of another instance is gone, and with it the silent tree split it caused.
- **`#verify` compares instead of assigning.** The single `=` that rewrote the private `#manifest` of the subapp — making a wrong `spawn()` true rather than reporting it — now reads `===`, so `#manifest` is written once, by the constructor.
- **Two guards instead of one.** A non-`App` and an `App` wrapping another manifest are two different mistakes with two different fixes, and both messages are now located by the path that reached the manifest.
- **`#undefinedService` is gone.** A missing name is read as the empty name, which is the name of the default service, so the key is a plain `'$' + name` and the branches read `name !== ''` and `name === ''`.
- **The dead `! argv .length ||` is gone**, and `spawn ( manifest )` is now `spawn ( options )`, which is what the engine has been passing all along.
- **The fallback dispatches once.** `#resolve ( path, name, service, rest )` takes a value the processor already holds and answers with the private `App .#missing` symbol on a miss, so a request walks the manifest once and a `$` defined as a getter is read exactly once.
- **Validation covers the whole options object**: a name that is not a non-empty string and a cache that is not a `WeakMap` are both refused, next to the manifest check, and both throws carry their `new`.
- **The documentation caught up**: the two argument lists of the default service, the router section of its own, blank names being names that are never found, the `cache` option and the one-app-per-manifest-per-cache guarantee, the located `spawn` refusals. The dead `Store` is out of the small application, and the README and the end to end test now agree on `drop`.
- **Packaging is complete**: `index.d.ts` ships, is announced by `"types"` at the root and first in the `exports` entry, and `"sideEffects": false` sits next to it.

## What works well

- The engine is still one `switch` on `typeof service`, and the split between `#processor` — which decides what a request means — and `#resolve` — which dispatches a value it is handed — reads better than the single function it replaced: the miss is a value, so the caller alone decides whether a default service catches it or an error is thrown.
- `App .#missing` is private and never leaves the class, so no service can be mistaken for a miss; `App .#Path` is private with `Symbol .species` set to `Array`, so a path cannot be forged and callers only ever see a plain copy.
- Asking the app rather than opening it — `#verify` on a private brand — is the right shape for the `spawn` contract, and it refuses an impostor built with `Symbol .hasInstance` for free, since such an object cannot answer a private method call.
- Path handling is careful where it matters: the path is copied on entry, copied again into the context, and only mutated in the object branch, after the null check, so the fallback that follows a miss still sees the path of the parent.
- Error messages tell a missing named service from a missing main one, every engine error carries a path, and the tests pin the messages, not just the error types.
- `index.d.ts` is hand written and describes the variadic call honestly, including the `name` carried by the engine and the plain `string[]` of the context.

## Bugs

None found this round.

I re-walked the paths that used to be fragile: a numeric name (`'2'`) still pushes instead of hitting the `new Array ( length )` overload; a nested default manifest adds no segment and shares the path and the name of its parent; a `null` service breaks out before the push, so the fallback that follows sees an untouched path; a cycle resolves through the shared cache instead of growing a chain; a rejected subapp never enters the cache and is never rewritten; and the context engine, although bound twice, only ever prepends the path.

One detail is worth stating rather than fixing: an app registers itself in the cache it is given **before** the engine verifies it, so a rogue `spawn()` returning `new App ( { manifest: other, cache } )` leaves an `other → that app` entry behind even though the request throws. That entry is truthful — the app does wrap `other` — so nothing is poisoned; it is simply an app the tree would have built anyway had someone asked for `other`. The same self-registration makes the `this .#cache .set ( service, subapp )` that follows the guards redundant for a subapp built by the default `spawn()`, and necessary for one adopted from another tree, so it stays.

## Smaller remarks

- **Nothing exposes the cache of an existing app.** This is the last gap left by the cache fix, and it is unchanged. The guarantee is one app per manifest *per cache*, which is honest, but an override that wants one single tree across two roots has no way to ask for it: `cache` goes in and never comes back out. A `get cache ()` accessor would close it in one line; a small tree object passed instead of a raw `WeakMap` would close it too and would give the `manifest → app` check a place to live.

- **The default `spawn()` builds a plain `App`.** `spawn ( options ) { return new App ( options ) }` is a deliberate choice — `new this .constructor ( options )` would be worse for a subclass whose constructor takes another signature, which is the very reason `spawn()` exists — but it means a subclass that keeps the same signature and forgets to override `spawn()` silently gets plain `App` subapps, and therefore loses its own behaviour one level in. The code is right; it is the documentation that should say it out loud, since `README.md` only tells subclasses *with another signature* to override.

- **`App .#path ( names = [] )` never takes its default.** Both call sites pass an array. Harmless, but the default suggests a third use that does not exist.

- **One test is filed under the wrong rule.** *the default service is requested by an empty or missing name* asserts `app .$ ( '   ' )` alongside `app .$ ()`, `app .$ ( '' )` and `app .$ ( undefined )`. The blank name does reach the default service, but through the fallback, with `'   '` as its first argument — which is precisely the distinction the README now draws twice. The service used there ignores its arguments, so the test passes either way and blurs the two routes. Moving that line next to *the default service catches missing ones with the whole argument list*, where it would assert `[ '   ' ]`, would keep the files telling one story.

- **`index.d.ts` carries stray semicolons** after its interface and class bodies, and declares `name` and `cache` optional on `Options` although `spawn ( options )` always receives both. The first is cosmetic; the second could be said more precisely with a dedicated type for what `spawn()` is handed, so an override destructuring `options .cache` is not typed as possibly `undefined`.

## Documentation drift

- **The `$config` of the service context example is dead weight.** `examples/13` and the matching README snippet define `$config: { $host, $port }` and never reach it: the `$url` service resolves `host` and `port` on its own manifest, which is exactly the lesson the example teaches. It is the same wart the `Store` was, one section further down. Either drop it, or make it earn its place by having `$url` ask for `$ ( 'config', 'host' )` — which would show a sibling manifest being reached by name, something no other snippet does.

- **The syntax block of `app .$` is fenced as `jxs`.** A typo for `js`, so three lines of signature lose their highlighting.

- **`App.prototype.$` documents its example before its syntax.** Every other entry introduces the signature, the parameters and the exceptions, then shows the code; this one opens with the destructuring example and only then gives the syntax. Small, but it is the entry a reader lands on first.

- **Nothing says what the default `spawn()` returns for a subclass.** See the remark above: the section explains when to override, not what happens when a subclass does not.

## Test gaps

The seven gaps of the previous read are closed and stay closed. Four smaller ones are open, none of them urgent:

- **One manifest reachable from two trees.** The documented rule is one app per manifest *per cache*, and the only test that touches it goes through a `spawn()` override. Two roots built on two separate caches, both holding the same nested manifest, should wrap it twice — the rule stated plainly, as the counterpart of *apps built on one cache share their subapps*.
- **A subclass that does not override `spawn()`.** Nothing asserts that its subapps are plain `App`s. Whatever the documentation ends up saying, the test should say it too.
- **A default service inherited from a prototype.** The inheritance test covers `$ping`, own and inherited; a `$` reached through the prototype chain and caught as the fallback is the same lookup, but it is the one the routing story depends on.
- **An impostor passing `instanceof App`.** `#verify` refuses an object that fakes the brand through `Symbol .hasInstance`, which is a real property of the private-method approach and is currently pinned by nothing.

## Packaging

`package.json` is complete: ESM only, no dependencies, `engines`, `exports` with `"types"` first so the declarations are found whichever way a consumer resolves the package, `"sideEffects": false` for a module that only declares a class, and a `files` array that now ships `index.d.ts` alongside the sources, the tests and the examples. The `name` plus `exports` pair is still what lets every example import `@faddymichel/app` from inside the package, so the snippets in `README.md` and the files in `examples/` can stay byte for byte identical.

## Verdict

The module is done. The engine is small, the invariants it claims are the ones it enforces, the errors say where they come from, and the tests pin the messages rather than the types. What is left is a `get cache ()` for anyone who wants to join an existing tree, one sentence about the plain `App` the default `spawn()` builds, a dead `$config` to remove from an example, and four tests that would pin rules already written down.
