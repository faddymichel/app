# A frank review of `App`

Read with the whole repo open: `index.js` (~150 lines), `test.js`, `README.md`, `examples/`.
Short version: the idea is coherent and the implementation is careful, but the documentation oversells it, one documented rule is plainly false, and the whole package is small enough that most teams would paste it rather than depend on it.

## What it actually is

A manifest is a plain object whose `$…` properties are services; `app .$ ( 'a', 'b', 1 )` walks the nesting and calls the leaf with an injected context. That is it. Everything else — the cache, the tree, the fallback — is plumbing around that one move.

So the real question is not “is the code good?” (it is) but “does the sigil convention buy more than it costs?”. For a router, a CLI, or a plugin host, probably yes: the main-service fallback and the per-branch engine are genuinely nice. For ordinary application wiring, it replaces `services .math .add ( 2, 3 )` — typed, jump-to-definition, zero runtime — with a stringly-typed call that can only fail at runtime. The README never admits that trade-off exists.

## Things that are wrong

**The `null` rule is false as written.** The README says, twice, “`null` is not a value a service can yield” and “a service with nothing to answer answers `false`”. The engine never inspects return values: `case 'function': return service .call ( … )` hands back `null` untouched. What is treated as missing is the *stored property value*, which only matters for primitive/object services. Fix the prose; as written it makes people write worse services for no reason.

**`examples/06-app-prototype-spawn-options.js` is not a program.** It is a single method body, `spawn ( options ) { … }`, and it is published (`files` includes `examples`). `node examples/06…` is a syntax error. Either fold it into example 07 or make it a runnable snippet.

**A subclass overriding `get $` gets inconsistent dispatch.** `#resolve` reaches subapps through the public getter (`subapp .$ ( path, … rest )`), so an override is honoured there, but `#Context` builds its engine from `this .#app .#engine` directly, bypassing it. Pick one: either always go through the getter, or always through `#engine` and document `$` as final.

**“Nothing leaks” is not true.** Function services are called with the manifest as `this`, so any single service can hand the entire branch to anyone. The encapsulation argument in *Exposing subapps and listing services* only holds against outside callers, and it is undercut by the fact that nearly every example uses arrow functions, which throw that `this` away — including the ones immediately preceding the listing example that depends on it.

**Two error messages are not curated like the rest.** `new App ()` throws V8’s “Cannot destructure property 'name' of 'undefined'”, and `app .$ ( null )` reports “of type object”. Everything else in the library has a hand-written message; these two should too.

## Design concerns

- **Subapp names are traversal-order dependent.** A manifest shared by two branches is spawned once and keeps the name of whichever branch arrived first. The README calls this out, but “the name depends on call order” makes `subapp .name` unreliable for exactly the shared manifests where you would want it. Consider naming by the path that spawned it, or dropping the name from the subapp and keeping it on the request.
- **No existence check.** There is no `has`/`can`, so testing whether a service exists means `try`/`catch` or a main service. For a library sold as a router engine that is a real gap.
- **Missing-service errors are `ReferenceError`.** Callers that want to distinguish “the engine could not route this” from “my service threw a ReferenceError” have to match on message text. A small `App .ResolutionError extends ReferenceError` would cost nothing and be catchable.
- **Asking for a branch is surprising.** `app .$ ( 'math' )` throws `App at app/math provides no main service`, which is correct but reads like a bug the first time. Worth one line in the docs next to “it never gives it”.
- **A promise stored as a service value is walked as a manifest** and fails with the same “no main service” message. Documented, but the failure mode is opaque; a `typeof service .then === 'function'` guard with a dedicated message would save someone an hour.
- **Names are never validated.** A service named `a/b` produces an ambiguous path in every error message. Either reject `/` in names or build paths from the array, not the joined string, when reporting.
- **The laziness is oversold.** The README is proud that `$` and `path` are built on demand, but every single request already allocates a `Path`, a `rest` array from `let [ name, … rest ] = argv`, and a `Context`. The lazy getters save one bind on a path that already allocates three objects. Keep them, stop advertising them.

## Code nitpicks

- `#verify ( manifest )` is unnecessary: private fields are accessible across instances of the declaring class, and the line right below it already does `subapp .#root !== this .#root`. Use `subapp .#manifest !== service` and delete the method, or use a verifier for both — the current mix is inconsistent.
- `#resolve` has five parameters and two jobs. The spawn / validate / cache block deserves its own `#subapp ( path, manifest, name )`.
- `#Context` holds the engine’s live `path` array in `#route`. Nothing mutates it today, because the object case and the function case are exclusive, but that is an invariant one refactor away from breaking silently. Copy on construction, or comment the invariant where the mutation happens, not where the copy happens.
- `fallback` is an own enumerable property while `$` and `path` are prototype getters, so `{ … context }` loses two thirds of the context. Destructuring works, spreading quietly does not.
- Root validation happens after `#manifest` and `#engine` are already assigned. Validate all three options first, then build.
- The zero-indentation class body and the trailing `};` after every method are going to cost you contributors. That is a style call and it is yours to make, but it is the first thing a reader notices and it reads as careless rather than deliberate.

## Docs and packaging

The README is thorough and genuinely well organised, and the fact that every snippet exists as a runnable file is excellent practice. But it is also roughly fifteen times the size of the implementation, the *Notes* section restates the entire document a third time, and the register (“it is asked”, “nothing leaks”, “no heuristic”) argues with an objection nobody raised. Cut *Notes* to the half-dozen genuine gotchas and the document gets better, not thinner.

Packaging is clean: ESM only, `exports`, `sideEffects: false`, sane `engines`. Missing: type declarations (for a stringly-typed API, a `.d.ts` is the least you can offer), and `test.js` probably does not need to ship in the tarball.

## Tests

Good coverage of the interesting parts — cycles, cache counts, the three `spawn` refusals, path forging, getters read once. Gaps worth closing: a function service returning `null` (which would have caught the documentation bug), `app .name` on a spawned subapp, a subclass overriding `get $`, a service whose getter throws, and a manifest shared by two branches asserting which name it ends up with.

## Verdict

Solid, deliberate, well tested, ~150 lines. The invariants it chose to enforce — shared cache per tree, spawn validation, private paths — are the right ones, and the spawn guards in particular show someone who thought about how subclasses fail. Fix the `null` claim, fix example 06, fix the `$`-override inconsistency, add types, and halve the README; then it is a small library I would be comfortable recommending to anyone who actually wants dynamic dispatch by name, and still would not recommend to anyone who does not.

## Addendum

`README2.md` answers the note above: the same material as the README, written as a cheat sheet — one line per rule, tables for the service kinds, the context, the errors, and no *Notes* section restating any of it. Two things are stated as the engine actually behaves rather than as the current README claims: only a *stored* value of `undefined` or `null` is missing, return values are never inspected, so a function service may answer `null`; and asking for a branch throws `provides no main service`, which is written down next to "it never gives it".
