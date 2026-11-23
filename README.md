# App

A tiny engine that turns a plain manifest object into an app of nested services.

A **manifest** is any non-null, non-function object. Every property of it whose name starts with `$` is a **service**. An `App` wraps a manifest, carries a **name** that roots every service path, and exposes a single callable entry point, `app.$`, that resolves a service by name, walks into nested manifests, and calls or constructs functions with a frozen context.

```js
import App from '@faddymichel/app';

const app = new App ( {

	name: 'demo',

	manifest: {

		$name: 'demo',

		$greet ( { $ }, who = 'world' ) { return `Hello ${ who }, from ${ $ ( 'name' ) }` }

	}

} );

console .log ( 'name service:', app .$ ( 'name' ) );                                  // 'demo'
console .log ( 'greet service:', app .$ ( 'greet' ) );                                // 'Hello world, from demo'
console .log ( 'greet service with a name:', app .$ ( 'greet', 'Faddy' ) );           // 'Hello Faddy, from demo'
```

## Installation

```sh
npm install @faddymichel/app
```

The package is ESM only and requires Node.js 18 or later.

## Constructor

### `new App ( { name, manifest, cache } )`

Creates an app around a manifest.

#### Parameters

- `name` <sub>optional</sub>
  - : The name of the app, a non-empty string. It is given to the engine function and used as the root of every service path. Defaults to `'@faddymichel/app'`.
- `manifest`
  - : An object of any class holding the services of the app. Both own and inherited properties are looked up, so class instances and objects created with `Object.create()` work as manifests.
- `cache` <sub>optional</sub>
  - : The `WeakMap` mapping each manifest object to the app wrapping it, shared by every app of the same tree. It is filled lazily, by [`spawn()`](#appprototypespawn--options-) alone: an app never registers itself in it, so building two apps on the same manifest and the same cache is safe, neither evicts the other. Defaults to a fresh `WeakMap`, which makes the app the root of its own tree.

#### Exceptions

- `TypeError`
  - : Thrown if no options object is given, or if it is `null`.
- `TypeError`
  - : Thrown if `name` is given but is not a non-empty string: `name must be a non-empty string`.
- `TypeError`
  - : Thrown if `manifest` is missing, `null`, a function, or a primitive.
- `TypeError`
  - : Thrown if `cache` is given but is not a `WeakMap`: `cache must be a WeakMap mapping manifests to apps`.

```js
import App from '@faddymichel/app';

class Services {

	$name () { return 'services' };

};

try { new App ( { manifest: null } ) } catch ( { message } ) { console .log ( 'error message for a null manifest:', message ) };   // 'manifest must be a non-function object of any class'
try { new App ( { manifest: () => {} } ) } catch ( { name } ) { console .log ( 'error name for a function manifest:', name ) };    // 'TypeError'
try { new App () } catch ( { name } ) { console .log ( 'error name for a missing options object:', name ) };                       // 'TypeError'
try { new App ( { name: '', manifest: {} } ) } catch ( { message } ) { console .log ( 'error message for an empty app name:', message ) };            // 'name must be a non-empty string'
try { new App ( { manifest: {}, cache: new Map } ) } catch ( { name } ) { console .log ( 'error name for a cache that is not a WeakMap:', name ) };   // 'TypeError'

const app = new App ( { name: 'services', manifest: new Services () } );

console .log ( 'is a class instance a valid manifest?', app instanceof App );                                                      // true, inherited `$…` properties are services
console .log ( 'name service of the class instance:', app .$ ( 'name' ) );                                                         // 'services'
```

## Instance properties

### `App.prototype.$`

A read-only getter returning the engine: a bound function named after the app that resolves services. The same function object is returned on every access, so it can be destructured and passed around freely.

```js
import App from '@faddymichel/app';

const app = new App ( { name: 'app', manifest: { $greet: () => 'Hello world' } } );

const { $ } = app;

console .log ( 'greet service from the destructured engine:', $ ( 'greet' ) );   // 'Hello world'
console .log ( 'is the engine always the same function?', $ === app .$ );        // true
console .log ( 'name of the engine:', $ .name );                                 // 'app'
```

#### Syntax

```jxs
app .$ ()
app .$ ( name )
app .$ ( name, ... arguments )
```

#### Parameters

- `name` <sub>optional</sub>
  - : The name of the service, without its leading `$`. When omitted, `undefined`, or an empty string, the **default service** (the property named `$`) is requested: a missing name is read as the empty name, so the three forms are one and the same request. A name the manifest does not hold reaches the default service too, as a fallback, and nothing is trimmed or normalised on the way: a blank name such as `'   '` is a name like any other, it is simply never found.
- `arguments` <sub>optional</sub>
  - : Values forwarded to the service. For a nested manifest, the first of them is read as the name of the inner service, and so on. Asked for by name, the default service receives only the arguments that follow the name; reached as the fallback, it receives the whole argument list, the unknown name first.

#### Return value

Whatever the resolved service yields, see [Service kinds](#service-kinds).

#### Exceptions

- `TypeError`
  - : Thrown if `name` is given but is not a string: `Couldn't process request at app: service name must be a string. Provided is of type number`.
- `TypeError`
  - : Thrown if [`spawn()`](#appprototypespawn--options-) does not return an `App`: `Couldn't process request at app/inner: spawn must return an App`.
- `TypeError`
  - : Thrown if [`spawn()`](#appprototypespawn--options-) returns an `App` wrapping another manifest: `Couldn't process request at app/inner: spawn must return an App wrapping the manifest it was given`.
- `ReferenceError`
  - : Thrown if a named service is missing and the manifest has no default service: `App at app/math provides no service named "div"`.
- `ReferenceError`
  - : Thrown if the default service is requested — no name, `undefined`, or an empty string — and the manifest has none: `App at app provides no main service`.

## Instance methods

### `App.prototype.spawn ( options )`

Creates the app wrapping a nested manifest. The engine calls it lazily, the first time a nested manifest is reached, and caches the result so a given manifest object always maps to the same subapp.

A subapp is named after the service holding it: the manifest held by `$inner` of `app` becomes the app named `inner`. That name only shows when the subapp is kept aside and used on its own, since paths are walked from the root: reached through its parent, a service inside it still reports `app/inner`. A nested manifest reached as the default service adds no segment to the path and takes the name of the app holding it, whose path it shares. Since a manifest is spawned once for the whole tree, the name it gets is the one of the branch that reached it first.

The options object also carries the `cache` of the tree, so a subapp is built into the tree instead of being retrofitted into it. A subclass that rewrites the options must forward `cache` to `super`, otherwise its subapps start a tree of their own and a manifest reachable from both ends up wrapped twice. An app handed back by an override instead of a freshly built one keeps the cache it was built with, so it goes on resolving its own nested manifests in its own tree: the guarantee is one app per manifest **per cache**.

Spawning is the only thing that fills the cache: an app never registers its own manifest in it, so a manifest that is both the root one of a tree and a nested one inside it is wrapped twice, once by the app built on it and once by the subapp spawned for it. A cycle such as `a → b → a` therefore spawns an app for `a` rather than looping back to the root app, and keeps looping over that one afterwards.

Whatever it returns is checked before being cached: it must be an `App`, and it must wrap the manifest it was given. Both refusals are located by the path that reached the manifest, so the message names the branch to fix. An override handing back the app of another manifest would otherwise poison the shared cache for the whole life of the tree, and the app itself is never read or altered to find out — it is asked.

Override it in subclasses whose constructor has another signature, forwarding the options it receives.

```js
import App from '@faddymichel/app';

class LoggedApp extends App {

	#logger;

	constructor ( { name, manifest, cache, logger } ) {

		super ( { name, manifest, cache } );

		this .#logger = logger;

	};

	spawn ( options ) { return new LoggedApp ( { ... options, logger: this .#logger } ) };

};

const app = new LoggedApp ( {

	name: 'app',
	manifest: { $inner: { $ping: () => 'pong' } },
	logger: console

} );

console .log ( 'ping service of the nested manifest:', app .$ ( 'inner', 'ping' ) ); // 'pong'
```

#### Parameters

- `options`
  - : An options object holding the `name` of the subapp — the name of the service holding it, such as `'inner'`, or the name of the app itself for a nameless branch such as the default service —, the nested `manifest` itself, and the `cache` shared by the whole tree, ready to be passed to a constructor.

#### Return value

An `App` instance wrapping the `manifest` it was given. Returning anything else, or an app built on another manifest, makes the engine throw a `TypeError` naming the path of the request.

## Service kinds

The engine looks up `'$' + name` on the manifest and branches on the type of the value.

### Primitive services

Booleans, numbers, bigints, strings and symbols are returned as they are.

```js
import App from '@faddymichel/app';

const app = new App ( { name: 'app', manifest: { $version: '1.0.0', $port: 8080 } } );

console .log ( 'version service:', app .$ ( 'version' ) ); // '1.0.0'
console .log ( 'port service:', app .$ ( 'port' ) );       // 8080
```

### Function services

A plain function is called with the manifest as `this`, the [context](#the-service-context) as first argument, and the remaining arguments after it.

```js
import App from '@faddymichel/app';

const app = new App ( {

	name: 'app',

	manifest: {

		$sum: ( context, ... numbers ) => numbers .reduce ( ( a, b ) => a + b, 0 )

	}

} );

console .log ( 'sum of 1, 2 and 3:', app .$ ( 'sum', 1, 2, 3 ) ); // 6
```

A class — detected by a non-writable `prototype` — is constructed instead.

```js
import App from '@faddymichel/app';

class Counter {

	constructor ( { path }, start = 0 ) {

		this .path = path;
		this .value = start;

	};

	increment () { return ++ this .value };

};

const app = new App ( { name: 'app', manifest: { $counter: Counter } } );

const counter = app .$ ( 'counter', 10 );

console .log ( 'path of the counter service:', counter .path );               // [ 'app' ]
console .log ( 'counter value after one increment:', counter .increment () ); // 11
```

Functions are never walked into as manifests, even when they carry `$…` properties.

### Object services

Any non-null object is the manifest of an inner subapp. The next argument is read as the name of a service inside it, and resolution continues as deep as needed.

```js
import App from '@faddymichel/app';

const app = new App ( {

	name: 'app',

	manifest: {

		$math: {

			$add: ( context, a, b ) => a + b,
			$mul: ( context, a, b ) => a * b,

			$vector: {

				$length: ( context, x, y ) => Math .hypot ( x, y )

			}

		}

	}

} );

console .log ( 'sum of 2 and 3:', app .$ ( 'math', 'add', 2, 3 ) );                               // 5
console .log ( 'length of the vector 3, 4:', app .$ ( 'math', 'vector', 'length', 3, 4 ) );       // 5
```

A manifest may reference itself, in which case no new app is created.

```js
import App from '@faddymichel/app';

const manifest = { $ping: () => 'pong' };

manifest .$self = manifest;

const app = new App ( { name: 'app', manifest } );

console .log ( 'ping service reached through the self references:', app .$ ( 'self', 'self', 'ping' ) ); // 'pong'
```

### Missing services and the default service

A service whose value is `undefined` or `null` is treated as missing, and so is a name the manifest does not hold at all. When the manifest has a property named `$` — the default service — the request falls back to it instead of throwing, which makes it a natural router. The manifest is walked once per request: the value of `$` the engine reads to decide is the very value it dispatches, so a default service defined as a getter is read exactly once.

The default service is reached two ways, and it is not handed the same arguments in both:

- **asked for by name** — `app .$ ()`, `app .$ ( undefined )` or `app .$ ( '' )` — it receives only the arguments that follow the name, exactly like any other service;
- **caught as the fallback**, because the requested name is missing, it receives the whole original argument list, the unknown name first, so it can route on it.

Names are never trimmed nor normalised: a blank name such as `'   '` is a name like any other, it is simply never found, so it reaches the default service through the fallback and arrives as its first argument.

```js
import App from '@faddymichel/app';

const app = new App ( {

	name: 'app',

	manifest: {

		$ ( context, ... argv ) { return argv },

		$ping: () => 'pong'

	}

} );

console .log ( 'ping service:', app .$ ( 'ping' ) );                                      // 'pong'
console .log ( 'default service asked for by name:', app .$ ( '', 1, 2 ) );               // [ 1, 2 ]
console .log ( 'default service without a name:', app .$ () );                            // []
console .log ( 'default service caught as the fallback:', app .$ ( 'pong', 1 ) );         // [ 'pong', 1 ]
console .log ( 'a blank name is a name, never found:', app .$ ( '   ' ) );                // [ '   ' ]
```

Without a default service, the engine throws, with a message that tells a missing named service from a missing default one.

```js
import App from '@faddymichel/app';

const app = new App ( { name: 'app', manifest: { $math: { $add: ( c, a, b ) => a + b } } } );

try { app .$ ( 'math', 'div', 6, 3 ) } catch ( { message } ) { console .log ( 'error message for a missing named service:', message ) };
// 'App at app/math provides no service named "div"'

try { app .$ () } catch ( { message } ) { console .log ( 'error message for a missing default service:', message ) };
// 'App at app provides no main service'
```

### The default service as a router

The default service may itself be a **nested manifest**, which turns the fallback into routing: the whole original argument list is handed to the inner app, so the name that was not found becomes the name of a service inside it, and the arguments that followed it follow it still. Asked for by name, the same manifest is simply walked into, so `app .$ ( '', 'list', 1 )` reaches the `list` service of the inner manifest, and `app .$ ()` asks that inner manifest for *its* own default service.

Such a manifest is a nameless branch: it adds no segment to the path, so services inside it report the path of the parent, and the subapp wrapping it takes the name of the app holding it.

```js
import App from '@faddymichel/app';

const app = new App ( {

	name: 'app',

	manifest: {

		$: {

			$list: ( context, ... argv ) => [ 'list', ... argv ],

			$ ( { path }, name ) { return `unknown service '${ name }' at [${ path }]` }

		},

		$ping: () => 'pong'

	}

} );

console .log ( 'ping service:', app .$ ( 'ping' ) );                                      // 'pong'
console .log ( 'list service of the default manifest:', app .$ ( 'list', 1 ) );           // [ 'list', 1 ]
console .log ( 'the same service asked for by the empty name:', app .$ ( '', 'list', 1 ) ); // [ 'list', 1 ]
console .log ( 'default service of the default manifest:', app .$ ( 'nope' ) );           // "unknown service 'nope' at [app]"
```

## The service context

Every function or class service receives a frozen context object as its first argument.

- `context.$`
  - : An engine bound to the manifest the service lives in, so sibling services are reached by their bare name. Its `name` is the current path, the app name at the root and `app/server` inside `server`, which makes stack traces readable.
- `context.path`
  - : An array copy of the names walked to reach this service, starting with the app name, so `[ 'app' ]` at the root. Mutating it has no effect on the engine.

```js
import App from '@faddymichel/app';

const app = new App ( {

	name: 'app',

	manifest: {

		$config: { $host: 'localhost', $port: 8080 },

		$server: {

			$url ( { $, path } ) {

				console .log ( 'path of the url service:', path ); // [ 'app', 'server' ]

				return `http://${ $ ( 'host' ) }:${ $ ( 'port' ) }`;

			},

			$host: 'localhost',
			$port: 8080

		}

	}

} );

console .log ( 'url service:', app .$ ( 'server', 'url' ) ); // 'http://localhost:8080'
```

The path is private to the engine and cannot be forged from the outside: only the internal path object is recognised as such, any other first argument is read as a service name.

## Example: a small application

```js
import App from '@faddymichel/app';

const items = [];

const app = new App ( {

	name: 'app',

	manifest: {

		$name: 'todo',

		$todo: {

			$add ( { $ }, title ) {

				const list = $ ( 'list' );

				list .push ( { title, done: false } );

				return list .length;

			},

			$done ( { $ }, index ) {

				$ ( 'list' ) [ index ] .done = true;

				return true;

			},

			$list: () => items,

			$ ( { path }, name ) {

				throw new ReferenceError ( `no todo action '${ name }' at [${ path }]` );

			}

		}

	}

} );

console .log ( 'number of todos after adding one:', app .$ ( 'todo', 'add', 'write docs' ) ); // 1
console .log ( 'is the first todo marked as done?', app .$ ( 'todo', 'done', 0 ) );           // true
console .log ( 'todo list:', app .$ ( 'todo', 'list' ) );                                     // [ { title: 'write docs', done: true } ]

try { app .$ ( 'todo', 'drop', 0 ) } catch ( { message } ) { console .log ( 'error message for an unknown todo action:', message ) };
// "no todo action 'drop' at [app,todo]"
```

## Notes

- Lookup walks the prototype chain, so a manifest can inherit services from a base class or another manifest.
- Subapps are cached per manifest object in a `WeakMap` carried from app to app through the options object, so a manifest reached from any branch of a tree always resolves to one single app, cycles included, and unreachable manifests stay collectable.
- That cache is filled lazily and by `spawn()` alone: an app never registers its own manifest, so two apps may be built on the same manifest and the same cache without either evicting the other, and a manifest that is both the root one and a nested one is wrapped twice — once by the app built on it, once by the subapp spawned for it.
- A subapp enters that cache only once it is checked: `spawn()` must return an `App`, and that app must wrap the manifest it was given; either refusal names the path of the request.
- A subclass constructor must forward the `cache` option to `super`, otherwise its subapps form a tree of their own.
- A subapp is named after the service holding it, `inner` for the manifest held by `$inner` of `app`, while every path stays rooted at the app name; a nameless branch, such as the default service, names its subapp after the app holding it.
- The name of an app is a non-empty string, or the default one: anything else throws `name must be a non-empty string`.
- A missing name is read as the empty name, so `app .$ ()`, `app .$ ( undefined )` and `app .$ ( '' )` are the very same request.
- A missing name is routed to the default service with the value the engine already read, so a manifest is walked once per request and a `$` defined as a getter is read exactly once.
- Asked for by name, the default service receives only the arguments that follow the name; caught as the fallback, it receives the whole argument list, the unknown name first.
- Names are never trimmed nor normalised: a blank name such as `'   '` is simply a name that is not found, so it reaches the default service as a fallback instead of being read as the empty name.
- A default service that is a nested manifest routes the whole argument list into it, so an unknown name becomes the name of a service inside it; such a nameless branch adds no segment to the path.
- Error messages locate the app by its path, rooted at the app name: `app` at the root and `app/math` one level in.
- A non-string name other than `undefined` throws: `Couldn't process request at app: service name must be a string. Provided is of type number`.

## Tests

```sh
npm test
```

## License

The Unlicense.
