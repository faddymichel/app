# App

The **`App`** class turns a plain object — a *manifest* — into a single callable **engine** that resolves and runs *services* by name, including nested sub‑apps.

```js
import App from './index.js';

const $ = new App ( {

$greet: ( context, name ) => `Hello, ${ name }!`

} ) .engine;

$ ( 'greet', 'World' ); // "Hello, World!"
```

## Constructor

### `new App ( manifest )`

Creates a new `App` bound to a manifest.

#### Parameters

* `manifest`

  A non‑`null`, non‑function object of any class. Every property whose name starts with `$` is a service provided by this app. Both own and inherited properties are looked up, so a class instance is a valid manifest.

#### Exceptions

* `TypeError`

  Thrown if `manifest` is `null`, a function, or any non‑object value.

```js
new App ( null );            // TypeError
new App ( () => {} );        // TypeError
new App ( { $a: 1 } );       // ok
new App ( new MyManifest );  // ok
```

## Instance properties

### `App.prototype.engine`

Read‑only. A function permanently bound to the instance, so it can be detached and passed around freely.

```js
const { engine } = new App ( manifest );
const $ = new App ( manifest ) .engine;
```

#### Syntax

```js
engine ()
engine ( name )
engine ( name, ... arguments )
```

#### Parameters

* `name` <sub>optional</sub>

  The name of the service to resolve, without the leading `$`. Strings are trimmed. Omitting it, or passing `undefined`, is the same as passing `''`, which resolves the **main service** `$`.

* `arguments` <sub>optional</sub>

  Values forwarded to the resolved service, after its `context`.

#### Return value

Whatever the resolved service returns, or the service value itself when it is a primitive.

#### Exceptions

* `TypeError` — `name` is neither a string nor `undefined`.
* `TypeError` — a class service could not be constructed.
* `TypeError` — [`spawn()`](#appprototypespawn-manifest-) returned something that is not an `App`.
* `ReferenceError` — the service is missing and the manifest has no main service `$`.

## Instance methods

### `App.prototype.spawn ( manifest )`

Creates the `App` used to serve a nested manifest. The default implementation returns `new App ( manifest )`.

Override it in a subclass so that nested manifests are served by that subclass, with the constructor signature of your choice.

```js
class MyApp extends App {

constructor ( manifest, options ) {

super ( manifest );

this .options = options;

};

spawn ( manifest ) { return new MyApp ( manifest, this .options ) };

};
```

The returned value must be an instance of `App`, otherwise a `TypeError` is thrown.

## Description

### Service lookup

A call such as `$ ( 'greet', 'World' )` looks up the property `$greet` on the manifest. The `$` prefix keeps services apart from any other property the manifest object may carry, and inherited properties are honoured, so manifests may be built with classes and prototype chains.

The empty name is the **main service**: `$ ()` and `$ ( '' )` both resolve the property `$`.

### Kinds of services

| Value of the property | Behaviour |
| --- | --- |
| `boolean`, `number`, `bigint`, `string`, `symbol` | returned as is |
| function or class | called or constructed with `( context, ... arguments )` |
| non‑`null` object | treated as the manifest of a nested sub‑app |
| `undefined` or `null` | treated as missing |
| absent | treated as missing |

#### Primitive services

```js
const $ = new App ( { $version: '1.0.0' } ) .engine;

$ ( 'version' ); // "1.0.0"
```

#### Function and class services

A function service is called with the manifest as its `this`; a class service is constructed. Because class detection is never fully reliable, both forms are attempted: a non‑writable `prototype` or a source text starting with `class` is constructed first, and a rejection of the form itself — and only of the form — falls back to the other one.

```js
class Counter {

constructor ( context, start = 0 ) { this .value = start };

};

const $ = new App ( {

$add: ( context, a, b ) => a + b,
$counter: Counter

} ) .engine;

$ ( 'add', 2, 3 );   // 5
$ ( 'counter', 10 ); // Counter { value: 10 }
```

If a service is detected as a class but cannot be constructed, a `TypeError` naming the full service path is thrown:

```
'math add' service cannot be constructed
```

Functions are **never** treated as sub‑manifests, even when they carry `$`‑prefixed properties.

#### Object services and sub‑apps

An object service is the manifest of an inner app. The remaining arguments are resolved against it, so names chain naturally:

```js
const $ = new App ( {

$math: {

$add: ( context, a, b ) => a + b,
$sub: ( context, a, b ) => a - b

}

} ) .engine;

$ ( 'math', 'add', 2, 3 ); // 5
$ ( 'math', 'sub', 5, 3 ); // 2
```

Sub‑apps are created through [`spawn()`](#appprototypespawn-manifest-) and cached in a `WeakMap` keyed by the sub‑manifest, so the same object always yields the same sub‑app. A manifest that refers to itself reuses the very same `App` instance, which makes cyclic and self‑recursive manifests safe.

### The context object

Every function or class service receives a frozen `context` as its first argument:

* `context.$`

  An engine already bound to the path of the manifest that owns the service. Calling it resolves **sibling** services, with no need to repeat the ancestor names.

* `context.path`

  A fresh array of the names traversed to reach the owning manifest.

```js
const $ = new App ( {

$math: {

$add: ( context, a, b ) => a + b,
$double: ( { $, path }, n ) => $ ( 'add', n, n )

}

} ) .engine;

$ ( 'math', 'double', 4 ); // 8
```

Paths are internal values that cannot be forged from the outside: callers only ever pass service names, and the path is copied on entry and exposed as a plain array copy, so no caller can mutate the one in use.

### Missing services and the main service

A service that is absent, `undefined` or `null` is missing. When the manifest provides a main service `$`, the call is handed over to it **with the full original arguments**, leaving it entirely free to decide what to do — routing, defaults, errors, lazy loading:

```js
const $ = new App ( {

$: ( context, ... argv ) => `unknown command: ${ argv .join ( ' ' ) }`

} ) .engine;

$ ( 'nope', 1, 2 ); // "unknown command: nope 1 2"
```

Without a main service, a `ReferenceError` naming the path of the app that failed to resolve is thrown:

```
'math' service is missing
```

### Argument validation

The service name must be a string, otherwise a `TypeError` is thrown:

```js
$ ( 42 ); // TypeError: service name must be a string. Provided is of type number
```

## Examples

### A small command line app

```js
import App from './index.js';

const $ = new App ( {

$: ( { $ }, ... argv ) => $ ( 'help' ),

$help: () => 'usage: app <command> [options]',

$db: {

$: ( { $ } ) => $ ( 'status' ),
$status: () => 'connected',
$query: ( context, sql ) => `running: ${ sql }`

}

} ) .engine;

$ ();                                    // "usage: app <command> [options]"
$ ( 'db' );                              // "connected"
$ ( 'db', 'query', 'SELECT 1' );         // "running: SELECT 1"
$ ( 'whatever' );                        // "usage: app <command> [options]"
```

### A manifest built from a class

```js
class Service {

$ping () { return 'pong' };

};

const $ = new App ( new Service ) .engine;

$ ( 'ping' ); // "pong"
```

## Author

Faddy Michel &lt;faddymichel@gmail.com&gt; ([github.com/faddymichel](https://github.com/faddymichel))

