# App

`App` is a tiny engine that turns a plain manifest object into an app of nested services.

A manifest is any non-null, non-function object. Every property whose name starts with `$` is a **service**. Services are resolved by name through a single callable, the **engine**, and a service that is itself an object becomes a nested app, so a whole tree of services is described by one literal.

```js
import App from '@faddymichel/app';

const app = new App ( {

	$version: '1.0.0',
	$greet: ( context, who ) => `hello ${ who }`

} ) .engine;

app ( 'version' );          // '1.0.0'
app ( 'greet', 'world' );   // 'hello world'
```

## Constructor

### `new App ( manifest )`

Creates an app around a manifest. `App` is a class and cannot be called without `new`.

#### Parameters

- **`manifest`**

	The object holding the services of the app. It may be of any class, and both own and inherited `$` properties are treated as services.

#### Exceptions

- **`TypeError`**

	Thrown if `manifest` is `null`, a function, or a primitive value.

## Instance properties

### `App.prototype.engine`

A read-only getter returning the resolver of the app: a bound function named `app`. The same function object is returned on every access, so it can be destructured, stored or passed around freely.

```js
const { engine } = new App ( manifest );
```

#### Syntax

```js
engine ()
engine ( name )
engine ( name, ... rest )
```

#### Parameters

- **`name`** <sub>optional</sub>

	The name of the service to resolve, without its `$` prefix. The string is trimmed before lookup. Omitting it, or passing `undefined`, resolves the main service `$`.

- **`rest`** <sub>optional</sub>

	Any further arguments. They are forwarded to the resolved service, or to the nested app when the service is a sub-manifest.

#### Return value

The value of the resolved service, as described in [Service resolution](#service-resolution).

#### Exceptions

- **`TypeError`**

	Thrown if `name` is given and is not a string.

- **`ReferenceError`**

	Thrown if the service is missing and the manifest has no callable main service `$`. The message carries the path of the failing call, for example `Service 'add' at [App: . math] is missing`.

## Instance methods

### `App.prototype.spawn ( manifest )`

Creates the app wrapping a nested manifest. It is called by the engine the first time a sub-manifest is reached, and its result is cached.

The default implementation returns `new App ( manifest )`. Subclasses should override it so that nested apps are built with the subclass constructor and its own signature.

```js
class Tree extends App {

	spawn ( manifest ) { return new Tree ( manifest ) };

};
```

#### Parameters

- **`manifest`**

	The nested manifest object found in the parent manifest.

#### Return value

An `App` instance.

#### Exceptions

- **`TypeError`**

	Thrown by the engine if `spawn` returns something that is not an `App`.

## Service resolution

The engine looks up `manifest [ '$' + name ]` and behaves according to the type of the value found.

| Service value | Behaviour |
| --- | --- |
| `boolean`, `number`, `bigint`, `string`, `symbol` | Returned as is. |
| class (a function whose `prototype` descriptor is non-writable) | Constructed as `new Service ( context, ... rest )`. |
| plain function | Called as `service .call ( manifest, context, ... rest )`, so `this` is the manifest. |
| non-null object | Treated as the manifest of a nested app; the call is forwarded to it with `rest`. |
| `undefined` or `null`, or absent | Treated as missing: the main service `$` is called, otherwise a `ReferenceError` is thrown. |

Functions are never treated as sub-manifests, even when they carry `$` properties.

### The context object

Every function or class service receives a frozen context as its first argument.

- **`context.$`**

	The engine of the current app, bound to the path of the call. Calling it resolves sibling services, which makes services able to depend on each other without importing anything. Its `name` is the printable path, for example `App: . math`.

- **`context.path`**

	A plain array copy of the names traversed to reach this service. Paths are built internally and cannot be forged by a caller: an array passed as a service name is simply an invalid name and raises a `TypeError`.

```js
const app = new App ( {

	$double: ( { $ }, number ) => $ ( 'add', number, number ),
	$add: ( context, a, b ) => a + b

} ) .engine;

app ( 'double', 21 ); // 42
```

### Nested apps

A sub-manifest is reached by passing its name first, the remaining arguments being the call made inside it.

```js
const app = new App ( {

	$math: {

		$add: ( context, a, b ) => a + b

	}

} ) .engine;

app ( 'math', 'add', 1, 2 ); // 3
```

Each sub-manifest is wrapped once: the resulting app is kept in a `WeakMap` keyed by the manifest object, so the same object always maps to the same app. A manifest that refers to itself resolves to the very same app, which makes recursive and cyclic manifests safe.

### The main service

The service named `$` is the main service of a manifest. It answers calls with an empty name and also acts as the fallback when a name resolves to nothing. In the fallback case it receives the original arguments untouched, so it is free to interpret them.

```js
const app = new App ( {

	$: ( context, name, ... rest ) => `no service named '${ name }'`

} ) .engine;

app ();              // "no service named 'undefined'"
app ( 'missing' );   // "no service named 'missing'"
```

### Classes as services

A class service is instantiated on every call, the context being its first constructor argument.

```js
class Counter {

	constructor ( context, start = 0 ) { this .value = start };

};

const app = new App ( { $counter: Counter } ) .engine;

app ( 'counter', 5 ) .value; // 5
```

## Requirements

Node.js 18 or later, ES modules only.

## License

[Unlicense](https://unlicense.org)