# Opinion

## What I like

The core idea is good and it is small: a manifest is a plain object, every `$`-prefixed
property is a service, nested objects are sub-apps, and a single callable `engine` walks the
tree by name. That is a dispatcher and a DI container in about a hundred lines, with no
registration step and no decorators. Handing every service a frozen `{ $, path }` context so it
can call siblings without importing them is the best part of the design.

Two details are genuinely well thought out:

* the `$` prefix means `toString`, `constructor` or `__proto__` can never be reached as a
  service name, so inherited lookups stay safe;
* the private `App.#Path` brand plus `Symbol.species` is a neat way to pass an internal path
  through a variadic public signature without the caller being able to forge one.

## What I would change

**Error-message sniffing is the weak point.** Deciding between `new service()` and
`service()` by catching a `TypeError` and matching `/is not a constructor/` or
`/without 'new'|requires 'new'/` is fragile in three ways: the wording is engine-specific, a
service that throws its own `TypeError` with a similar message gets misreported, and the
fallback path re-invokes a function that may already have run side effects. `prototype`
being non-writable plus the `class` source test is already a reliable test in practice —
I would trust it and drop the catch-and-retry entirely.

**The missing-service error loses the name.** `` `'${ path .map ( String ) .join ( ' ' ) }' service is missing` ``
reports the parent path only, so a typo in the leaf name produces an error that does not
contain the typo. It should join `[ ... path, name ]`.

**Objects can never be values.** Every non-null object service is interpreted as a
sub-manifest, so there is no way to expose a config object, a `Map`, or an instance as a leaf
service except by wrapping it in a function. A marker symbol or a `$`-less escape hatch
would pay for itself.

**No async story.** Nothing awaits, so an async service returns a promise and the sub-app
chain cannot await it. That is fine as a decision, but it should be a documented one.

**Minor:** `this .engine .bind ( this, ... )` double-binds an already bound function; a frozen
context object and a bound closure are allocated on every single call, which will show up if
this sits on a hot path.

## The style

The spacing convention (`Object .freeze ( ... )`, no indentation inside blocks, semicolons
after class and function declarations) is applied consistently, which I respect, but it fights
every formatter, linter and contributor the project will ever meet. It is a tax paid forever
for an aesthetic preference.

## Verdict

A sharp little idea, cleanly scoped, let down by the dispatch heuristics and by the absence of
tests, types and a README. Fix the constructor detection and the error message, add a test
suite, and this is a library I would actually use.