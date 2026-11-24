# App

A tiny engine that turns a plain object into an app of nested services, dispatched by name.

```js
import App from '@faddymichel/app';

const app = new App ( {

	name: 'demo',

	manifest: {

		$name: 'demo',

		$greet ( { $ }, who = 'world' ) { return `Hello ${ who }, from ${ $ ( 'name' ) }` }

	}

} );

app .$ ( 'name' );            // 'demo'
app .$ ( 'greet' );           // 'Hello world, from demo'
app .$ ( 'greet', 'Faddy' );  // 'Hello Faddy, from demo'
```

A **manifest** is any non-null, non-function object. Every property of it whose name starts with `$`, own or inherited, is a **service**. An `App` wraps a manifest, carries a **name** that roots every service path, and exposes one callable entry point, `app .$`, which resolves a name against the manifest, walks into nested manifests, and calls function services with a frozen context.

## Installation

```sh
npm install @faddymichel/app
```

ESM only, Node.js 18 or later.

## Is this for you?

The whole library is one move: a name, resolved at runtime, against an object.

That is worth something when the name is data — a router, a CLI, a plugin host, a message dispatcher — where the caller only knows the name when it runs. There, the fallback main service, the per-branch engine and the shared subapp cache earn their keep.

It is worth nothing for ordinary application wiring. `services .math .add ( 2, 3 )` is checked by the type system, jumps to its definition, and costs nothing at runtime; `app .$ ( 'math', 'add', 2, 3 )` is a string that can only fail once it runs.

## Constructor

### `new App ( { name, manifest, root } )`

- `name` <sub>optional</sub>
  - : A non-empty string, `'app'` by default. It names the engine function and is the first segment of every path the app produces.
- `manifest`
  - : An object of any class holding the services. Lookup walks the prototype chain, so class instances and objects made with `Object .create ()` work as manifests.
- `root` <sub>optional</sub>
  - : The `App` at the root of the tree this app joins, whose cache — a `WeakMap` mapping each manifest to the app wrapping it — every app of the tree shares. Left out, the app starts a tree: it becomes its own root, owns a fresh cache, and registers itself in it, so a cycle leading back to its manifest resolves back to it instead of spawning a second app.

In practice only `name` and `manifest` are given; `root` is filled by the engine when it spawns a subapp.

It throws a `TypeError` when the options object is missing or `null`, when `name` is given and is not a non-empty string (`name must be a non-empty string`), when `manifest` is missing, `null`, a function or a primitive (`manifest must be a non-function object of any class`), or when `root` is given and is not an `App` (`root must be an App`).

## Instance properties

### `App.prototype.$`

The engine: a bound function, named after the app, that resolves services. The same function object is returned on every read, so it can be destructured and passed around.

```js
const { $ } = app;

$ ( 'greet' );      // 'Hello world, from demo'
$ === app .$;       // true
$ .name;            // 'demo'
```

Treat `$` as final: the engine reaches a subapp through this getter but builds a service context from its own internal engine, so overriding it in a subclass gives inconsistent dispatch.

#### Syntax

```js
app .$ ()
app .$ ( name )
app .$ ( name, ... arguments )
```

- `name` <sub>optional</sub>
  - : The name of the service, without its leading `$`. Omitted, `undefined` or `''` all mean the **main service**, the property named `$`. A name the manifest does not hold reaches the main service too, as a fallback. Nothing is trimmed or normalised.
- `arguments` <sub>optional</sub>
  - : Values forwarded to the service. For a nested manifest, the first of them is read as the name of a service inside it, and so on.

It returns whatever the resolved service yields, and throws:

- `TypeError` — `name` is given and is not a string: `Couldn't process request at app: service name must be a string. Provided is of type number`.
- `TypeError` — `spawn ()` returned something that is not an `App`, an `App` wrapping another manifest, or an `App` rooted in another tree; each message names the path of the request.
- `ReferenceError` — the named service is missing and the manifest has no main service: `App at app/math provides no service named "div"`.
- `ReferenceError` — the main service was requested and the manifest has none: `App at app provides no main service`.

### `App.prototype.name`

The name the app was built with, the very name carried by the engine function. A subapp answers the name it was spawned with.

### `App.prototype.root`

The app at the root of the tree this app belongs to. An app that started its own tree answers itself.

## Instance methods

### `App.prototype.spawn ( options )`

Builds the app wrapping a nested manifest. The engine calls it lazily, the first time a nested manifest is reached, and caches the result, so one manifest object always maps to one subapp for the whole life of the tree.

It receives `{ name, manifest, root }`: the name of the service holding the manifest — or the name of the app holding it, for a nameless branch such as the main service — the nested manifest, and the root of the tree the subapp joins. The default implementation is:

```js
spawn ( options ) { return new this .constructor ( options ) };
```

so a subclass keeping the `{ name, manifest, root }` signature inherits its whole tree for free. A subclass with another signature must override it, forward `root`, and return an app built on the manifest it was given:

```js
class LoggedApp extends App {

	#logger;

	constructor ( { name, manifest, root, logger } ) {

		super ( { name, manifest, root } );

		this .#logger = logger;

	};

	spawn ( options ) { return new LoggedApp ( { ... options, logger: this .#logger } ) };

};
```

Whatever it returns is checked before it is cached: it must be an `App`, it must wrap the manifest it was given, and it must be rooted in the tree it was spawned for. An override breaking any of the three poisons a cache shared by the whole tree, so the engine refuses it and names the path that produced it.

## Service kinds

The engine reads `'$' + name` on the manifest and branches on the type of that value.

### Primitives

Booleans, numbers, bigints, strings and symbols are returned as they are.

```js
const app = new App ( { manifest: { $version: '1.0.0', $port: 8080 } } );

app .$ ( 'version' );   // '1.0.0'
app .$ ( 'port' );      // 8080
```

### Functions

A function is called — never constructed — with the manifest as `this`, the context as first argument, and the rest of the arguments after it.

```js
const app = new App ( { manifest: { $sum: ( context, ... numbers ) => numbers .reduce ( ( a, b ) => a + b, 0 ) } } );

app .$ ( 'sum', 1, 2, 3 );   // 6
```

A class handed over as a service is therefore called without `new`, and throws as any class does. Wrap it:

```js
{ $counter: ( ... argv ) => new Counter ( ... argv ) }
```

Functions are never walked into as manifests, even when they carry `$…` properties.

### Objects

Any non-null object is the manifest of an inner subapp; the next argument is read as the name of a service inside it, as deep as needed.

```js
const app = new App ( {

	manifest: {

		$math: {

			$add: ( context, a, b ) => a + b,

			$vector: { $length: ( context, x, y ) => Math .hypot ( x, y ) }

		}

	}

} );

app .$ ( 'math', 'add', 2, 3 );                 // 5
app .$ ( 'math', 'vector', 'length', 3, 4 );    // 5
```

Asking for a branch alone does not give the branch: `app .$ ( 'math' )` walks into it and asks it for *its* main service, so it throws `App at app/math provides no main service` when it has none.

### Asynchronous services

The engine never awaits. An `async` service, or one returning a promise, hands that promise back untouched. A promise stored *directly* as a service value is an object, so it is walked as a manifest instead — expose it through a function.

### Missing services and the main service

A service **value** that is `undefined` or `null` counts as missing, and so does a name the manifest does not hold. When the manifest has a `$` property — the main service — the request falls back to it instead of throwing, which is what makes it a router. The manifest is walked once per request: the value of `$` the engine reads to decide is the one it dispatches, so a main service defined as a getter runs exactly once.

This is about the stored value, not about what a service answers: a function service returning `null` returns `null` to its caller, untouched.

The main service is reached two ways, with different arguments:

- **asked for by name** — `app .$ ()`, `app .$ ( undefined )`, `app .$ ( '' )` — it receives only the arguments following the name, like any other service;
- **caught as the fallback**, because the name is missing, it receives the whole argument list, the unknown name first.

Its context tells it which happened, through `fallback`.

```js
const app = new App ( {

	manifest: {

		$ ( { fallback }, ... argv ) { return { fallback, argv } },

		$ping: () => 'pong'

	}

} );

app .$ ( 'ping' );        // 'pong'
app .$ ( '', 1, 2 );      // { fallback: false, argv: [ 1, 2 ] }
app .$ ( 'pong', 1 );     // { fallback: true, argv: [ 'pong', 1 ] }
app .$ ( '   ' );         // { fallback: true, argv: [ '   ' ] }
```

The main service may itself be a nested manifest, which turns the fallback into routing: the whole argument list goes into it, so the name that was not found becomes the name of a service inside it. Such a nameless branch adds no segment to the path and takes the name of the app holding it.

```js
const app = new App ( {

	manifest: {

		$: {

			$list: ( context, ... argv ) => [ 'list', ... argv ],

			$ ( { path }, name ) { return `unknown service '${ name }' at [${ path }]` }

		},

		$ping: () => 'pong'

	}

} );

app .$ ( 'list', 1 );       // [ 'list', 1 ]
app .$ ( '', 'list', 1 );   // [ 'list', 1 ]
app .$ ( 'nope' );          // "unknown service 'nope' at [app]"
```

## The service context

Every function service receives a frozen context as its first argument.

- `context .$`
  - : An engine bound to the manifest the service lives in, so siblings are reached by their bare name. Its `name` is the current path, `app` at the root and `app/server` inside `server`, which keeps stack traces readable. Built on the first read and kept.
- `context .path`
  - : A fresh array copy of the names walked to reach this service, starting with the app name. Mutating it changes nothing.
- `context .fallback`
  - : `true` only for a main service catching a request for a missing name — in which case the first argument after the context is that name — and `false` everywhere else, including for a main service asked for by its own empty name.

```js
const app = new App ( {

	manifest: {

		$server: {

			$url ( { $, path } ) { return `http://${ $ ( 'host' ) }:${ $ ( 'port' ) } (${ path })` },

			$host: 'localhost',
			$port: 8080

		}

	}

} );

app .$ ( 'server', 'url' );   // 'http://localhost:8080 (app,server)'
```

`$` and `path` are prototype getters while `fallback` is an own property, so `{ ... context }` keeps only `fallback`: destructure the context, do not spread it.

The path itself is private to the engine and cannot be forged: only the internal path object is recognised as such, any other first argument is read as a service name.

## Exposing branches and listing services

The engine resolves services and nothing else: it hands back no `App` and lists nothing. Both are up to the manifest.

The shortest way to hand a branch over is to hand over its engine, taken from a context:

```js
const app = new App ( {

	manifest: { $math: { $engine: ( { $ } ) => $, $add: ( context, a, b ) => a + b } }

} );

const math = app .$ ( 'math', 'engine' );

math .name;              // 'app/math'
math ( 'add', 2, 3 );    // 5
```

To hand over the `App` itself, override `spawn ()` and keep the subapps worth exposing:

```js
class OpenApp extends App {

	#branches = new Map;

	spawn ( options ) {

		const subapp = super .spawn ( options );

		this .#branches .set ( options .name, subapp );

		return subapp;

	};

	at ( name ) { return this .#branches .get ( name ) };

};
```

A branch is spawned the first time a request walks into it, not before, and used on its own it roots its paths at its own name, `math` instead of `app/math`.

Listing is the same idea: a function service is called with the manifest as `this`, so it can walk the prototype chain for `$…` names and return whatever subset it wants to advertise. Note that this needs a `function` service, not an arrow one — arrow functions get no `this`:

```js
{

	$services () {

		const names = new Set;

		for ( let object = this; object && object !== Object .prototype; object = Object .getPrototypeOf ( object ) )
		for ( const key of Object .getOwnPropertyNames ( object ) )
		if ( key .startsWith ( '$' ) )
		names .add ( key .slice ( 1 ) );

		names .delete ( '' );

		return [ ... names ] .sort ();

	}

}
```

Only names are read, never the values, so a service defined as a getter is not run by the listing.

## Gotchas

- A service **value** of `undefined` or `null` is missing; a function service *returning* `null` returns `null`.
- There is no existence check: ask and catch, or give the manifest a main service.
- Missing services throw a plain `ReferenceError`, told apart only by their message.
- Asking for a branch asks that branch for its main service, so a branch without one throws.
- A promise held directly as a service value is walked as a manifest; expose it through a function.
- Function services are called with the manifest as `this`, so any one of them can hand its whole branch to its caller. That is the mechanism behind listing; it is also the reason encapsulation here only holds against outside callers.
- Names are not validated: a service named `a/b` makes an ambiguous path in error messages.
- Names are not trimmed either: `'   '` is a name like any other, simply never found.
- A manifest shared by two branches is spawned once and keeps the name of whichever branch reached it first, so `subapp .name` follows call order.
- Lookup walks the prototype chain, so a manifest inherits services from its class or its prototype.
- A class exposed as a service is called without `new` and throws; wrap it.
- The engine is synchronous from end to end.
- `$` is final in practice: do not override it in a subclass.

## Tests

```sh
npm test
```

## License

The Unlicense.
