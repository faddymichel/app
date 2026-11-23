# Review of `App`

A second read of `index.js`, `test.js`, `README.md`, the examples and `package.json`, after the previous round of fixes.
Most of what the first review flagged is gone, so this pass is shorter and mostly about one real wart, a few redundancies and the remaining documentation drift.

## What was fixed since the last read

- **The symbol no longer leaks into the path.** `#undefinedService` is mapped to the key `$` and is excluded from `path .push ( name )`, so a nested default manifest keeps a clean path (`app/todo`, not `app/Symbol(…)`).
- **An object `$` now has a defined meaning as a fallback.** A missing name re-enters the engine with `$ ( path, '', ... argv )`, so a default service that is a nested manifest routes the whole original argument list into the inner app, exactly like a default function would receive it.
- **The cache is shared by the whole tree.** A freshly spawned subapp adopts its parent's `WeakMap` (`subapp .#cache = this .#cache`), and every app registers itself against its own manifest in the constructor, so a cycle `a → b → a` resolves back to the same two apps instead of growing a chain. The self-reference special case is gone, which is a nice simplification.
- **The root engine and the context engine agree.** Both are named after the path, so `app`, `app/server`, and every error message reads as a path.
- **Paths are built by pushing**, so a single numeric name can no longer hit the `new Array ( length )` overload — and the test for `'2'` pins it.

## What works well

- The whole engine is still one `switch` on `typeof service`, short enough to hold in the head.
- The path is a private `Array` subclass with `Symbol.species` set to `Array`, so it cannot be forged from the outside and callers only ever see a plain copy.
- `spawn()` as the single extension point is the right call: a subclass only restates its own constructor signature.
- Error messages tell a missing named service from a missing main one, and both carry the path.
- Tests cover the documented surface well: primitives, call vs construct, nesting, inheritance, caching, default service, missing services, forged paths, `spawn` contract.

## Bugs

- **A subapp is named after its parent's path.** *Fixed, but not by the first attempt.* That one left `spawn ( ... )` above `path .push ( name )` and rebuilt the name by hand with `` `${ path .value }/${ name }` ``. It reads right for a plain nested manifest, yet it breaks on the two cases where `name` is not a plain name: reached as the default service with an explicit `''` it spawns `app/`, with a trailing empty segment, and reached as the default service with no name at all `name` is the `#undefinedService` symbol, so the template literal throws `TypeError: Cannot convert a Symbol value to a string` before anything is spawned — `app .$ ()` on a manifest whose `$` is an object crashed instead of routing. It also duplicated the join that `Path .value` already owns.

  The fix now in place moves `path .push ( name )` — still guarded, so only a real name is appended — above the cache lookup, and spawns with `name: path .value`. The subapp is therefore named after its own path, a symbol or an empty name simply leaves the path untouched so a nested default manifest keeps its parent's name, and a subapp used on its own reports `App at app/inner provides no service named "nope"` instead of blaming the root.

  Naming has since been simplified one step further: a subapp now takes the name of the service holding it, `inner` rather than `app/inner`, so `spawn()` receives a bare name and never a path. Nothing inside the tree depends on it, as paths are walked from the root and the context engine is named from the live path, so a service reached through its parent still reports `app/inner` while a subapp kept aside and used on its own reports the bare `inner`. A nested manifest reached as the default service is named by the empty name that reached it, and the name is still fixed by the first branch that reaches a manifest, since the app is then cached for the whole tree.

  Pinned by new tests: subapp names and the error raised by a subapp used outside the tree, a nested default manifest keeping the path `[ 'app' ]` and spawning as `app`, `app .$ ()` and `app .$ ( '' )` reaching an object `$`, an unknown name routed into an object `$`, and a `a → b → a` cycle spawning exactly once. `README.md` now states that a subapp is named after its own path, that the options object carries that path as `name`, and documents the default service as a router.

- **A `spawn()` override that hands back an existing app loses that app's cache.** Every app owns a `WeakMap` that maps `manifest → app`, which is what guarantees that one manifest is wrapped by one app. When the engine walks into a nested manifest it builds the subapp and then overwrites the subapp's map with its own:

  ```js
  subapp .#cache = this .#cache;
  ```

  For an app that was just built by the default `spawn()` this is harmless: its map held a single entry, `its own manifest → itself`, and the very next line, `this .#cache .set ( service, subapp )`, writes that entry back into the shared map. Nothing is lost.

  It stops being harmless as soon as `spawn()` returns an app that already exists — which is exactly why `spawn()` is overridable: an app kept in a registry, an app built earlier and handed out again, an app that has already resolved nested manifests of its own.

  ```js
  const inner = { $ping: () => 'pong' };
  const library = { $inner: inner };

  const shared = new App ( { name: 'shared', manifest: library } );

  shared .$ ( 'inner', 'ping' );   // 'pong' — `shared` now caches `inner → A` in its own map

  class Host extends App {

  	spawn ( options ) {

  		// reuse the app we already have instead of building a new one
  		return options .manifest === library ? shared : new Host ( options );

  	};

  };

  const host = new Host ( { name: 'host', manifest: { $library: library } } );

  host .$ ( 'library', 'inner', 'ping' );   // 'pong', but `shared` has just lost its map
  ```

  The moment `host` reaches `library`, it replaces the map of `shared` by its own. A `WeakMap` cannot be read back or merged, so the `inner → A` entry is not invalidated, it is simply unreachable: the next lookup of `inner` spawns a second app `B` for the same manifest.

  The real damage is that the tree then disagrees with itself. `A`, spawned before the adoption, still holds the **old** map, and so do any apps `A` spawned in turn, while `shared` now holds the **new** one:

  ```js
  shared .$ ( 'inner', 'ping' );   // resolves in the new map → spawns B
  A .$ ( 'ping' );                 // still alive, still holding the old map
  ```

  One manifest, two apps, in a tree whose shared cache exists precisely to guarantee the opposite — and the split is silent and permanent.

  The fix in place takes the second road: the cache is now part of the options object. `constructor ( { name, manifest, cache = new WeakMap } )` validates it, keeps it, and registers the app against its own manifest, while the engine spawns with `spawn ( { name, manifest: service, cache: this .#cache } )` and the default `spawn()` forwards the whole object untouched. The line `subapp .#cache = this .#cache` is gone, and with it the one place where an instance reached into the private field of another. A subapp is now built into a tree instead of being retrofitted into one, which is the right call: it removes the surprise rather than guarding it.

  It behaves as advertised on the case that motivated it. `host` reaching `library` hands back `shared`, caches it under `library` in its own map, and `shared` keeps the map it was built with, so the `inner → A` entry stays reachable and the next lookup resolves to `A` instead of spawning `B`. No split, nothing silent.

  What it changes — and what the documentation now has to say — is the guarantee itself: it is no longer *one app per manifest* but *one app per manifest per cache*. An app handed back by an override keeps its own tree, so a manifest reachable from two trees is wrapped once per tree. That is honest and predictable, and it is all a `WeakMap` can promise, but an override that wants one single tree has no way to ask for it: nothing exposes the cache of an existing app, so a new root cannot be built on it. A `get cache ()` accessor — or passing a small tree object instead of a raw `WeakMap`, which would also give a place to hang the `manifest → app` check asked for below — would close that last gap.

  Three small things that were left in the code itself are now done:

  - `#cache` is declared bare, next to `#manifest`, so the field initialiser no longer allocates a map that the constructor overwrites on the next line with a parameter that already defaults.
  - the check now sits next to the manifest check, so the whole options object is validated before anything is built.
  - the `throw` has its `new`, like every other throw in the file.

  Validating the options object also means validating `name`, which was taken on trust until now although it names the engine function and roots every path: it must be a non-empty string, or be left out for the default. Spawning had to follow, since a nameless branch — the default service — used to hand an empty name, or the `#undefinedService` symbol, straight to the constructor: such a subapp is now named after the app holding it, which is also the path it shares with it. Pinned by tests for the rejected names and for the name of a subapp reached as the default service, and documented in `README.md`.


  Reflected in the tests: a non-`WeakMap` cache is rejected, an app registers itself in the cache it is given, two roots sharing a cache share their subapps, `spawn()` receives the cache of the tree and the very same one at every depth, and the scenario above — an override handing back an existing app — spawns exactly once and leaves that app resolving in its own cache. The `LoggedApp` subclass of the test and of `README.md` now forwards `cache` to `super`, since a constructor that rewrites the options and drops it silently starts a tree of its own. `README.md` documents the `cache` option, its `TypeError`, the cache carried by `spawn ( options )`, and the one-app-per-manifest-per-cache guarantee.

- **Nothing checked that the spawned app wraps the manifest it was asked for.** A careless override could map `service → app-of-something-else` into the shared cache, and the mistake was then permanent for the whole tree.

  The fix in place asks the subapp instead of opening the manifest up: the engine calls a private method on the app it was just handed, and caches it only once that app confirms it wraps the very manifest it was spawned for. That is the better of the two roads — a `get manifest ()` accessor would hand every caller the object an app is built on just so the engine can compare two references — and the private brand even carries a bonus, since an object faking `instanceof App` through `Symbol .hasInstance` cannot answer the call at all.

  The method as written, though, compared nothing:

  ```js
  #verify ( manifest ) { return this .#manifest = manifest };
  ```

  That line has a single `=` where `===` was meant, so it assigns instead of comparing, and three things follow from it.

  First, no comparison ever happens. The method writes `manifest` into the private field of the subapp and returns what it just assigned. A nested manifest is always a non-null object, so the returned value is always truthy: the guard passes every single time and never rejects anything.

  Second, the check does worse than nothing. An override handing back an app built on another manifest is exactly what this guard exists to catch, yet the assignment rewrites that app's `#manifest` so that it does point at the service the engine wanted. The mistake is made true instead of being reported, and the app is then cached under a manifest it was never built on.

  Third, it brings back what the cache fix had just removed: one app reaching into the private field of another instance to overwrite it, which is how `subapp .#cache = this .#cache` used to split a tree in two.

  It now reads `===`, so `#verify` only ever compares, and `#manifest` is written once, by the constructor.

  The other leftover was a single `throw` for two unrelated mistakes. `! ( subapp instanceof App ) || ! subapp .#verify ( service )` cannot be told in one message: either `spawn()` returned something that is not an app, or it returned an app built on another manifest, and the two are not fixed the same way. They are now two guards, the first keeping the message `spawn must return an App` that the tests already pin, the second reading `Couldn't process request at app/inner: spawn must return an App wrapping the manifest it was given`, located like every other engine error. Both run before `this .#cache .set ( service, subapp )`, so a rejected app never enters the tree.

  Pinned by two tests: an override handing back an app built on another manifest throws with that message, and after the throw nothing is cached for the manifest while the rejected app still answers for its own — which is exactly what the assignment bug broke. `README.md` adds the new `TypeError` to the exceptions of `app .$`, states in `spawn ( options )` and in its return value that the app must wrap the manifest it was given, and notes among the rules of the tree that a subapp is cached only once checked.

## Smaller remarks

- **`#undefinedService` was redundant.** Every branch that tested it — the key, the `path .push` guard, the error choice, the fallback — treated it exactly like `''`. The symbol is gone: a missing name is now read as the empty name, which is the name of the default service, so `key` is a plain `'$' + name`, the `typeof name === 'symbol' ? '' : name` dance disappears, and the two `typeof name === 'symbol'` tests become `name !== ''` and `name === ''`. Nothing changes for a caller, since a missing name, an explicit `undefined` and an empty string were already the same request and are now the same value. Pinned by a test asserting the three forms reach the default service alike, arguments included, and `README.md` now states it, in the parameters of `app .$` and among the notes.

- **`! argv .length ||` was dead.** The guard that reads a missing name as the empty name used to test the length of `argv` before testing `name`, although destructuring an empty `argv` already yields `undefined`: the first half of the condition could never decide anything that the `name === undefined` test right next to it did not decide. It now reads a single `if ( name === undefined ) name = '';`, one test for one question, and nothing changes for a caller since `app .$ ()`, `app .$ ( undefined )` and `app .$ ( '' )` were already — and still are — the very same request. Pinned by a test asserting that an empty argument list takes the same route as the empty name, into a nested default manifest and into the missing main service error alike. `README.md` already states the rule, in the parameters of `app .$` and among the notes, so it needed no change.

- **`spawn ( manifest )` named its parameter after the wrong thing.** The engine has been calling it with the options object — `{ name, manifest, cache }` — for a while now, yet the parameter, the argument it forwarded and the comment above it all still said `manifest`, so the default `spawn ( manifest ) { return new App ( manifest ) }` read as if it took a bare manifest. Anyone trusting that reading and calling `app .spawn ( someManifest )` would be told `manifest must be a non-function object of any class` by a constructor that was handed a manifest where it wanted options. It now reads `spawn ( options ) { return new App ( options ) }`, and the comment above it names the same thing, so the signature in the code says what the engine actually passes.

  Nothing else had to move: `test.js` already calls `app .spawn ( { manifest: {} } )` and overrides it as `spawn ( options )`, and `README.md` already documents `App.prototype.spawn ( options )` together with the options object it receives, so the last line of drift between the three is closed.

- **`spawn must return an App` said nothing about which manifest or path produced the bad subapp.** Of the two guards around a spawned app, only the second was located: the one rejecting an app built on another manifest read `Couldn't process request at app/inner: …`, while the one rejecting a non-`App` was a bare `spawn must return an App`. In a tree where several branches override `spawn()`, that message left the reader to guess which request had just failed, and it was the odd one out among engine errors, which all name their path.

  Both guards now read the same way, so the first throws `Couldn't process request at app/inner: spawn must return an App`. The path is the one already built for the lookup — the segment of the service is pushed before the cache is consulted — so a nested default manifest, which adds no segment, is blamed on the app holding it rather than on an empty one, exactly like the sibling guard.

  Pinned by two tests: the existing `spawn must return an App` test now expects the located message, and a new one walks two levels in to assert the path names the branch that reached the manifest, `app/math`. `README.md` updates the exception in `app .$`, states in `spawn ( options )` and in its return value that both refusals are located by the path, and says the same among the notes.

- **The fallback dispatched twice.** A missing name re-entered the engine with `$ ( path, '', ... argv )`, so a single request walked the manifest twice: the guard read `manifest .$` to decide, and the re-entry then re-copied the path, re-validated the name, and read `manifest .$` all over again to obtain the very value the guard had just held. On a routing manifest, where every unknown name is meant to reach the default service, that is the hot path.

  The dispatch is now a private method of its own. `#resolve ( path, name, service, rest )` takes a value the processor has already read and does what the `switch` did — return a primitive, call or construct a function, walk into a nested manifest — and answers with the private `App .#missing` symbol when there is nothing to dispatch, which no service can ever be mistaken for since the symbol never leaves the class. The processor reads `'$' + name` once, hands that value to `#resolve`, and on a miss reads `manifest .$` once and hands that value straight to `#resolve` too, with the whole `argv` as arguments. Nothing is looked up twice, the path is not re-copied, and the name is not re-validated.

  Behaviour is unchanged: the default service still receives the name that was not found as its first argument, a nested default manifest still adds no segment to the path and is still named after the app holding it, and a manifest whose `$` is missing still reports the main service error without ever recursing, since the fallback is only taken for a name that is not the empty one.

  Pinned by two tests counting the reads of a `$` defined as a getter: one read when it catches a missing name, one when it is asked for by the empty name or by no name at all, where there used to be three, and one read when the default service is a nested manifest routing an unknown name. `README.md` states, in the default service section and among the notes, that a manifest is walked once per request so such a getter is read exactly once.

## Documentation drift

- **What the default service receives was left to the reader.** The two ways into it hand it two different argument lists: asked for by name it is a service like any other and only gets what follows the name, while caught as the fallback it gets the whole original argument list, the unknown name first, which is the only reason it can route at all. `README.md` now says it twice — in the parameters of `app .$`, where `name` and `arguments` each carry half of the rule, and in the default service section, where a short list and one example print `app .$ ( '', 1, 2 )`, `app .$ ()` and `app .$ ( 'pong', 1 ) ` side by side — and a note repeats it among the rules.

- **A default service that is a nested manifest had no section of its own.** It was one paragraph buried under missing services, although it is the whole routing story: the argument list is handed over untouched, so a name that was not found becomes the name of a service inside the inner manifest, and the empty name walks into it just the same, asking it for its own default service. It is now `### The default service as a router`, next to the other service kinds, with an example that reaches the inner `list` by the fallback and by the empty name alike, and it restates that such a nameless branch adds no segment to the path and names its subapp after the app holding it.

- **"omitted, `undefined`, or an empty string" read as the whole story.** Any unknown name reaches the default service too, through the fallback, which is what makes `app .$ ( '   ' )` answer instead of throwing — nothing is trimmed, a blank name is simply a name that is never found. The parameters of `app .$` now say so, the default service section shows `app .$ ( '   ' )` coming back as `[ '   ' ]`, and a note spells out that names are never normalised.

- **The `Store` of the small application was never exercised.** It defined a class, instantiated it as `$store`, and then no line in the example touched it — and `app .$ ( 'store', 'get', 'x' )` would have thrown anyway, since `Store` exposes `get` and not `$get`. It is dropped from the `README.md` snippet, which now matches the end to end test exactly. `examples/13` still carries it and must follow, either by dropping it as well or by renaming its methods `$set` and `$get` and calling them, which would make the lesson about the `$` prefix explicit.

- **The end to end test and the README example disagreed on the unknown action.** The test asks for `'drop'`, the README asked for `'remove'`, so the two could not be read side by side. `README.md` now says `drop`, in the call and in the message it prints.


## Test gaps

Of the seven gaps listed in the previous read, six were closed along the way by the fixes above and are pinned today, each by the test the fix came with. Only the last one was still open, and it is now covered too.

- **An object `$` catching a missing name** is pinned by *a nested default manifest catches missing names as a router*: `app .$ ( 'unknown', 3 )` reaches the default service of the inner manifest with the unknown name as its first argument, while `list` is reached by name and `ping` still resolves on the outer manifest.
- **`app .$ ( '', 1, 2 )`** is pinned by *a missing name is read as the empty name*, which asserts `[ 1, 2 ]` — only what follows the name — against *the default service catches missing ones with the whole argument list*, where `app .$ ( 'route', 1, 2 )` arrives as `[ 'route', 1, 2 ]`. The two ways in, side by side.
- **The path of a service reached through a nested default manifest** is pinned by *a nested default manifest keeps the path of its parent*: `app .$ ( '', 'path' )` reports `[ 'app' ]`, with no empty segment, and the subapp is spawned under the name of the app holding it.
- **The `a → b → a` cycle** is pinned by *a cycle resolves back to the very same apps*: walking `b a b a ping` answers `pong` after exactly one spawn, so `a` reached from `b` is the root app itself, taken from the shared cache.
- **A `$` defined as a getter** is pinned twice, now that the fallback no longer dispatches twice: *the main service is read once per request* counts a single read for a missing name, for the empty name and for no name at all, and *a default manifest is read once when it catches a missing name* counts a single read when `$` is an object.
- **A `spawn()` override returning an app built on another manifest** is pinned by *spawn must return an App wrapping the manifest it was given*, for the message, and by *an app wrapping another manifest is neither cached nor rewritten*, for the consequences: the rejected app still answers for its own manifest and nothing entered the cache.
- **A null prototype nested manifest, and services named after object builtins**, was the one gap left, and is now two tests. *A nested manifest may have a null prototype* walks into an `Object .create ( null )` held by `$inner`, reaches its `ping`, and checks that a missing name inside it still reports `App at app/inner provides no service named "nope"` — nothing in the engine needs a prototype on a manifest. *The `$` prefix keeps object builtins out of the way* resolves services named `constructor`, `toString` and `hasOwnProperty`, at the root and one level in, and asserts that `valueOf` and `prototype`, which the manifest does not hold as services, are reported missing like any other name instead of answering with something inherited from `Object.prototype`.

Nothing from the list is left open.

## Packaging

`package.json` is clean: ESM only, `exports`, `engines`, no dependencies, and the `name` plus `exports` pair is what lets the examples import `@faddymichel/app` from inside the package.

The second of the two optional additions is now in place: the call signature is variadic and hard to infer, so a hand written `index.d.ts` ships with the module. It declares the `Manifest` a non-null, non-function object of any class, the `Engine` as a callable taking an optional name followed by any arguments and carrying the `name` it is given, the frozen `Context` with its bound `$` and its plain `string[]` path, the `Options` object holding `name`, `manifest` and the `cache` of the tree, and the default exported `App` with its constructor, its `$` getter and its overridable `spawn ( options )` — the same options object on both sides, so a subclass restating its own signature is typed by the one it forwards.

The two lines `package.json` had to follow are now in place, and with them the section is closed. `"types": "./index.d.ts"` sits at the root and first in the `exports` entry, before `import`, since a conditional map is read in order, so the declarations are found whichever way a consumer resolves the package. `"sideEffects": false` sits next to it, since the module only declares a class, which lets a bundler drop it when it is never imported.

One line had to follow those two: `index.d.ts` joins the `files` array, without which the declarations would be announced by `types` and never published.

## Verdict

The previous round closed the real bugs; what is left is one ordering mistake in `spawn`, a redundant symbol, and a README that has not caught up with the fallback semantics. Fix the subapp name, document the default service as a router, and the module is done.
