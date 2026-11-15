# App

**`App`** is a tiny class for developing *Apps as Languages*: an app is a plain object — its **manifest** — whose `$`-prefixed properties are **services**, and the app exposes an **engine**, a single function that resolves a service by name and runs it.

```js
import App from './index.js';

const { engine } = new App ( {

$hello: ( context, who = 'world' ) => `hello ${ who }`

} );

engine ( 'hello', 'you' ); // 'hello you'
```

## Constructor

### `new App ( manifest )`

Creates a new `App` over the given manifest.

#### Parameters

- **`manifest`**

  A non-`null`, non-function object of any class. Its `$`-prefixed properties — **own or inherited** — are the services of the app.

#### Exceptions

- **`TypeError`**

  Thrown if `manifest` is `null`, a function, or a primitive.

## Instance properties

### `App.prototype.engine` (read-only)

A function bound to the instance, that resolves and runs a service:

```js
engine ( name, ... args )
```

- **`name`** — a string (trimmed before use) or a number. Omitted, empty or `undefined` selects the **main service** `$`.
- **`args`** — the remaining arguments, forwarded to the resolved service.

Because it is bound, `engine` can be destructured, stored and passed around freely.

The returned value is the value of the service, or the result of calling / constructing it — see [Service kinds](#service-kinds).

#### Exceptions

- **`TypeError`** — `name` is neither a string nor a number (for example `null`, an object, a boolean).
- **`ReferenceError`** — no service matches the name and the manifest has no callable main service `$`. The message lists the resolved path, for example `'math add' service is missing`.

### `App.prototype.spawn ( manifest )`

Creates the `App` used to run an inner manifest. The default implementation returns `new App ( manifest )`.

Subclasses whose constructor takes a different signature should override `spawn` so that subapps are built with that signature. `spawn` **must** return an `App`, otherwise a `TypeError` is thrown.

```js
class MyApp extends App {

constructor ( manifest, options ) { super ( manifest ); this .options = options };

spawn ( manifest ) { return new MyApp ( manifest, this .options ) };

};
```

## Description

### Names and keys

A service is looked up with the key `'$' + name`:

| call | key |
| --- | --- |
| `engine ()` | `$` |
| `engine ( '' )` | `$` |
| `engine ( 'hello' )` | `$hello` |
| `engine ( ' hello ' )` | `$hello` (strings are trimmed) |
| `engine ( 2 )` | `$2` (numbers are coerced exactly as a property key would be) |

Lookup uses normal property access, so services may come from the prototype chain of the manifest as well as from its own properties.

### Service kinds

| value of the service | behaviour |
| --- | --- |
| `boolean`, `number`, `bigint`, `string`, `symbol` | returned as is; the extra arguments are ignored |
| a class — a function whose `prototype` property is not writable | constructed: `new service ( manifest, context, ... rest )` |
| any other function | called: `service .call ( manifest, context, ... rest )`, so `this` is the manifest |
| a non-`null` object | treated as the manifest of an inner **subapp**; the call is forwarded to it |
| `undefined` or `null` | treated as **missing** — see [Missing services](#missing-services) |

Functions are *never* treated as sub-manifests.

### The context object

Every function or class service receives a frozen `context` object:

- **`context.$`** — a resolver bound to the current path: calling `context .$ ( name, ... args )` resolves another service of the same manifest while keeping the path travelled so far, so error messages stay meaningful.
- **`context.manifest`** — the manifest the service belongs to.
- **`context.path`** — a copy of the array of names travelled to reach this service, for example `[ 'math', 'add' ]`.

A class service cannot have `this` bound on a construct call, so the manifest is handed over as an explicit **first argument**, before the context.

```js
const app = new App ( {

$add: ( { path }, a, b ) => a + b,
$double: ( { $ }, n ) => $ ( 'add', n, n )

} );

app .engine ( 'double', 21 ); // 42
```

### Subapps

When a service is a non-`null` object, it is the manifest of an inner app. It is turned into an `App` with [`spawn`](#appprototypespawn--manifest-) and the remaining arguments are forwarded to it, so apps nest naturally:

```js
const app = new App ( {

$math: {

$add: ( context, a, b ) => a + b

}

} );

app .engine ( 'math', 'add', 2, 3 ); // 5
app .engine ( 'math' );              // runs the `$` main service of the inner manifest
```

Subapps are memoised in a `WeakMap` keyed by the inner manifest, so the same object always maps to the same subapp. A manifest that refers to itself reuses the current app instead of spawning a new one.

The path travelled is carried across apps — it is passed internally as a private, unforgeable token, so it cannot be supplied by a caller.

### Missing services

A service whose value is `undefined` or `null` is missing. In that case, if the manifest has a callable main service `$`, the call is handed over to it with the **full original arguments**, the unresolved name included, leaving the app free to decide what to do:

```js
const app = new App ( {

$: ( context, ... argv ) => `unknown: ${ argv .join ( ' ' ) }`

} );

app .engine ( 'nope', 1 ); // 'unknown: nope 1'
```

Otherwise a `ReferenceError` is thrown, naming the path that could not be resolved.

## Examples

### A small app

```js
import App from './index.js';

const { engine } = new App ( {

$version: '1.0.0',

$greet: ( context, who = 'world' ) => `hello ${ who }`,

$math: {

$add: ( context, ... numbers ) => numbers .reduce ( ( a, b ) => a + b, 0 ),
$mul: ( context, ... numbers ) => numbers .reduce ( ( a, b ) => a * b, 1 )

},

$: ( context, ... argv ) => `I don't know how to '${ argv .join ( ' ' ) }'`

} );

engine ( 'version' );           // '1.0.0'
engine ( 'greet', 'friend' );   // 'hello friend'
engine ( 'math', 'add', 1, 2 ); // 3
engine ( 'fly' );               // "I don't know how to 'fly'"
```

### A class service

```js
class Counter {

constructor ( manifest, context, start = 0 ) { this .value = start };

};

const app = new App ( { $counter: Counter } );

app .engine ( 'counter', 5 ); // Counter { value: 5 }
```

### Services inherited from a class manifest

```js
class Base { $ping () { return 'pong' } };

const app = new App ( new Base );

app .engine ( 'ping' ); // 'pong'
```

## Author

Faddy Michel &lt;faddymichel@gmail.com&gt; ([github.com/faddymichel](https://github.com/faddymichel))
