# Review of `App`

A read of `index.js`, `test.js`, `README.md`, the examples and `package.json`.
The design is tight and the code is short, so most of what follows is about edge cases, a couple of real bugs and documentation drift.

## What works well

- The whole engine is one `switch` on `typeof service`, which keeps the resolution rules easy to hold in the head.
- The path is a private `Array` subclass, so it cannot be confused with a user argument and cannot be forged from the outside: only instances the engine itself creates pass the `instanceof` check, and users only ever see a plain copy.
- Subapps are cached in a `WeakMap`, and a self referencing manifest reuses `this` instead of spawning, so cycles do not allocate forever on a single hop.
- `spawn()` as the single extension point is the right call: a subclass only has to restate its own constructor signature.
- Naming the context engine after its path (`~`, `~/server`) is a nice touch for stack traces.
- Tests cover the documented surface well: primitives, call vs construct, nesting, inheritance, caching, default service, missing services, `spawn` contract.

## Bugs

### 1. The internal symbol leaks into the path

When no name is given, `name` becomes `App.#undefinedService`. If the default service is a **nested manifest**, the object branch runs `path.push(name)` because `name !== ''` is true for a symbol:

```js
const app = new App ( { $: { $where: ( { path } ) => path } } );

app .$ ();                  // path is [ Symbol ( 'Undefined service name' ) ]
app .$ ( '', 'where' );     // path is [] — the documented behaviour
```

From there `path.value` renders `~/Symbol(Undefined service name)` in error messages, and any service doing `path.join ( '/' )` throws `TypeError: Cannot convert a Symbol value to a string`.

The symbol does not earn its keep anywhere: `'$' + ''` is already `'$'`, and the final error check already special cases `name === ''`. Dropping it fixes the bug and removes three branches:

```js
if ( ! argv .length || name === undefined )
name = '';

const key = '$' + name;

// …

if ( name !== '' )
path .push ( name );

// …

if ( name === '' )
throw new ReferenceError ( `App at ${ path .value } provides no main service` );
```

### 2. An object default service is not a fallback

The fallback only fires for a function:

```js
if ( typeof manifest .$ === 'function' )
return this .$ ( path, '', ... argv );
```

So `{ $: { … } }` is reachable by `app.$ ( '', 'ping' )` but never catches a missing name, while `{ $: () => … }` catches everything. The README presents both as "the default service" without saying the routing fallback is function only. Either widen the test to `manifest.$ != null` — the object branch then walks into it with the whole `argv`, which reads naturally as a router — or document the restriction.

### 3. A getter named `$` is evaluated twice

`typeof manifest.$ === 'function'` then `this.$ ( path, '', … )` re-reads `$`. For a manifest whose `$` is an accessor, the getter runs twice per missed lookup. Reading it once into a local and branching on that local is enough.

## Smaller remarks

- **Dead condition.** In `name !== undefined && argv.length && typeof name !== 'string'`, `argv.length` can never be `0` when `name !== undefined`. It can go.
- **`TypeError` without a path.** `service name must be a string…` is the only error that does not say where it happened. Adding `` at ${ path.value } `` would make it as locatable as the others.
- **`spawn must return an App`** likewise says nothing about which manifest or path produced the bad subapp.
- **Eager fields.** `#engine` and `#cache` are instance field initialisers, so every `App` allocates a bound function, a `defineProperty` call and a `WeakMap` even when `$` is never touched. Both could be created lazily in the getter / on first nesting.
- **Eager context.** Every function service call builds a fresh path copy, a bound engine, a `defineProperty` and a frozen object, plus `[ ... path ]`, even for services that ignore their context. Lazy getters on the frozen object would pay only when used.
- **Cache is per app, not per tree.** With a cycle `a → b → a`, each level spawns a fresh `App` for an already seen manifest, so a long walk through a cycle grows a chain of apps. Sharing one `WeakMap` down the tree (passed at `spawn` time, or kept on the root) would make a given manifest map to one app for the whole graph. Bounded by walk depth today, so low priority, but worth a comment at least.
- **Root engine name.** `app.$.name` is `'@faddymichel/app'` while the context engine at the same level is named `'~'`. Naming the root engine `'~'` too would make every frame in a trace read as a path.
- **No accessor for the manifest.** A subclass overriding `spawn()` cannot see its own manifest. A `get manifest ()` (or a protected hook) would help subclasses that decorate.

## Documentation drift

- `README.md` says the engine is "a bound function named `app`"; it is named `@faddymichel/app` (as the test asserts).
- `examples/11-missing-services-and-the-default-service.js` still comments the old message `"Service 'div' at [App: . math] is missing"`; the thrown message is `App at ~/math provides no service named "div"`. Its log label also differs from the README snippet it mirrors.
- `README.md` claims a `'   '` name reaches the default service. It does, but only because `$   ` is missing and the **fallback** picks it up, not because blank names are normalised. Worth phrasing as "any unknown name".
- The difference in what the default service receives is undocumented: as a fallback it gets the whole `argv` (name included), but when asked for explicitly with `''` it gets only the arguments after the name.
- `examples/13` defines a `Store` class and a `$store` service that is never exercised; either use it or drop it.

## Test gaps

- The default service as a nested manifest with a path reader (bug 1).
- `app .$ ( '', 1, 2 )` — arguments forwarded to an explicitly requested default service.
- An object `$` not catching a missing name (bug 2), to pin whichever behaviour is chosen.
- A grandparent cycle `a → b → a`, to pin the caching story.
- A manifest whose `$` is a getter, to pin how many times it is read.
- `Object.create ( null )` as a nested manifest, and a service named `constructor` / `toString`, to show the `$` prefix keeps lookups safe.

## Packaging

`package.json` is clean: ESM only, `exports`, `engines`, no dependencies. Two optional additions: `"sideEffects": false` for bundlers, and a `types` entry (even a hand written `index.d.ts`) since the call signature is variadic and hard to infer.

## Verdict

Solid, small and coherent. Fix the symbol leaking into the path, decide what an object `$` means as a fallback, and realign the README and example 11 with the current error messages; the rest is polish.
