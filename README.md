# App

> Tiny engine that turns a manifest object into an app of nested services.

`App` takes one plain object — a **manifest** — and gives you back one function — `app .$` — able to reach every service of that manifest, at any depth, with one call.

No decorators, no registration, no container. A manifest is just an object, and every property of it whose name starts with `$` is a service.

---

## Installation

```sh
npm install @faddymichel/app
```

ESM only, Node 18 or newer.

```js
import App from '@faddymichel/app';
```

---

## Quick start

```js
import App from '@faddymichel/app';

const app = new App ( {

	$version: '1.0.0',

	$greet ( context, name ) { return `Hello, ${ name }!` }

} );

app .$ ( 'version' );        // '1.0.0'
app .$ ( 'greet', 'World' ); // 'Hello, World!'
```

The first argument of `app .$` is always the **service name** (without its `$` prefix). Everything after it is forwarded to the service.

---

## The manifest

A manifest is any non-null, non-function object, of any class:

```js
new App ( { $now: () => Date .now () } );          // object literal
new App ( new Settings );                           // class instance
new App ( Object .create ( defaults ) );            // object with a prototype
```

Anything else throws:

```js
new App ( null );            // TypeError: manifest must be a non-function object of any class
new App ( () => {} );        // TypeError
```

Inherited properties count as services too, so a manifest can extend another one:

```js
const base = { $ping: () => 'pong' };
const app = new App ( Object .create ( base, { $version: { value: '2.0.0' } } ) );

app .$ ( 'ping' );    // 'pong'
app .$ ( 'version' ); // '2.0.0'
```

---

## Kinds of services

What a service *is* decides what calling it does.

| Value of `$name`           | What `app .$ ( 'name', ... )` does            |
| -------------------------- | --------------------------------------------- |
| primitive                  | returns it as is                              |
| plain function             | calls it with a context, returns its result   |
| class                      | constructs it with a context, returns the instance |
| object                     | treats it as a sub-manifest and keeps reading the arguments inside it |
| `undefined` or `null`      | falls back to the default service, or throws  |

### Primitive services

Strings, numbers, bigints, booleans and symbols are returned untouched — handy for configuration.

```js
const app = new App ( {

	$port: 8080,
	$debug: false

} );

app .$ ( 'port' ); // 8080
```

### Function services

A function service is called with a **context** as its first argument, followed by the rest of your arguments. Inside it, `this` is the manifest.

```js
const app = new App ( {

	$taxRate: 0.2,

	$total ( context, price ) { return price * ( 1 + this .$taxRate ) }

} );

app .$ ( 'total', 100 ); // 120
```

Arrow functions work the same, they just have no `this`:

```js
$add: ( context, a, b ) => a + b
```

### Class services

A class is detected by its non-writable `prototype` and is therefore constructed, never called:

```js
const app = new App ( {

	$Counter: class Counter {

		constructor ( context, start = 0 ) { this .value = start }

		increment () { return ++ this .value }

	}

} );

const counter = app .$ ( 'Counter', 10 );

counter .increment (); // 11
```

### Sub-manifest services

An object service is a manifest of its own. The engine simply keeps reading your arguments one level deeper:

```js
const app = new App ( {

	$math: {

		$pi: Math .PI,
		$add: ( context, a, b ) => a + b,

		$vector: {

			$length: ( context, x, y ) => Math .hypot ( x, y )

		}

	}

} );

app .$ ( 'math', 'pi' );                    // 3.141592653589793
app .$ ( 'math', 'add', 2, 3 );             // 5
app .$ ( 'math', 'vector', 'length', 3, 4 ); // 5
```

Each sub-manifest becomes its own `App`, created once and cached, so a stateful sub-app keeps its state between calls:

```js
const app = new App ( { $store: { $items: [] } } );

app .$ ( 'store', 'items' ) === app .$ ( 'store', 'items' ); // true
```

A manifest may even point at itself, the engine will reuse the same app instead of looping:

```js
const manifest = { $hi: () => 'hi' };

manifest .$self = manifest;

new App ( manifest ) .$ ( 'self', 'self', 'hi' ); // 'hi'
```

---

## The context

Every function or class service receives a frozen context as its first argument:

```js
{
	$,    // the engine, bound to the place this service lives in
	path  // array of names leading to that place, eg [ 'math', 'vector' ]
}
```

Use `context .$` to call neighbours without knowing where you are:

```js
const app = new App ( {

	$name: 'Ada',

	$greet ( { $ } ) { return `Hello, ${ $ ( 'name' ) }!` },

	$shop: {

		$items: [ 'tea', 'cake' ],

		$count ( { $ } ) { return $ ( 'items' ) .length },

		$where ( { path } ) { return path .join ( '/' ) }

	}

} );

app .$ ( 'greet' );          // 'Hello, Ada!'
app .$ ( 'shop', 'count' );  // 2
app .$ ( 'shop', 'where' );  // 'shop'
```

`context .$` resolves names inside the manifest the service belongs to, so moving a whole sub-manifest somewhere else breaks nothing.

---

## The default service

The service named `''`, written `$`, is the default one. It answers a call with no name:

```js
const app = new App ( { $: () => 'home' } );

app .$ (); // 'home'
```

It is also the catch-all: when a name matches nothing, the default service is called with the **whole** original argument list, so it is free to decide what to do — a router, a fallback, a 404.

```js
const app = new App ( {

	$ ( context, name = '', ... rest ) { return `unknown service '${ name }'` },

	$ping: () => 'pong'

} );

app .$ ( 'ping' );          // 'pong'
app .$ ( 'pong', 1, 2 );    // "unknown service 'pong'"
```

Without a default service, a missing name throws:

```js
new App ( {} ) .$ ( 'nope' );
// ReferenceError: Service 'nope' at [App: .] is missing
```

The bracketed part is the path where the lookup failed, for example `[App: . math vector]`.

---

## Extending App

Sub-manifests are created through `spawn`. Override it so your own subclass, with your own constructor signature, is used all the way down:

```js
class LoggedApp extends App {

	#logger;

	constructor ( manifest, logger = console ) {

		super ( manifest );

		this .#logger = logger;

	}

	spawn ( manifest ) { return new LoggedApp ( manifest, this .#logger ) }

}
```

`spawn` must return an `App`, otherwise a `TypeError` is thrown.

---

## API

### `new App ( manifest )`

Creates an app over `manifest`. Throws a `TypeError` if `manifest` is not a non-null, non-function object.

### `app .$`

A bound function named `app`. Safe to detach and pass around:

```js
const { $ } = app;

$ ( 'greet', 'World' );
```

### `app .$ ( name, ... args )`

Resolves `name` — trimmed, prefixed with `$` — inside the manifest and returns the result described above. `undefined` or no argument at all means the default service.

The name must be a string:

```js
app .$ ( 42 );
// TypeError: service name must be a string. Provided is of type number
```

The same applies one level deeper, `app .$ ( 'math', 2 )` throws because `2` is read as a service name inside `math`.

### `app .spawn ( manifest )`

Returns `new App ( manifest )`. Override it in subclasses, never call it yourself.

---

## Errors

| Error                                                | When                                            |
| ---------------------------------------------------- | ----------------------------------------------- |
| `TypeError: manifest must be a non-function object…` | bad argument to the constructor                 |
| `TypeError: service name must be a string…`          | a name in the call is not a string              |
| `TypeError: spawn must return an App`                | an override of `spawn` returned something else  |
| `ReferenceError: Service 'x' at [App: . …] is missing` | no match and no default service               |

---

## License

[Unlicense](https://unlicense.org)
