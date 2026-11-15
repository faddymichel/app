# App

The **`App`** class turns a plain object — a *manifest* — into a command‑style application: a call such as `app .main ( 'math', 'add', 2, 3 )` is resolved against the manifest and dispatched to the matching *service*.

A **service** is any property of the manifest whose name starts with `$`. Services may be primitives (returned as‑is), functions (called) or objects (treated as nested sub‑manifests, routed into recursively).

```js
import App from './index.js';

const app = new App ( {
	$version: '1.0.0',
	$math: {
		$add ( a, b ) { return a + b },
		$sub ( a, b ) { return a - b },
	},
} );

app .main ( 'version' );             // '1.0.0'
app .main ( 'math', 'add', 2, 3 );   // 5
```

## Constructor

### `new App ( manifest )`

Creates a new `App` instance bound to `manifest`.

#### Parameters

- `manifest` {{optional}}
  - : The object holding the services. Both **own and inherited** properties are looked up, so class instances and objects created with `Object .create ()` work as manifests. Defaults to a new [`App .HelloManifest`](#apphellomanifest) instance.

#### Exceptions

- `TypeError`
  - : Thrown if `manifest` is `null` or is not an object (functions included — `typeof manifest` must be `'object'`).

#### Examples

```js
new App ();                   // uses App .HelloManifest
new App ( { $ping: 'pong' } );
new App ( null );             // TypeError
new App ( () => {} );         // TypeError
```

## Static properties

### `App .HelloManifest`

The default manifest class. It exposes a single main service `$` that greets its arguments.

```js
new App .HelloManifest () .$ ();            // 'Hello World!'
new App .HelloManifest () .$ ( 'dear' );    // 'Hello dear!'
```

## Instance properties

### `App .prototype .main`

The entry point of the application. It is installed on the instance by the constructor through [`Object .defineProperty ()`](https://developer.mozilla.org/docs/Web/JavaScript/Reference/Global_Objects/Object/defineProperty) as a **non‑writable, non‑enumerable, non‑configurable** property, and it is already bound to the instance, so it can be passed around or destructured safely.

```js
const { main } = new App ();

main ( 'there' );   // 'Hello there!'
```

#### Syntax

```js
main ()
main ( name )
main ( name, ...args )
```

#### Parameters

- `name` {{optional}}
  - : The service name, without its `$` prefix. Strings are trimmed. An empty (or blank) string, or no argument at all, targets the main service `$`.
- `args` {{optional}}
  - : The arguments forwarded to the resolved service.

#### Return value

The value of the resolved service, or the value it returns when it is a function.

#### Exceptions

- `TypeError`
  - : Thrown if `name` is given but is neither a string nor a number.
- `ReferenceError`
  - : Thrown if the service is missing and no fallback main service `$` is available. The message contains the full path walked so far, for example `'math mul' service is missing`.

### `App .prototype .spawn ( manifest )`

Creates the sub‑application used to route into a nested manifest. It returns `new App ( manifest )` and exists as an extension point: subclasses override it so that nested manifests are wrapped by the subclass too.

```js
class LoggingApp extends App {

	spawn ( manifest ) { return new LoggingApp ( manifest ) };

};
```

> **Note:** subclasses must keep the signature of the `App` constructor in mind, since `spawn ()` is the only place where sub‑applications are built.

## Description

### Resolution algorithm

For a call `main ( name, ...args )`, with `key` being `'$' + name`:

1. `name` is trimmed when it is a string, and appended to the internal path used in error messages. A missing or blank `name` resolves to the main service, `key === '$'`.
2. `manifest [ key ]` is read (own or inherited).
3. Depending on its type:
   - **`boolean`, `number`, `bigint`, `string`, `symbol`** — the value is returned as‑is;
   - **`function`** — it is called with `manifest` as `this` and `args` as arguments, and its result is returned. Function services are *never* treated as sub‑manifests;
   - **`object`** (non `null`) — it is treated as a sub‑manifest: a sub‑application is created with [`spawn ()`](#appprototypespawn--manifest-) and the remaining arguments are routed into it;
   - **`undefined`** or **`null`** — the service is considered missing.
4. When the service is missing and `key` is not `'$'`, the main service `manifest .$` is called — if it is a function — with the **full** argument list, `name` included, so it can decide how to handle the unknown call.
5. Otherwise a `ReferenceError` is thrown.

### Caching

Sub‑applications are memoized in a [`WeakMap`](https://developer.mozilla.org/docs/Web/JavaScript/Reference/Global_Objects/WeakMap) keyed by the sub‑manifest object, so routing twice through the same nested object reuses the same sub‑application without leaking memory.

## Examples

### Falling back to the main service

```js
const app = new App ( {
	$help: 'usage: <command> [...args]',
	$ ( ...argv ) { return `unknown command: ${ argv .join ( ' ' ) }` },
} );

app .main ( 'help' );         // 'usage: <command> [...args]'
app .main ( 'oops', 1, 2 );   // 'unknown command: oops 1 2'
app .main ();                 // 'unknown command: '
```

### Nesting manifests

```js
const app = new App ( {
	$math: {
		$add ( a, b ) { return a + b },
		$deep: { $answer: 42 },
	},
} );

app .main ( 'math', 'add', 2, 3 );        // 5
app .main ( 'math', 'deep', 'answer' );   // 42
app .main ( 'math', 'mul', 2, 3 );        // ReferenceError: 'math mul' service is missing
```

### Using a class as a manifest

Because inherited properties are looked up, services can live on a prototype and use `this` to reach the manifest state.

```js
class Counter {

	#count = 0;

	$inc () { return ++ this .#count };
	$get () { return this .#count };

};

const app = new App ( new Counter );

app .main ( 'inc' );   // 1
app .main ( 'inc' );   // 2
app .main ( 'get' );   // 2
```

### Numeric service names

```js
const app = new App ( { $0: 'zero', $1: 'one' } );

app .main ( 0 );   // 'zero'
app .main ( 1 );   // 'one'
```
