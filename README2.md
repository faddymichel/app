# App — cheat sheet

Turns a plain object into an app of nested services. ESM only, Node 18+.

```sh
npm install @faddymichel/app
```

```js
import App from '@faddymichel/app';

const app = new App ( { name: 'demo', manifest: {

	$name: 'demo',
	$greet ( { $ }, who = 'world' ) { return `Hello ${ who }, from ${ $ ( 'name' ) }` }

} } );

app .$ ( 'greet', 'Faddy' );   // 'Hello Faddy, from demo'
```

## Vocabulary

- **manifest** — any non-null, non-function object; own **and** inherited properties count.
- **service** — a property named `$` + name. `$` alone is the **main service**.
- **engine** — `app.$`, a bound function named after the app.
- **path** — the names walked, rooted at the app name: `app`, `app/math`, …
- **tree** — an app and its subapps: one root, one shared `WeakMap` cache.

## `new App ( { name, manifest, root } )`

| option | default | meaning |
| --- | --- | --- |
| `name` | `'app'` | non-empty string, first segment of every path, name of the engine function |
| `manifest` | — | required, object of any class |
| `root` | itself | the `App` whose tree (and cache) this app joins; left out, the app starts a tree and registers its own manifest |

Throws `TypeError`: no options object, `name` not a non-empty string, `manifest` missing/`null`/function/primitive, `root` not an `App`.

## Instance members

| member | kind | value |
| --- | --- | --- |
| `app.$` | getter | the engine; the same function object on every read |
| `app.name` | getter | the name it was built with, `=== app.$.name` |
| `app.root` | getter | root of its tree; itself if it started one |
| `app.spawn ( options )` | method | `new this.constructor ( options )`; override it when the subclass constructor takes more |

## Calling

```js
app .$ ()                  // main service
app .$ ( name )            // named service
app .$ ( name, ... args )  // named service with arguments
```

- `name` must be a string, or `undefined`; `undefined` ≡ `''` ≡ nothing → the main service.
- Names are never trimmed nor normalised: `'   '` is a name like any other, simply never found.
- Inside a nested manifest, the first remaining argument is read as the next name.
- Returns whatever the service yields. The path argument is private and cannot be forged.

## Service kinds

| stored value | behaviour |
| --- | --- |
| boolean, number, bigint, string, symbol | returned as is |
| function | `value .call ( manifest, context, ... args )` — always called, never constructed |
| object, non-null | nested manifest: a subapp is spawned (once) and the next argument is the inner name |
| `undefined`, `null` | **missing** → the main service catches it, otherwise it throws |

Return values are never inspected: a function service may answer `null` or `undefined` like anything else. Only the *stored* value decides what is missing.

- A class as a service throws as any class called without `new`; wrap it: `$counter: ( ... argv ) => new Counter ( ... argv )`.
- The engine never awaits: an `async` service hands its promise back untouched. A promise *stored* as a value is an object, so it is walked as a manifest — expose it through a function.
- Functions are never walked into, even carrying `$…` properties.

## Main service and fallback

| request | the main service receives | `fallback` |
| --- | --- | --- |
| `app.$()`, `app.$(undefined)`, `app.$('')` | the arguments after the name | `false` |
| `app.$('nope', 1)` with `$nope` missing | the whole argument list, unknown name first | `true` |

- The manifest is read once per request: the `$` value read to decide is the one dispatched, so a `$` defined as a getter runs exactly once.
- A main service that is itself a nested manifest is a router: the whole argument list is routed into it, no segment is added to the path, its subapp takes the name of the app holding it, and `fallback` is computed afresh inside.
- Asking for a branch resolves *through* it: `app.$('math')` requests the main service of `math`, and throws `App at app/math provides no main service` when it has none.

## Context — first argument of every function service, frozen

| member | value |
| --- | --- |
| `$` | engine bound to the manifest the service lives in: siblings by bare name. Its `name` is the current path. Built on first read, then kept |
| `path` | a fresh array copy of the names walked, `[ 'app' ]` at the root; mutating it changes nothing |
| `fallback` | `true` only for a main service catching a missing name |

`this` inside a non-arrow function service is the manifest — arrow functions throw that away. `fallback` is an own property while `$` and `path` are prototype getters: destructure the context, do not spread it.

## spawn and caching

- A nested manifest is spawned the first time it is reached, then cached per manifest object in the `WeakMap` owned by the root and shared by the whole tree — cycles included, unreachable manifests stay collectable.
- The root app registers its own manifest, so `a → b → a` loops back to it instead of spawning a second app.
- Before being cached, the spawned app must be an `App`, must wrap the manifest it was given, and must share the root; each refusal is a `TypeError` naming the path of the request.
- `options` is `{ name, manifest, root }`. Name = the service holding the manifest, or the name of the holding app for a nameless branch. A manifest shared by two branches keeps the name of whichever branch reached it first.
- Keep the `{ name, manifest, root }` signature and subclasses inherit their whole tree for free; otherwise override `spawn` and forward `root`.

## Errors

| message | type |
| --- | --- |
| `name must be a non-empty string` | `TypeError` |
| `manifest must be a non-function object of any class` | `TypeError` |
| `root must be an App` | `TypeError` |
| `Couldn't process request at app: service name must be a string. Provided is of type number` | `TypeError` |
| `Couldn't process request at app/inner: spawn must return an App` | `TypeError` |
| `Couldn't process request at app/inner: spawn must return an App wrapping the manifest it was given` | `TypeError` |
| `Couldn't process request at app/inner: spawn must return an App rooted in the tree it was spawned for` | `TypeError` |
| `App at app provides no main service` | `ReferenceError` |
| `App at app/math provides no service named "div"` | `ReferenceError` |

## What the engine does not do

It hands back no `App` and lists nothing; what an app exposes of itself is up to the app.

```js
$engine: ( { $ } ) => $                      // hand the branch engine over
spawn ( options ) { … keep the subapp … }    // hand the App over
$services () { /* walk `this` prototype chain for `$…` names */ }
```

Listing reads property names only, so services defined as getters are not run.

## Tests

```sh
npm test
```

## License

The Unlicense.
