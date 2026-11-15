# App

*for developing Apps as Languages*

## Description

An `App` turns a plain object — its **manifest** — into a single callable function, the **engine**. Every call to the engine names a service, and the engine routes the call to the matching property of the manifest. Because nested objects become nested apps, a call reads like a sentence of a small language:

```js
$ ( 'user', 'create', { name: 'Ada' } );
```

A manifest declares a service by prefixing its name with `$`. The service `$add` is reached with the name `'add'`, and the service `$` — the **default service** — is reached with no name at all. The prefix is what keeps a call from ever reaching `constructor`, `__proto__` or any other property the manifest did not mean to expose.

Inherited properties are services too, so a manifest can be an instance of any class whose prototype carries the `$`‑prefixed properties.

## Constructor

### `new App ( manifest )`

Creates an `App` around a manifest.

#### Parameters

- `manifest`
  - : A non‑null, non‑function object of any class. Its `$`‑prefixed properties, owned or inherited, are the services of the app.

#### Exceptions

- `TypeError`
  - : Thrown if `manifest` is `null`, a function, or a primitive.

```js
const app = new App ( { $version: '1.0.0' } );

new App ( null );          // TypeError
new App ( () => {} );      // TypeError
new App ( 'manifest' );    // TypeError
```

## Instance properties

### `App.prototype.engine` <sub>Read only</sub>

The engine of the app: a function already bound to its app, safe to detach, pass around, and store. The same function object is returned on every access.

```js
const $ = app .engine;
```

#### Syntax

```js
$ ()
$ ( name )
$ ( name, ...rest )
```

#### Parameters

- `name` <sub>Optional</sub>
  - : The name of the service to call — see [Names](#names).
- `rest` <sub>Optional</sub>
  - : Any further arguments. They are forwarded to the service, or consumed as the next name when the service is a sub‑manifest.

#### Return value

Whatever the resolved service returns — see [Service resolution](#service-resolution).

#### Exceptions

- `TypeError`
  - : Thrown if `name` is neither a string, a number, nor `undefined`, for instance an array, an object, a boolean, or `null`. The message reports the type of the value only, never the value itself, so a hostile `toString` cannot hijack the error.
- `TypeError`
  - : Thrown if [`spawn`](#appprototypespawn--manifest-) returns something that is not an `App`.
- `ReferenceError`
  - : Thrown if the service is missing and the manifest has no function `$` to fall back on. The message quotes the full path of the call, for instance `'user create' service is missing`.

## Instance methods

### `App.prototype.spawn ( manifest )`

Constructs the sub‑app used for a sub‑manifest. The base implementation returns `new App ( manifest )`.

Subclasses of `App` whose constructor takes a different signature must override `spawn` so that sub‑apps are built the same way as their parent. An override that returns anything other than an `App` raises a `TypeError` on the spot.

#### Parameters

- `manifest`
  - : The sub‑manifest found in a service.

#### Return value

An `App` — or an instance of the subclass — wrapping `manifest`.

```js
class Logged extends App {

constructor ( manifest, log ) {

super ( manifest );

this .log = log;

};

spawn ( manifest ) { return new Logged ( manifest, this .log ) };

};
```

## Names

A name is a string, a number, or `undefined`.

- Strings are trimmed, so `'  add  '` names `$add`.
- Numbers are used as given and then coerced to a string, exactly as a property key would be: `0` and `-0` both name `$0`, `1e21` names `$1e+21`, `NaN` names `$NaN`.
- An omitted name, an explicit `undefined`, or an empty — or whitespace‑only — string selects the default service `$`. `undefined` is the only non‑string, non‑number value accepted as a name, because it stands for an absent one, and it is accepted anywhere a name is expected, including inside a sub‑app.
- Every other value, `null` included, is a `TypeError`. That check happens **before** the service is looked up, so a badly typed name is never caught by the default service `$` — only a *missing* service is.

## Service resolution

The engine reads `manifest [ '$' + name ]` and behaves according to its type.

| Type of the service | Behaviour |
| --- | --- |
| `boolean`, `number`, `bigint`, `string`, `symbol` | Returned as is. |
| `function` | Called with `this` set to the manifest, the [call context](#the-call-context) as first argument, then the remaining arguments. |
| `function` whose `prototype` cannot be written — a class | Constructed with `new`, receiving the manifest as first argument, the [call context](#the-call-context) as second, then the remaining arguments. The new instance is the result of the call. |
| `object` (non‑`null`) | Treated as a sub‑manifest. A sub‑app is spawned — and cached, one per object, in a `WeakMap` — then the call continues inside it with the remaining arguments, the next of which becomes the next name. |
| `undefined`, `null`, missing | The call is handed over to the default service `$` if it is a function, with the **whole original argument list** including the unresolved name, which is by then already part of `path`. Otherwise a `ReferenceError` is thrown. |

Functions are never treated as sub‑manifests, so a service that is a function always ends the routing.

A class is told apart by a `prototype` property that is not writable, which is the case of every `class` declaration and expression. Arrow functions, methods, bound functions and generators are called, never constructed. Beware the other way round: `Object.freeze` on a plain function also makes its `prototype` non‑writable, so a frozen function service is constructed with `new` and its return value is replaced by the new instance.

Since `this` cannot be bound on a construct call, the manifest is handed over to a class as an explicit first argument.

## The call context

Every function service receives a frozen object describing the call — as its first argument for an ordinary function, as its second argument for a class, which takes the manifest first:

- `$`
  - : The engine of the app the service belongs to, so a service can call its siblings or re‑enter the app.
- `manifest`
  - : The manifest the service was found in — the same object as `this` for an ordinary function, and the only way for an arrow service to reach it.
- `path`
  - : A fresh, plain array of the names traversed to reach this service, counted from the engine call that started the routing, for instance `[ 'user', 'create' ]`. Calling `context .$` starts a new call, so the path of that call starts again from the names it is given. The internal path itself is private and cannot be forged: passing an array as a name raises a `TypeError`.

```js
const app = new App ( {

$double: ( { $ }, n ) => $ ( 'add', n, n ),
$add: ( context, a, b ) => a + b,

$title: 'calculator',
$who: ( { manifest } ) => manifest .$title,

$where: ( { path } ) => path .join ( ' ' )

} );

app .engine ( 'double', 4 );   // 8
app .engine ( 'who' );         // 'calculator'
app .engine ( 'where' );       // 'where'
```

## Dynamic services

A service is read with a plain property access, so anything that answers a property access can provide one. A getter builds its service on demand:

```js
const app = new App ( { get $now () { return Date .now () } } );

app .engine ( 'now' );   // a number, read again on every call
```

And a `Proxy` manifest implements a catch‑all with far more precision than `$`:

```js
const echo = new App ( new Proxy ( {}, {

get: ( target, key ) => typeof key === 'string' && key .startsWith ( '$' )
? ( context, ... argv ) => [ key .slice ( 1 ), ... argv ]
: target [ key ]

} ) );

echo .engine ( 'hello', 1 );   // [ 'hello', 1 ]
```

In both cases the trap runs on **every** resolution, including the probe for a function `$` that decides whether a missing service falls back or throws, so it must stay cheap and free of side effects.

## Examples

### A small language

```js
import App from './index.js';

const calculator = new App ( {

$version: '1.0.0',

$add: ( context, a, b ) => a + b,

$math: {

$multiply: ( context, a, b ) => a * b,

$negative: { $of: ( context, n ) => - n }

}

} );

const $ = calculator .engine;

$ ( 'version' );                       // '1.0.0'
$ ( 'add', 2, 3 );                     // 5
$ ( '  add  ', 2, 3 );                 // 5 — names are trimmed
$ ( 'math', 'multiply', 2, 3 );        // 6
$ ( 'math', 'negative', 'of', 7 );     // -7
```

### A class as a service

A class service is constructed, not called, so a call can build an object of the language.

```js
const app = new App ( {

$title: 'greeter',

$greeting: class {

constructor ( manifest, { path }, name ) {

this .from = manifest .$title;
this .path = path .join ( ' ' );
this .text = `hello ${ name }`;

};

}

} );

const greeting = app .engine ( 'greeting', 'Ada' );

greeting .text;   // 'hello Ada'
greeting .from;   // 'greeter'
greeting .path;   // 'greeting'
```

### The default service

The default service answers calls with no name, and catches calls to missing services with their full argument list — the unresolved name included, both in the arguments and in `path`.

```js
const app = new App ( {

$: ( { path }, ...argv ) =>
`no '${ argv [ 0 ] ?? '' }' here, at '${ path .join ( ' ' ) }'`,

$hello: () => 'hello'

} );

app .engine ();                 // "no '' here, at ''"
app .engine ( 'hello' );        // 'hello'
app .engine ( 'bye', 1, 2 );    // "no 'bye' here, at 'bye'"
```

An explicit `undefined` name is the same as an omitted one — it names nothing, so it is dropped and the arguments after it reach `$` untouched — while `null` is not a name at all, and is rejected before `$` is ever consulted:

```js
app .engine ( undefined, 1 );   // "no '1' here, at ''" — `$` is called with `1`
app .engine ( '', 1 );          // same call
app .engine ( null, 1 );        // TypeError: service name must be a string or a number
```

Without a function `$`, a missing service throws:

```js
const strict = new App ( { $hello: () => 'hello' } );

strict .engine ( 'bye' );   // ReferenceError: 'bye' service is missing
```

### Services from a class

```js
class Store {

#items = new Map;

$set ( context, key, value ) { this .#items .set ( key, value ); return value };

$get ( context, key ) { return this .#items .get ( key ) };

};

const $ = new App ( new Store ) .engine;

$ ( 'set', 'a', 1 );   // 1
$ ( 'get', 'a' );      // 1
```

Methods defined this way have no `prototype` property, so they are called, never constructed.

## Notes

- The engine of a sub‑app is reachable from the parent only through calls; sub‑apps are created lazily on first use and reused afterwards, as long as the sub‑manifest object stays the same.
- Replacing a sub‑manifest with a new object creates a new sub‑app on the next call, which makes hot‑swapping a branch of the language possible.
- A manifest that holds itself as a service does not spawn anything: the app routes the call back into itself.
- Numbers are valid names, so `$ ( 'item', 0 )` resolves `$0` inside the `$item` sub‑manifest.
- The context object is frozen, so a service cannot alter what its siblings receive, and its `path` is a copy of the internal one.

## Author

Faddy Michel &lt;faddymichel@gmail.com&gt; ([github](https://github.com/faddymichel))

