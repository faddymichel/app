# App

The **`App`** class turns a plain object — a *manifest* — into a single callable function that resolves and runs *services* by name, including services that live in nested sub-manifests.

A manifest is any non-`null`, non-function object of any class. Every property whose name starts with `$` is a service: a primitive is returned as is, a function is invoked, and an object is treated as the manifest of an inner sub-app.

```js
import App from './index.js';

const app = new App ( {

$version: '1.0.0',

$greet ( context, who = 'world' ) { return `Hello, ${ who }!` },

$math: {

$add ( context, a, b ) { return a + b }

}

} );

const run = app .engine;

run ( 'version' );             // '1.0.0'
run ( 'greet', 'Ada' );        // 'Hello, Ada!'
run ( 'math', 'add', 2, 3 );   // 5
```

## Constructor

### `App()`

Creates a new `App` object around a manifest.

#### Syntax

```js
new App ( manifest )
```

`App()` can only be constructed with [`new`](https://developer.mozilla.org/docs/Web/JavaScript/Reference/Operators/new).

#### Parameters

* `manifest`

  A non-`null`, non-function object of any class holding the services of the app. Both own and inherited properties are looked up, so a manifest may be an instance of a class whose services are defined on its prototype.

#### Exceptions

* `TypeError`

  Thrown if `manifest` is `null`, a function, or a primitive.

## Instance properties

### `App.prototype.engine`

Read-only. Returns the callable entry point of the app: a bound function named `app` that resolves a service and returns its result.

The getter always returns the same function for a given `App` instance, and that function is already bound, so it can be detached from the instance and passed around freely.

#### Syntax

```js
app .engine ( name, ... rest )
app .engine ()
```

#### Parameters

* `name` <sub>optional</sub>

  The name of the service to run, without its `$` prefix. The string is trimmed before lookup. When omitted, or when it is `undefined`, it defaults to the empty string `''`, which resolves the main service `$`.

* `rest` <sub>optional</sub>

  Any further arguments, forwarded to the resolved service after its [context object](#the-context-object), or forwarded to the sub-app when the service is a sub-manifest.

#### Return value

The value of the resolved service: the primitive itself, the return value of a called function, the instance created from a class, or the result of resolving `rest` inside a sub-manifest.

#### Exceptions

* `TypeError`

  Thrown if `name` is neither a string nor `undefined`.

* `TypeError`

  Thrown if `spawn()` was overridden and did not return an `App`.

* `ReferenceError`

  Thrown if the service is missing — its value is `undefined` or `null` — and the manifest has no function main service `$` to fall back to.

## Instance methods

### `App.prototype.spawn()`

Creates the `App` that will wrap a sub-manifest. This is the extension point for subclasses: override it so that nested manifests are wrapped with your own constructor and its own signature.

#### Syntax

```js
app .spawn ( manifest )
```

#### Parameters

* `manifest`

  The sub-manifest found inside the parent manifest.

#### Return value

A new `App` instance. Returning anything else makes `engine` throw a `TypeError`.

## Description

### Service resolution

Resolution is driven by the first argument given to `engine`. The name is trimmed, prefixed with `$`, and looked up on the manifest — own properties and inherited ones alike. What happens next depends on the type of the value found.

| Value of `manifest [ '$' + name ]` | Behaviour |
| --- | --- |
| `boolean`, `number`, `bigint`, `string`, `symbol` | Returned as is. The remaining arguments are ignored. |
| function (plain) | Called as `service .call ( manifest, context, ... rest )`. |
| function (class) | Constructed as `new service ( context, ... rest )`. |
| object (non-`null`) | Treated as the manifest of a sub-app; the remaining arguments are resolved inside it. |
| `undefined` or `null` | Treated as missing: falls back to the main service `$`, otherwise throws. |

A class is told apart from a plain function by its `prototype` own property descriptor being non-writable, which is true of classes and false of ordinary functions. Arrow functions and methods, which have no `prototype` at all, are called, never constructed.

### The context object

Every function or class service receives a frozen context object as its first argument, followed by the remaining arguments of the call.

```js
{

$,      // callable bound to the manifest the service belongs to
path    // array of strings, the names traversed to reach that manifest

}
```

* `context .$` resolves sibling services of the same manifest, with the same signature as `engine`. Its `name` is the printable form of the current path, for example `App: . math`.
* `context .path` is a fresh copy, so mutating it has no effect on the app. Internally the path is a private type that cannot be forged by a caller, which is why passing an array as the first argument of `engine` is just a service name error, never a path injection.

```js
const app = new App ( {

$base: 10,

$scale ( { $, path }, value ) {

return value * $ ( 'base' ) + path .length;

}

} );

app .engine ( 'scale', 2 );   // 20
```

### Sub-manifests and caching

An object service is wrapped into a sub-app through `spawn()` and the result is cached in a `WeakMap` keyed by that object, so the same sub-manifest always yields the same `App`. A manifest that refers to itself resolves back to the very same app instead of spawning a new one, which makes recursive manifests safe.

When the call enters a sub-manifest, the name used to reach it is appended to the path, so services nested several levels deep know where they live.

```js
const app = new App ( {

$db: {

$users: {

$count ( { path } ) { return path .join ( '/' ) }

}

}

} );

app .engine ( 'db', 'users', 'count' );   // 'db/users'
```

### The main service

The service named `$` — reached with an empty name, or with no argument at all — is the main service of a manifest. It is also the fallback: when a requested service is missing and `$` is a function, the call is retried on `$` with the full original argument list, so the main service is free to decide what a missing name means.

```js
const app = new App ( {

$ ( context, name, ... rest ) { return `unknown service: ${ name }` },

$ping () { return 'pong' }

} );

app .engine ( 'ping' );      // 'pong'
app .engine ( 'nope' );      // 'unknown service: nope'
app .engine ();              // 'unknown service: undefined'
```

If there is no function `$` to fall back to, a `ReferenceError` is thrown naming the service and its path:

```js
new App ( {} ) .engine ( 'nope' );
// ReferenceError: Service 'nope' at [App: .] is missing
```

## Examples

### Class services

```js
class Counter {

constructor ( { $ }, start = 0 ) {

this .value = start;
this .step = $ ( 'step' );

};

next () { return this .value += this .step };

};

const app = new App ( { $step: 2, $Counter: Counter } );

const counter = app .engine ( 'Counter', 10 );

counter .next ();   // 12
```

### A manifest built from a class

Inherited properties count as services, so a manifest can be an instance:

```js
class Manifest {

$hello () { return 'hi' };

};

new App ( new Manifest ) .engine ( 'hello' );   // 'hi'
```

### Subclassing

```js
class TracedApp extends App {

constructor ( manifest, log = console .log ) {

super ( manifest );

this .log = log;

};

spawn ( manifest ) { return new TracedApp ( manifest, this .log ) };

};
```

Because `spawn()` is overridden, every sub-manifest is wrapped with `TracedApp` and keeps the extra argument.

### Using the engine as a standalone function

```js
const { engine } = new App ( { $now: () => Date .now () } );

setTimeout ( () => engine ( 'now' ), 100 );
```
