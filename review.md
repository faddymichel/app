# A review of `App`

## The short of it

It is a good idea, cleanly executed, and it fits in one screen of real code. The thesis — *an app is a function, so anything that can call a function can host it* — is small enough to hold in the head and strong enough to pay off: the README's CLI, server and browser client are not glue, they are three callers. That is rare for something this size.

What follows is what I like, what I would question, and the nits.

## What works

**The `$` prefix.** Marking services with a sigil instead of a list or a decorator means privacy comes for free: every non-`$` property is unreachable from outside, and `this` being the manifest is the only door in. No allow-list to keep in sync, no `Object.prototype` names in the way (`constructor`, `toString`, `valueOf` all stay out of the namespace), and class instances work as manifests without ceremony.

**One entry point.** `app.$` is a bound function, so the manifest, the cache and the path machinery cannot leak. The fact that it is *just a function* is the whole value proposition, and the code never betrays it — `const { $ } = app` still works, `cli ( app .$ )` still works.

**Unforgeable paths.** Smuggling the walked path as a leading argument is the kind of trick that usually becomes a security hole; here `App .#Path` is a private class, so no caller can build one, and the test that proves it (`app .$ ( [ 'forged' ], 'path' )` throws) is exactly the test I would have asked for. Copying on entry and returning a plain array copy from `context .path` closes the mutation side too.

**The lazy context.** Two getters and one own property. A service that only reads its arguments — the common case — pays for one frozen object and nothing more. Freezing the instance while leaving private fields writable so `#bound` can still be memoised is a neat use of the semantics.

**The spawn contract.** Three guards (is an `App`, wraps *this* manifest, shares *this* root), each located by the path, and `#verify` so the manifest never leaves the app to be checked. The failure mode being guarded against — a careless override poisoning the `WeakMap` for the life of the tree — is subtle, and it is guarded *before* the write, so a rejected spawn leaves nothing behind. The test for that (`reject = false` and the next call succeeds) shows the author thought about it rather than stumbled onto it.

**The fallback design.** Giving the catching main service the *full* argv plus `context .fallback` is better than the usual `Proxy`-ish `get(target, name)`: the service never has to guess what it is looking at, and the main service is read once per request rather than walked twice.

## What I would question

**Identity is per manifest, names are per first use.** The cache is keyed on the manifest object, so `{ $a: shared, $b: shared }` resolves to one subapp — right for state, but that app's `name` is whichever branch reached it first. It does not corrupt anything (paths are passed in, so error messages stay correct) and it only shows up if someone holds a subapp and calls it standalone. Still, "the name is cosmetic, the manifest is the identity" deserves a line in the README, because a reader of `app .name` will assume otherwise.

**A primitive main service is a silent catch-all.** `$: 'welcome'` answers *every* unknown name with `'welcome'`, and no error is ever thrown. That follows from the rules, but it is the one combination where a typo disappears instead of surfacing. Worth an explicit sentence, or a worked example, in "The main service".

**Async is outside the model.** Nothing awaits, which is the right call — but it means a rejected promise crosses the tree with no path in it, while every synchronous failure carries one. The browser example in the README is async, so the asymmetry will be met early. Not a bug; a documentation gap.

**Two error voices.** `Couldn't process request at app/inner: spawn must return an App` next to `App at app/inner provides no service named "x"`. Both carry the path, which is what matters, but a caller writing a `catch` has two shapes to parse. I would pick one prefix and keep it.

**Nothing can list itself.** The README's notes app hand-writes `'notes: add | get | list | remove'`, which will drift. A single `$` that the engine could answer — "the service names this manifest holds" — would be cheap, and privacy is kept since names are already public by construction. I understand refusing it on purity grounds; I would still want it.

## Nits

* `package.json` ships an `examples` directory that is not in the tree — the README's four snippets want to live there.
* The mutation window in `#resolve` is safe only because the two possible `#missing` returns both happen *before* the `path .push`. That is true, and it is not obvious; the comment above the push explains the nameless-branch case but not the ordering invariant.
* `'$' + name` allocates on every hop. Irrelevant at this scale, worth remembering if someone puts this on a hot path.
* Inherited properties being services means a polluted `Object.prototype.$x` is a service on every manifest with a normal prototype. Inherent to the design and probably acceptable, but it is a sentence in the threat model, not nothing.
* The formatting — no indentation, spaces around `.` — is consistent and clearly deliberate, so it reads fine once you accept it, but it will cost contributors a beat and every formatter config they own.

## Verdict

The idea earns its size. The implementation is careful where it matters (privacy, path forging, cache poisoning) and lazy where it should be (the context). The test file is better than the code it tests, which is the right way round.

My priorities, in order: document the async boundary and the per-manifest identity rule, unify the error prefix, add the `examples/` directory the manifest already promises. Everything else is taste.

