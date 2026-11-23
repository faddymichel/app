# App

A tiny engine that turns a plain manifest object into an app of nested services.

A **manifest** is any non-null, non-function object. Every property of it whose name starts with `$` is a **service**. An `App` wraps a manifest, carries a **name** that roots every service path, and exposes a single callable entry point, `app.$`, that resolves a service by name, walks into nested manifests, and calls functions with a frozen context.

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

### `new App ( { name, manifest, root } )`

Creates an app around a manifest.

#### Parameters

- `name` <sub>optional</sub>
  - : The name of the app, a non-empty string. It is given to the engine function and used as the root of every service path. Defaults to `'app'`.
- `manifest`
  - : An object of any class holding the services of the app. Both own and inherited properties are looked up, so class instances and objects created with `Object.create()` work as manifests.
- `root` <sub>optional</sub>
  - : The `App` at the root of the tree this app joins, whose cache — the `WeakMap` mapping each manifest object to the app wrapping it — every app of that tree shares. Left out, the app starts a tree of its own: it becomes its own root, owns a fresh cache, and registers itself in it, so any branch reaching its manifest resolves back to it. Every other entry is filled lazily, by [`spawn()`](#appprototypespawn--options-) alone, once the spawned app has been verified.

#### Exceptions

- `TypeError`
  - : Thrown if no options object is given, or if it is `null`.
- `TypeError`
  - : Thrown if `name` is given but is not a non-empty string: `name must be a non-empty string`.
- `TypeError`
  - : Thrown if `manifest` is missing, `null`, a function, or a primitive.
- `TypeError`
  - : Thrown if `root` is given but is not an `App`: `root must be an App`.

```js
import App from '@faddymichel/app';

class Services {

	$name () { return 'services' };

};

try { new App ( { manifest: null } ) } catch ( { message } ) { console .log ( 'error message for a null manifest:', message ) };   // 'manifest must be a non-function object of any class'
try { new App ( { manifest: () => {} } ) } catch ( { name } ) { console .log ( 'error name for a function manifest:', name ) };    // 'TypeError'
try { new App () } catch ( { name } ) { console .log ( 'error name for a missing options object:', name ) };                       // 'TypeError'
try { new App ( { name: '', manifest: {} } ) } catch ( { message } ) { console .log ( 'error message for an empty app name:', message ) };     // 'name must be a non-empty string'
try { new App ( { manifest: {}, root: {} } ) } catch ( { message } ) { console .log ( 'error message for a root that is not an App:', message ) };   // 'root must be an App'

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
  - : The name of the service, without its leading `$`. When omitted, `undefined`, or an empty string, the **main service** (the property named `$`) is requested: a missing name is read as the empty name, so the three forms are one and the same request. A name the manifest does not hold reaches the main service too, as a fallback, and nothing is trimmed or normalised on the way: a blank name such as `'   '` is a name like any other, it is simply never found.
- `arguments` <sub>optional</sub>
  - : Values forwarded to the service. For a nested manifest, the first of them is read as the name of the inner service, and so on. Asked for by name, the main service receives only the arguments that follow the name; reached as the fallback, it receives the whole argument list, the unknown name first.

#### Return value

Whatever the resolved service yields, see [Service kinds](#service-kinds).

#### Exceptions

- `TypeError`
  - : Thrown if `name` is given but is not a string: `Couldn't process request at app: service name must be a string. Provided is of type number`.
- `TypeError`
  - : Thrown if [`spawn()`](#appprototypespawn--options-) does not return an `App`: `Couldn't process request at app/inner: spawn must return an App`.
- `TypeError`
  - : Thrown if [`spawn()`](#appprototypespawn--options-) returns an `App` wrapping another manifest: `Couldn't process request at app/inner: spawn must return an App wrapping the manifest it was given`.
- `TypeError`
  - : Thrown if [`spawn()`](#appprototypespawn--options-) returns an `App` belonging to another tree: `Couldn't process request at app/inner: spawn must return an App rooted in the tree it was spawned for`.
- `ReferenceError`
  - : Thrown if a named service is missing and the manifest has no main service: `App at app/math provides no service named "div"`.
- `ReferenceError`
  - : Thrown if the main service is requested — no name, `undefined`, or an empty string — and the manifest has none: `App at app provides no main service`.

### `App.prototype.name`

A read-only getter returning the name the app was built with, the first segment of every path it produces. It is the very name carried by the engine function, exposed so callers, and subclasses, never have to reach into the engine to read it.

A subapp answers the name it was spawned with: the name of the service holding its manifest, or the name of the app holding it for a nameless branch such as the main service.

```js
import App from '@faddymichel/app';

const app = new App ( { name: 'demo', manifest: { $ping: () => 'pong' } } );

console .log ( 'name of the app:', app .name );                                    // 'demo'
console .log ( 'is it the name of the engine?', app .name === app .$ .name );      // true
console .log ( 'default name of an app:', new App ( { manifest: {} } ) .name );    // 'app'
```

### `App.prototype.root`

A read-only getter returning the app at the root of the tree this app belongs to. An app that started its own tree answers itself, a subapp answers the app the tree was built from.

```js
import App from '@faddymichel/app';

const app = new App ( { name: 'app', manifest: { $inner: { $ping: () => 'pong' } } } );

console .log ( 'is an app that started its own tree its own root?', app .root === app );   // true
```

## Instance methods

### `App.prototype.spawn ( options )`

Creates the app wrapping a nested manifest. The engine calls it lazily, the first time a nested manifest is reached, and caches the result so a given manifest object always maps to the same subapp.

A subapp is named after the service holding it: the manifest held by `$inner` of `app` becomes the app named `inner`, as `subapp .name` tells. That name only shows when the subapp is kept aside and used on its own, since paths are walked from the root: reached through its parent, a service inside it still reports `app/inner`. A nested manifest reached as the main service adds no segment to the path and takes the name of the app holding it, whose path it shares. Since a manifest is spawned once for the whole tree, the name it gets is the one of the branch that reached it first.

The options object also carries the `root` of the tree, so a subapp is built into the tree instead of being retrofitted into it: it borrows the cache of that root rather than starting one of its own. The default implementation builds the subapp with the very class of the app spawning it:

```js
spawn ( options ) { return new this .constructor ( options ) };
```

so a subclass whose constructor keeps the `{ name, manifest, root }` signature — the common case — inherits its whole tree for free, and no subapp degrades to a plain `App` because an override was forgotten. Override it in subclasses whose constructor has another signature, forwarding the options it receives along with whatever else that constructor needs.

The app that starts a tree owns the cache and registers itself in it, so a manifest that is both the root one of a tree and a nested one inside it resolves back to the very app built on it: a cycle such as `a → b → a` loops back to the root app instead of spawning a second one for `a`. Every other entry is filled by `spawn()` alone.

Whatever it returns is checked before being cached: it must be an `App`, it must wrap the manifest it was given, and it must be rooted in the tree it was spawned for. The three refusals are located by the path that reached the manifest, so the message names the branch to fix. An override handing back the app of another manifest would otherwise poison the shared cache for the whole life of the tree, and one handing back an app of another tree would hide duplicate state behind a shared manifest; the app itself is never read or altered to find out which manifest it wraps — it is asked.

```js
import App from '@faddymichel/app';

class LoggedApp extends App {

	#logger;

	constructor ( { name, manifest, root, logger } ) {

		super ( { name, manifest, root } );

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
  - : An options object holding the `name` of the subapp — the name of the service holding it, such as `'inner'`, or the name of the app itself for a nameless branch such as the main service —, the nested `manifest` itself, and the `root` of the tree the subapp joins, ready to be passed to a constructor.

#### Return value

An `App` instance wrapping the `manifest` it was given and rooted in the tree it was spawned for. Returning anything else, an app built on another manifest, or an app belonging to another tree, makes the engine throw a `TypeError` naming the path of the request.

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

A function is called with the manifest as `this`, the [context](#the-service-context) as first argument, and the remaining arguments after it. There is one rule and no heuristic: a function service is always called, never constructed.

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

A class handed over as a service is therefore called too, and throws exactly as any class does when called without `new`. To expose one, wrap it in a plain function that constructs it:

```js
import App from '@faddymichel/app';

class Counter {

	constructor ( { path }, start = 0 ) {

		this .path = path;
		this .value = start;

	};

	increment () { return ++ this .value };

};

const app = new App ( { name: 'app', manifest: { $counter: ( ... argv ) => new Counter ( ... argv ) } } );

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

A manifest may reference itself, in which case no new app is created: the reference resolves back to the very app built on it.

```js
import App from '@faddymichel/app';

const manifest = { $ping: () => 'pong' };

manifest .$self = manifest;

const app = new App ( { name: 'app', manifest } );

console .log ( 'ping service reached through the self references:', app .$ ( 'self', 'self', 'ping' ) ); // 'pong'
```

### Asynchronous services

The engine is synchronous from end to end: it never awaits anything. An `async` function service, or one returning a promise, hands that promise back untouched, so the caller awaits it, or not, as it sees fit, and a rejection propagates as any rejection does. Resolution itself never waits either: a nested name is walked while the promise of an outer service is still pending.

A promise is an object, so one stored directly as a service value is read as a nested manifest rather than handed back; expose it through a function instead.

```js
import App from '@faddymichel/app';

const app = new App ( {

	name: 'app',

	manifest: {

		async $fetch ( context, id ) { return { id } },

		$ready: () => Promise .resolve ( 'ready' )

	}

} );

console .log ( 'does the fetch service answer a promise?', app .$ ( 'fetch', 1 ) instanceof Promise ); // true
console .log ( 'awaited fetch service:', await app .$ ( 'fetch', 1 ) );                                // { id: 1 }
console .log ( 'awaited ready service:', await app .$ ( 'ready' ) );                                   // 'ready'
```

### Missing services and the main service

A service whose value is `undefined` or `null` is treated as missing, and so is a name the manifest does not hold at all. When the manifest has a property named `$` — the main service — the request falls back to it instead of throwing, which makes it a natural router. The manifest is walked once per request: the value of `$` the engine reads to decide is the very value it dispatches, so a main service defined as a getter is read exactly once.

`null` is therefore a value no service can yield: it says missing, exactly like `undefined`, so a request answered with it falls back to the main service or throws. A service meant to answer “nothing” answers something else — `false`, an empty string, an empty object, or a symbol of its own.

The main service is reached two ways, and it is not handed the same arguments in both:

- **asked for by name** — `app .$ ()`, `app .$ ( undefined )` or `app .$ ( '' )` — it receives only the arguments that follow the name, exactly like any other service;
- **caught as the fallback**, because the requested name is missing, it receives the whole original argument list, the unknown name first, so it can route on it.

It is told which of the two happened: its [context](#the-service-context) carries `fallback`, `true` only when it catches a request for a missing name, so it never has to guess whether its first argument is a name it was asked to catch or a plain argument it was handed.

Names are never trimmed nor normalised: a blank name such as `'   '` is a name like any other, it is simply never found, so it reaches the main service through the fallback and arrives as its first argument.

```js
import App from '@faddymichel/app';

const app = new App ( {

	name: 'app',

	manifest: {

		$ ( { fallback }, ... argv ) { return { fallback, argv } },

		$ping: () => 'pong'

	}

} );

console .log ( 'ping service:', app .$ ( 'ping' ) );                                      // 'pong'
console .log ( 'main service asked for by name:', app .$ ( '', 1, 2 ) );                  // { fallback: false, argv: [ 1, 2 ] }
console .log ( 'main service without a name:', app .$ () );                               // { fallback: false, argv: [] }
console .log ( 'main service caught as the fallback:', app .$ ( 'pong', 1 ) );            // { fallback: true, argv: [ 'pong', 1 ] }
console .log ( 'a blank name is a name, never found:', app .$ ( '   ' ) );                // { fallback: true, argv: [ '   ' ] }
```

Without a main service, the engine throws, with a message that tells a missing named service from a missing main one.

```js
import App from '@faddymichel/app';

const app = new App ( { name: 'app', manifest: { $math: { $add: ( c, a, b ) => a + b } } } );

try { app .$ ( 'math', 'div', 6, 3 ) } catch ( { message } ) { console .log ( 'error message for a missing named service:', message ) };
// 'App at app/math provides no service named "div"'

try { app .$ () } catch ( { message } ) { console .log ( 'error message for a missing main service:', message ) };
// 'App at app provides no main service'
```

### The main service as a router

The main service may itself be a **nested manifest**, which turns the fallback into routing: the whole original argument list is handed to the inner app, so the name that was not found becomes the name of a service inside it, and the arguments that followed it follow it still. Asked for by name, the same manifest is simply walked into, so `app .$ ( '', 'list', 1 )` reaches the `list` service of the inner manifest, and `app .$ ()` asks that inner manifest for *its* own main service.

Such a manifest is a nameless branch: it adds no segment to the path, so services inside it report the path of the parent, and the subapp wrapping it takes the name of the app holding it. Resolution starts over inside it, so `fallback` is computed afresh there: a main service of the inner manifest is told it caught the name, whichever way the inner manifest itself was reached.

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
console .log ( 'list service of the main manifest:', app .$ ( 'list', 1 ) );              // [ 'list', 1 ]
console .log ( 'the same service asked for by the empty name:', app .$ ( '', 'list', 1 ) ); // [ 'list', 1 ]
console .log ( 'main service of the main manifest:', app .$ ( 'nope' ) );                 // "unknown service 'nope' at [app]"
```

## The service context

Every function service receives a frozen context object as its first argument. Its `$` and `path` are built only when the service reads them, so a service that touches neither — the common case — costs one object and nothing else.

- `context.$`
  - : An engine bound to the manifest the service lives in, so sibling services are reached by their bare name. Its `name` is the current path, the app name at the root and `app/server` inside `server`, which makes stack traces readable. It is built on the first read and kept, so every later read answers the very same function, whenever it is read.
- `context.path`
  - : An array copy of the names walked to reach this service, starting with the app name, so `[ 'app' ]` at the root. A fresh copy is made on every read, so mutating it has no effect on the engine nor on a later read.
- `context.fallback`
  - : A boolean telling how the service was reached. It is `true` only for a main service catching a request for a name the manifest does not hold, in which case the first argument after the context is that name, and `false` everywhere else, including for a main service asked for by its own empty name.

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

## Exposing subapps and listing services

The engine resolves services and nothing else: it hands back no `App` — `app .$ ( 'math' )` resolves *through* the subapp, it never gives it — and it lists nothing. Both are left to the app, deliberately: what an app exposes of itself is a decision of the app, not of the engine. A manifest that wants to hand a branch over, or to tell what it provides, says so with a service of its own; one that would rather keep its shape to itself simply provides none, and nothing leaks.

### Handing a branch over

The context of a function service carries the engine of the app that service lives in, so the shortest way for a branch to be handed over is to hand over its own engine:

```js
import App from '@faddymichel/app';

const app = new App ( {

	name: 'app',

	manifest: {

		$math: {

			$engine: ( { $ } ) => $,

			$add: ( context, a, b ) => a + b

		}

	}

} );

const math = app .$ ( 'math', 'engine' );

console .log ( 'name of the branch engine:', math .name );                   // 'app/math'
console .log ( 'add service called on the branch:', math ( 'add', 2, 3 ) );  // 5
```

To hand over the `App` itself, override [`spawn()`](#appprototypespawn--options-) and keep the subapps worth exposing. A branch is spawned the first time it is reached, so it enters the register as soon as a request walks into it:

```js
import App from '@faddymichel/app';

class OpenApp extends App {

	#branches = new Map;

	spawn ( options ) {

		const subapp = super .spawn ( options );

		this .#branches .set ( options .name, subapp );

		return subapp;

	};

	at ( name ) { return this .#branches .get ( name ) };

};

const app = new OpenApp ( { name: 'app', manifest: { $math: { $add: ( c, a, b ) => a + b } } } );

console .log ( 'is the branch known before it is reached?', app .at ( 'math' ) !== undefined ); // false

app .$ ( 'math', 'add', 2, 3 );

const math = app .at ( 'math' );

console .log ( 'name of the branch app:', math .name );                      // 'math'
console .log ( 'is it rooted in the tree it came from?', math .root === app ); // true
console .log ( 'add service of the branch app:', math .$ ( 'add', 2, 3 ) );  // 5
```

A branch used on its own roots its paths at its own name, `math` instead of `app/math`, since a path is walked from wherever the request starts.

### Listing services

A manifest knows its own services, and a function service is called with the manifest as `this`, so listing them is a walk of the prototype chain. Only property names are read, never the properties themselves, so a service defined as a getter is not run by the listing, and the app stays free to hide whatever it does not want to advertise:

```js
import App from '@faddymichel/app';

const app = new App ( {

	name: 'app',

	manifest: {

		$version: '1.0.0',

		$ping: () => 'pong',

		$secret: () => 'hidden',

		$services () {

			const names = new Set;

			for ( let object = this; object && object !== Object .prototype; object = Object .getPrototypeOf ( object ) )
			for ( const key of Object .getOwnPropertyNames ( object ) )
			if ( key .startsWith ( '$' ) )
			names .add ( key .slice ( 1 ) );

			// the main service answers to the empty name, and some services are not for everyone

			names .delete ( '' );
			names .delete ( 'secret' );

			return [ ... names ] .sort ();

		}

	}

} );

console .log ( 'services of the app:', app .$ ( 'services' ) ); // [ 'ping', 'services', 'version' ]
```

The same walk, run inside a branch, lists that branch; combined with a service handing the branch over, it is all a router, a CLI, or a help command needs.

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
- A function service is always called, never constructed: a class exposed as a service throws as it would when called without `new`, so wrap it in a plain function calling `new`.
- Subapps are cached per manifest object in a `WeakMap` owned by the app at the root of the tree and shared by every app of it, carried from app to app through the `root` option, so a manifest reached from any branch of a tree always resolves to one single app, cycles included, and unreachable manifests stay collectable.
- The app that starts a tree registers its own manifest in that cache, so a manifest that is both the root one and a nested one resolves back to the app built on it; every other entry is filled lazily, by `spawn()` alone.
- A subapp enters that cache only once it is checked: `spawn()` must return an `App`, that app must wrap the manifest it was given, and it must be rooted in the tree it was spawned for; each refusal names the path of the request.
- `spawn()` defaults to `new this .constructor ( options )`, so a subclass keeping the `{ name, manifest, root }` signature needs no override; a subclass with another signature must override it and forward `root` to `super`, otherwise its subapps start a tree of their own and the engine refuses them.
- A subapp is named after the service holding it, `inner` for the manifest held by `$inner` of `app`, while every path stays rooted at the app name; a nameless branch, such as the main service, names its subapp after the app holding it.
- The name of an app is a non-empty string, or the default one: anything else throws `name must be a non-empty string`.
- That name is exposed by `app .name`, the very name carried by the engine function, so neither a caller nor a subclass has to reach into `app .$ .name` to read it.
- A missing name is read as the empty name, so `app .$ ()`, `app .$ ( undefined )` and `app .$ ( '' )` are the very same request.
- A missing name is routed to the main service with the value the engine already read, so a manifest is walked once per request and a `$` defined as a getter is read exactly once.
- `null` is not a value a service can yield: it says missing, exactly like `undefined`, so a service with nothing to answer answers `false`, an empty string, or a symbol of its own.
- The engine never awaits: a promise answered by a function service passes through untouched, and a promise held directly as a service value is read as a nested manifest, so expose it through a function.
- Asked for by name, the main service receives only the arguments that follow the name; caught as the fallback, it receives the whole argument list, the unknown name first.
- A function service is told how it was reached: `context .fallback` is `true` only for a main service catching a request for a missing name, so a router tells a name it caught from a first argument it was handed instead of guessing.
- The context is frozen, and its `$` and `path` are built only when they are read: `$` on the first read and kept afterwards, `path` copied afresh on every read, so a service reading neither pays for one object alone.
- Names are never trimmed nor normalised: a blank name such as `'   '` is simply a name that is not found, so it reaches the main service as a fallback instead of being read as the empty name.
- A main service that is a nested manifest routes the whole argument list into it, so an unknown name becomes the name of a service inside it; such a nameless branch adds no segment to the path.
- The engine hands back no `App` and lists no service: exposing a branch, or telling what an app provides, is left to the app itself, see [Exposing subapps and listing services](#exposing-subapps-and-listing-services).
- Error messages locate the app by its path, rooted at the app name: `app` at the root and `app/math` one level in.
- A non-string name other than `undefined` throws: `Couldn't process request at app: service name must be a string. Provided is of type number`.

## Tests

```sh
npm test
```

## License

The Unlicense.
