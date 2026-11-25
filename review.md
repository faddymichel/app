# Review of `App`

## What I like

* **The idea holds.** An app is a function, and every subapp is the same function one level down. Handing `app .$` to a CLI, a server or a test is genuinely free, and there is no second API to learn — the engine *is* the API.
* **The `$` prefix.** It separates services from data without a registry, keeps `Object .prototype` out of the lookup, and lets a class instance be a manifest with no ceremony.
* **Privacy by construction.** Manifest, cache and root live in private fields; the only escape hatch is the one you choose to pass around. `#missing` as a private symbol is the right call: no service can ever counterfeit a miss.
* **The path is unforgeable.** Smuggling the route through `argv [ 0 ]` with a private `Path` subclass is a neat trick, and the test that proves an array is rejected as a name is exactly the right test.
* **Laziness where it pays.** A service reading only its arguments costs one frozen object. Building `$` and `path` on first read is the correct trade.
* **Failures are located.** Every message names the path, and `ReferenceError` for a missing service against `TypeError` for a malformed call is a distinction most libraries never bother to make.
* **The tests.** They read like a specification: cycles, two trees on one manifest, a rejected spawn leaving the cache untouched, a getter counted to prove a single read. Little is left to trust.

## Findings

1. **`context .$` bypasses an overridden `$`.** Internal descent calls `subapp .$ ( path, ... rest )`, the public getter, so a subclass hook sees every step down the tree. But `Context` binds `this .#app .#engine` directly, so a sibling call made through `context .$` skips that same hook. The `Logged` example in the README therefore logs some calls and not others. Pick one: either bind the public `$`, or descend through `#engine` and document that `$` is not an interception point.

2. **The context keeps a live path.** `Context` stores the very array `#processor` built, and `#resolve` mutates that array with `path .push ( name )`. Today nothing resolves twice in one pass, so the invariant holds — but it is invisible and one refactor away from a context quietly reporting the wrong route. Copying into `Context`, or pushing onto a fresh array in the object branch, would make the guarantee local instead of global.

3. **`fallback` stops at the branch.** When the main service is a nested manifest, the catch is forwarded as a plain call, so the inner app cannot tell whether it is routing a miss or answering a direct request — it only sees `fallback` if it misses again on its own. That may be deliberate, but it is the one place where the flag's promise ("you never have to guess") does not hold, and the README does not say so.

4. **A subapp is named by whoever reached it first.** The cache is keyed on the manifest alone, so two services sharing one object give one app bearing the first name walked. Call paths stay right because the route is passed in, yet `subapp .name`, and any error raised on a standalone reference to it, reflect a route the caller may never have taken. Worth a line in *Trees*, next to the identity promise.

5. **Every object is a branch, including the ones that are not.** `$since: new Date`, `$cache: new Map`, `$ready: promise` all become manifests with no services, and only fail at the next call. Consistency argues for it, surprise argues against it — at minimum the README should warn that a stored promise is a dead branch while a returned one is just a value.

6. **Getter services run on every lookup.** The tests pin "read once per request", which is the right guarantee, but nothing tells a reader that `get $thing ()` is re-evaluated on each call. One sentence under *What a service value means* would prevent someone from putting work behind a getter.

7. **The only extension seam is `spawn`.** `Context` is private and frozen, so a subclass cannot add a member to it — the natural place for a logger, a request id, or a transaction. Consider a protected hook (a static `Context` reference, or an overridable `context ( path, fallback )`) before someone resorts to wrapping every service by hand.

## Nits

* `${ path.value }` in the two `TypeError` messages of `#processor` and the spawn guards breaks the spacing used everywhere else (`${ path .value }`).
* The test *the main service is requested by an empty or missing name* asserts `app .$ ( '   ' ) === 'main'`, but whitespace is not the empty name: it misses and is caught by the fallback. The service returns `'main'` either way, so the test cannot tell the two routes apart. Returning the `fallback` flag would make it honest.
* The README *Errors* list omits the three spawn guards, which are the errors a subclasser is most likely to meet.
* The `Logged` example hands the private `Path` instance to `console .log` as part of `argv`. Harmless, since subclasses are trusted, but it shows the token that the rest of the design works hard to hide.
* "private data, reachable only from inside the app" is true of the engine, not of the manifest: a service is called with `this` bound to it and can hand it back, as one test does. "reachable only through a service" would be exact.

## Ideas

* **Introspection.** There is no way to ask an app what it provides. A single service — a conventional `$services` returning the `$`-prefixed names — would give help screens, CLI completion and HTTP discovery for free, without touching the core.
* **A path shorthand.** `$ ( 'todo/add', 'milk' )` is the one sugar a CLI, a URL router and a test all want, and it is a split away. Worth refusing on purpose if you refuse it.
* **Say what this is not.** No middleware, no async awareness, no schema. That is the strength here — stating it in the README stops the first three feature requests.
