# A frank review of `App`

## Verdict

About 150 lines of engine, a dependency-free ESM package, a README that is better written than most libraries ten times its size, and a test file that actually tests the hard parts. The core idea — a manifest is any object, a service is a `$…` property, and one variadic callable walks the tree — is coherent and pleasant to use.

That said, it is a *convention*, not an abstraction: it buys very little over calling functions directly, and it pays for that with stringly-typed calls and a subclass contract that can silently break. Below is what I would fix before telling anyone this is `1.0.0`.

## What genuinely works

- **The `$` prefix.** It is the single best decision in the design: `__proto__`, `constructor`, `toString` and friends can never be reached by a service name, so the whole class of prototype-pollution and builtin-collision bugs is gone by construction, without a single guard.
- **The private `Path` class.** Paths cannot be forged from the outside because the only recogniser is a private class that never escapes, and `Symbol.species` keeps `map`/`slice` from leaking it. `#path()` building by `push` to dodge the `new Array ( 7 )` overload is the kind of detail most people get wrong.
- **The `#missing` sentinel.** Reading the value once and letting the caller decide what a miss means is the right shape, and it is what makes "a getter is read exactly once per request" true rather than aspirational.
- **`#verify`.** Asking a spawned app whether it wraps the manifest, instead of reading its internals, is the correct way to validate an override, and refusing to cache a bad answer avoids poisoning the tree for its whole life.
- **Error locality.** Every message names the path. Naming the bound engine after the path so it shows in stack traces is a small, real gift to whoever debugs this at 3am.
- **The tests.** Cycles, null-prototype manifests, numeric-looking names, getter counting, cache sharing, rejected spawns — this is a serious test file, not a smoke test.

## Problems worth fixing

### 6. Allocation on every single service call

Each function service costs: a `Path`, an `Array` copy of it, a `bind`, a `defineProperty` on the resulting function, and an `Object .freeze`. `defineProperty` on a fresh function per call is not cheap, and most services never touch `context .$`. Three fixes, in increasing order of payoff, none of which changes the public API.

**1. Make the context lazy.** A frozen object keeps its accessors, so `$` and `path` can be built only when a service actually reads them:

```js
case 'function': {

const app = this;
let engine;

return service .call ( manifest, Object .freeze ( {

get $ () {

return engine ??= Object .defineProperty (

app .#engine .bind ( app, App .#path ( path ) ),
'name', { value: path .value }

);

},

get path () { return [ ... path ] },

fallback

} ), ... rest );

};
```

A service that only reads its arguments — the common case — now pays for one frozen object and nothing else.

**2. Memoise the bound engine per app-and-path.** `#processor` already copies the path it is handed on entry, so a bound engine is safe to share between calls:

```js
#engines = new Map;

#bound ( path ) {

const key = path .value;
let engine = this .#engines .get ( key );

if ( ! engine ) {

// the path is copied once here, so a later `push` by `#resolve` cannot reach the captured one

engine = Object .defineProperty (

this .#engine .bind ( this, App .#path ( path ) ),
'name', { value: key }

);

this .#engines .set ( key, engine );

};

return engine;

};
```

The `bind` and the `defineProperty` now happen once per distinct path reaching this app, instead of once per call.

**3. Memoise the whole context.** With `path` exposed as a getter that copies on read, the frozen context holds no per-call state but `fallback`, which has two values — so two contexts per app-and-path cover every call:

```js
#contexts = new Map;

#context ( path, fallback ) {

const key = path .value;
let pair = this .#contexts .get ( key );

if ( ! pair ) {

const app = this;
const own = App .#path ( path );

const build = fallback => Object .freeze ( {

get $ () { return app .#bound ( own ) },
get path () { return [ ... own ] },
fallback

} );

pair = [ build ( false ), build ( true ) ];

this .#contexts .set ( key, pair );

};

return pair [ + fallback ];

};
```

and the function case collapses to `return service .call ( manifest, this .#context ( path, fallback ), ... rest )`. A repeated call then allocates nothing at all beyond the `rest` spread, at the cost of one `Map` entry per distinct path per app — bounded by the shape of the manifest, not by traffic.

Whichever of the three lands, the claim "tiny and in the hot path of every call" deserves evidence: add a `bench.js` and a `"bench": "node bench.js"` script comparing a direct function call, a named service, a main-service fallback and a two-level subapp walk, and keep its numbers in the README.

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

- a subclass that forgets to forward `cache`;
- a frozen plain function service, and a generator function service;
- a getter-defined *named* service (the read-once guarantee is tested only for `$`);
- two apps constructed on the same manifest with the same cache (issue 1);
- the default app name, to pin the path it produces.

## Bottom line

The engine is small, careful and honest about its own edges; the privacy work around paths, the `#missing` sentinel and the spawn verification are above the level this kind of package usually reaches. What holds it back is not the core: it is the two places where correctness rests on prose a subclass is expected to read, and a per-call allocation budget larger than the work being done. Fix those three and this is a library I would reach for; ship it as is and the first serious subclass will find the cache seams.
