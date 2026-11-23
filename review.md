# A frank review of `App`

## Verdict

About 150 lines of engine, a dependency-free ESM package, a README that is better written than most libraries ten times its size, and a test file that actually tests the hard parts. The core idea — a manifest is any object, a service is a `$…` property, and one variadic callable walks the tree — is coherent and pleasant to use.

That said, it is a *convention*, not an abstraction: it buys very little over calling functions directly, and it pays for that with stringly-typed calls, a runtime heuristic for classes, and a subclass contract that can silently break. Below is what I would fix before telling anyone this is `1.0.0`.

## What genuinely works

- **The `$` prefix.** It is the single best decision in the design: `__proto__`, `constructor`, `toString` and friends can never be reached by a service name, so the whole class of prototype-pollution and builtin-collision bugs is gone by construction, without a single guard.
- **The private `Path` class.** Paths cannot be forged from the outside because the only recogniser is a private class that never escapes, and `Symbol.species` keeps `map`/`slice` from leaking it. `#path()` building by `push` to dodge the `new Array ( 7 )` overload is the kind of detail most people get wrong.
- **The `#missing` sentinel.** Reading the value once and letting the caller decide what a miss means is the right shape, and it is what makes "a getter is read exactly once per request" true rather than aspirational.
- **`#verify`.** Asking a spawned app whether it wraps the manifest, instead of reading its internals, is the correct way to validate an override, and refusing to cache a bad answer avoids poisoning the tree for its whole life.
- **Error locality.** Every message names the path. Naming the bound engine after the path so it shows in stack traces is a small, real gift to whoever debugs this at 3am.
- **The tests.** Cycles, null-prototype manifests, numeric-looking names, getter counting, cache sharing, rejected spawns — this is a serious test file, not a smoke test.

## Problems worth fixing

### 1. The cache is now filled lazily, and that trade should be documented

The constructor used to do `this .#cache .set ( manifest, this )` unconditionally, so building two apps on the same manifest with the same cache made the second evict the first, and the "one app per manifest **per cache**" guarantee held on the lazy path while breaking on the eager one. That line is gone: the constructor only stores the cache, and a manifest enters it in `#resolve` alone, once it has been spawned *and* checked. The invariant is enforced in a single place now, which is the right shape, and the test file pins it: the cache stays empty for a freshly built app, and two apps may share a manifest without stepping on each other.

The trade is that a root app is not an entry of its own cache, so a manifest that is both the root one of a tree and a nested one inside it is wrapped twice — once by the app built on it, once by the subapp spawned for it. It shows in a cycle: `a → b → a` spawns an app for `a` instead of looping back to the root, then loops over that pair forever. The behaviour is honest — a lazy cache cannot know about an app it never spawned — and both the README and the cycle test say so now, but it is the kind of thing a reader will trip on, so keep it stated wherever the cache is described.

Three clean ways to do it, from the least invasive to the most explicit.

**a. Let the root claim its manifest, but only if nobody else has.** Keep the constructor out of the cache and register the app on the first call of its engine:

```js
if ( ! this .#cache .has ( manifest ) )
this .#cache .set ( manifest, this );
```

The invariant turns from *last writer wins* into *first writer wins*, so two apps sharing a manifest and a cache still do not evict each other, while a cycle reaching the root loops back to the root instead of spawning a twin of it. The cost is that the order of the first call decides who owns the manifest, and an app that is never called never enters its cache — acceptable, since an app that is never called has no tree.

**b. Mark the app itself, and mark it from the parent side.** Add a `#parent` field, undefined by construction, and stamp it where the subapp is already verified — private methods are class-scoped, so the parent can stamp whatever `spawn` returned:

```js
#adopt ( parent ) { this .#parent = parent; return this };

// in #resolve, next to #verify
this .#cache .set ( service, subapp .#adopt ( this ) );
```

Being spawned becomes a fact asserted by the parent rather than a flag an override could forge or forget. It pays for itself twice: `get parent ()`, `get root ()` and an honest `isRoot` all fall out of the same field, and the engine can finally tell a root it met again from a subapp it made, instead of inferring it from cache membership. Pair it with (a) and the cache rule reads in one line: an app registers itself when it is first called and the manifest is free, every other entry is written by the parent that spawned it.

**c. Make rootness a constructor answer.** Give the constructor an internal brand — a private static symbol read off the options object — that only `#resolve` adds, and let the documented `spawn` override forward the options object untouched. An app built by a user carries no brand and is a root; one built through the engine carries it. It is the most explicit of the three and the easiest to read in a stack trace, but it is also the only one whose correctness depends on an override behaving, which is precisely the class of bug issue 3 is about. So: (a) if the cycle is all that is worth fixing, (b) if the tree should be able to talk about itself, (c) only alongside the cache check suggested in issue 3.

Whichever is picked, state the rule wherever the cache is described: a root app owns its manifest unless that manifest is already owned, and every other app in the tree is spawned and owned by its parent.

### 2. `spawn` defaults to `new App`, not to the subclass

```js
spawn ( options ) { return new App ( options ) };
```

A subclass whose constructor has the *same* signature — the common case — must still override `spawn`, and forgetting to do so fails silently: subapps degrade to plain `App`, and nothing in the engine notices. `new this .constructor ( options )` would make the common case free and is already protected by the two guards that follow. Keep the override point for constructors with other signatures.

### 3. The cache contract depends on subclass goodwill

"A subclass constructor must forward the `cache` option to `super`, otherwise its subapps form a tree of their own" is a correctness requirement enforced by prose only. A dropped `cache` produces no error, just duplicate apps and duplicate state, discovered much later. Since the engine already validates the *manifest* of the returned app, validating the cache is one line away: compare it, and throw the same kind of located `TypeError` when a freshly spawned app did not inherit the tree. Apps handed back by an override (the documented adoption case) can be exempted by checking whether they were already in some cache.

### 4. Class detection is a heuristic with a sharp edge

`Object .getOwnPropertyDescriptor ( service, 'prototype' ) ?.writable === false` is the usual trick, and it is wrong in both directions:

- `Object .freeze ( someplainfunction )` makes `prototype` non-writable, so a frozen plain function is suddenly `new`-ed;
- any class downlevelled to ES5 is a plain function, so it is called and `this` is `undefined` in strict mode.

Neither is exotic — freezing exported functions is common, and bundlers still target ES5 in places. The README mentions the rule but not the trap. Document both failure modes, and consider offering an explicit escape hatch (a marker symbol on the service, or a `$name` wrapper that calls `new` itself) rather than leaving the only recourse as "do not freeze your functions".

### 5. Terminology drift: "default" versus "main"

The docs and the tests say **default service**. The errors say `provides no main service`. One request, two names, and the one users see in production logs is the one that appears nowhere in the documentation. Pick one — "default service" reads better and matches `$` — and change the message.

### 6. The default service has two calling conventions

Asked for by name it receives the arguments after the name; caught as a fallback it receives the whole list, unknown name first. It is documented three times, which is itself a signal: a rule needing that much prose is a rule that will be misread. Worse, the service cannot tell the two cases apart from the inside — `$ ( ctx, 'list', 1 )` is ambiguous between a fallback on `'list'` and an explicit `$ ( '', 'list', 1 )`. If routing is the intended headline use, put the answer in the context (`context .fallback`, or `context .requested`) instead of making the shape of the argument list carry it implicitly.

### 7. The default app name contains the path separator

`'@faddymichel/app'` is the default name, `/` is the path separator, so an unnamed app reports `@faddymichel/app/inner` — a three-segment path for a one-level tree, and `context .path` reads `[ '@faddymichel/app', 'inner' ]`, which no one will enjoy logging. Default to `'app'`, or escape separators when joining.

### 8. Allocation on every single service call

Each function or class service costs: a `Path`, an `Array` copy of it, a `bind`, a `defineProperty` on the resulting function, and a `Object .freeze`. `defineProperty` on a fresh function per call is not cheap, and most services never touch `context .$`. Making `$` and `path` lazy accessors on the frozen context, or memoising the bound engine per app-and-path, would remove nearly all of it without changing the API. For a library whose whole point is being tiny and in the hot path of every call, this deserves a benchmark in the repo.

## Smaller things

- **No `app .name`.** The name is reachable only as `app .$ .name`. A one-line getter would be kinder, and would stop subclasses from reaching into the engine to read it.
- **No way to take a subapp.** `app .$ ( 'math' )` resolves *through* the subapp; there is no `app .at ( 'math' )` returning the `App`. Handing a branch to a collaborator currently requires a `spawn` override that captures it.
- **No introspection.** Nothing lists the services an app provides, which makes a router, a CLI, or a help command awkward to build on top. Prototype chains and getters make it genuinely hard, so it may be a deliberate no — then say so.
- **`null` cannot be a service value.** `null` and `undefined` both mean "missing", so a service legitimately resolving to `null` is unexpressible. Fine, but undocumented as a limitation.
- **Nothing about async.** Promises simply pass through, which is the right call, but a sentence in the README would pre-empt the question.
- **Examples drift.** `examples/` duplicates the README verbatim with no mechanism keeping them in sync, and nothing runs them. Add `"examples": "node --test examples"` or a test that executes each file, otherwise the two copies diverge on the first refactor.
- **No CI, no lint, no changelog.** At `1.0.0` with a stability promise, `node --test` on push is the minimum.
- **Formatting.** Zero indentation inside the class body and spaces before `.` are consistent and clearly intentional, but they will fight every default toolchain a contributor brings. A committed `.editorconfig` and a note in the README would cost nothing.
- **Shipping `test.js` in `files`.** Harmless, slightly unusual; `examples` earns its place, the test file less so.

## Untested paths I would add

- a subclass that forgets to override `spawn`, and one that forgets to forward `cache`;
- a frozen plain function service, and a generator function service;
- a getter-defined *named* service (the read-once guarantee is tested only for `$`);
- two apps constructed on the same manifest with the same cache (issue 1);
- the default app name, to pin the path it produces.

## Bottom line

The engine is small, careful and honest about its own edges; the privacy work around paths, the `#missing` sentinel and the spawn verification are above the level this kind of package usually reaches. What holds it back is not the core: it is the two places where correctness rests on prose a subclass is expected to read, the `main`/`default` drift in user-visible errors, and a per-call allocation budget larger than the work being done. Fix those four and this is a library I would reach for; ship it as is and the first serious subclass will find the cache seams.
