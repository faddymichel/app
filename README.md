# App

`App` lets you develop an application the way you would develop a language: every capability of
your program is a **service**, a service is asked for **by its name**, and a name can lead to
another app, so an application is simply a tree of names you can talk to.

```js
import App from './index.js';

const calculator = new App ( {

$add: ( context, a, b ) => a + b,
$pi: 3.14159

} );

const $ = calculator .engine;

$ ( 'add', 2, 3 ); // 5
$ ( 'pi' );        // 3.14159
```

## Constructor

### `new App ( manifest )`

Creates an app out of a **manifest**.

#### Parameters

- `manifest`

  A non-`null`, non-function object of any class. Every property whose name starts with `$` is a
  service of the app. Inherited properties count as well, so a class instance, an object created
  with `Object .create ( ... )` or a plain object literal all work.

#### Exceptions

- `TypeError`

  Thrown if `manifest` is `null`, a function, or a primitive value.

```js
new App ( { $hi: () => 'hi' } );   // ok
new App ( new Services );          // ok, class instances are objects too
new App ( () => {} );              // TypeError
new App ( null );                  // TypeError
```

## Instance properties

### `App .prototype .engine` (read only)

The function that answers service calls. It is already bound to its app, so you can store it,
pass it around, or destructure it without losing its app.

#### Syntax

```js
engine ( )
engine ( name )
engine ( name, ... rest )
```

#### Parameters

- `name` <sub>optional</sub>

  The name of the service, without the leading `$`. The string is trimmed, so `' add '` and
  `'add'` are the same name. If omitted or `undefined`, the empty name `''` is used, which
  resolves to the **main service** `$`.

- `rest` <sub>optional</sub>

  Any extra arguments. What happens to them depends on the kind of service that was found
  (see [Service kinds](#service-kinds)).

#### Return value

The value of the service, the result of calling it, the instance it constructed, or the value
returned by the sub-app it delegated to.

#### Exceptions

- `TypeError` — `name` is given but is not a string.
- `TypeError` — the service is a class that could not be constructed.
- `TypeError` — `spawn ( ... )` returned something that is not an `App`.
- `ReferenceError` — the service is missing and the manifest has no main service `$`.

## Instance methods

### `App .prototype .spawn ( manifest )`

Creates the app used for a sub-manifest. The default implementation returns `new App ( manifest )`.
Override it in a subclass so that nested manifests become instances of **your** class, with your
own constructor signature.

#### Parameters

- `manifest` — the sub-manifest object found under a `$name` property.

#### Return value

An `App` (or an instance of a subclass of `App`). Returning anything else throws a `TypeError`.

## Description

### How a name is resolved

When you call `engine ( name, ... rest )`, the app:

1. trims `name` (an absent or `undefined` name becomes `''`),
2. reads `manifest [ '$' + name ]`, own or inherited,
3. acts according to the **kind** of the value it found,
4. and if that value is `undefined` or `null`, hands the whole call over to the main service `$`,
   or throws a `ReferenceError` when there is no main service.

### Service kinds

| value of `$name`                         | what `engine ( name, ... rest )` does                                   |
| ---------------------------------------- | ----------------------------------------------------------------------- |
| string, number, bigint, boolean, symbol  | returns it as is, `rest` is ignored                                     |
| plain function                           | calls it as `service ( context, ... rest )` with `this` set to the manifest |
| class                                    | constructs it as `new service ( context, ... rest )`                     |
| object (non-`null`)                      | treats it as the manifest of a sub-app and forwards `rest` to it        |
| `undefined` or `null`                    | falls back to the main service `$`, otherwise throws `ReferenceError`   |

### The context object

Every function or class service receives a frozen **context** as its first argument:

- `context .$` — the engine of the app the service belongs to, so a service can call its
  siblings by name,
- `context .path` — a copy of the array of names that led to this app.

```js
const app = new App ( {

$double: ( context, n ) => n * 2,
$quadruple: ( { $ }, n ) => $ ( 'double', $ ( 'double', n ) )

} );

app .engine ( 'quadruple', 5 ); // 20
```

### Paths and sub-apps

An object service is a sub-manifest: the name is pushed onto the path and the remaining arguments
are read again as `name, ... rest` by the sub-app. This is what makes a call read like a sentence:

```js
app .engine ( 'math', 'double', 21 ); // 42
```

Each sub-manifest is spawned once and cached (with a `WeakMap`), so asking twice for the same
branch gives you the very same sub-app. A manifest that refers to itself resolves back to the
same app instead of looping forever.

## Examples

### A first app

```js
import App from './index.js';

const greeter = new App ( {

$name: 'World',
$hello: function ( context, who = this .$name ) { return `Hello, ${ who }!` }

} );

greeter .engine ( 'hello' );          // 'Hello, World!'
greeter .engine ( 'hello', 'Faddy' ); // 'Hello, Faddy!'
greeter .engine ( 'name' );           // 'World'
```

Because plain functions are called with `this` set to the manifest, a service can read the
manifest directly, just like a method would.

### Nested apps

```js
const app = new App ( {

$math: {

$double: ( context, n ) => n * 2,
$half: ( context, n ) => n / 2

},

$text: {

$upper: ( context, text ) => text .toUpperCase ()

}

} );

app .engine ( 'math', 'double', 4 );       // 8
app .engine ( 'text', 'upper', 'hello' );  // 'HELLO'
```

### Knowing where you are

```js
const app = new App ( {

$admin: {

$where: ( { path } ) => path .join ( ' / ' )

}

} );

app .engine ( 'admin', 'where' ); // 'admin'
```

### Classes as services

```js
class Counter {

constructor ( context, start = 0 ) { this .value = start };

increment () { return ++ this .value };

};

const app = new App ( { $counter: Counter } );

const counter = app .engine ( 'counter', 10 );

counter .increment (); // 11
```

Classes are constructed, never called, so you never have to write `new` yourself.

### The main service `$` as a catch-all

The empty name resolves to `$`, and `$` also receives any call whose name has no service, with
the original arguments untouched. This is the perfect place for a help screen or a "command not
found" message.

```js
const cli = new App ( {

$version: '1.0.0',

$: ( context, name, ... rest ) =>

name === undefined
? 'usage: cli <command>'
: `unknown command: ${ name }`

} );

cli .engine ();            // 'usage: cli <command>'
cli .engine ( 'version' ); // '1.0.0'
cli .engine ( 'build' );   // 'unknown command: build'
```

Without a main service, the same call throws:

```js
new App ( { $version: '1.0.0' } ) .engine ( 'build' ); // ReferenceError
```

### Services built on a class

Since inherited properties are services too, a whole manifest can be a class instance:

```js
class Store {

#items = [];

$add ( context, item ) { this .#items .push ( item ); return this .#items .length };

$all () { return [ ... this .#items ] };

};

const store = new App ( new Store );

store .engine ( 'add', 'milk' ); // 1
store .engine ( 'all' );         // [ 'milk' ]
```

### Extending `App`

Override `spawn ( ... )` so that sub-manifests become apps of your own class:

```js
class LoggedApp extends App {

spawn ( manifest ) { return new LoggedApp ( manifest ) };

};

const app = new LoggedApp ( { $math: { $double: ( context, n ) => n * 2 } } );

app .engine ( 'math', 'double', 3 ); // 6, handled by a LoggedApp too
```

## Errors

| error                                              | when                                               |
| -------------------------------------------------- | -------------------------------------------------- |
| `TypeError: manifest must be a non-function object of any class` | the constructor got `null`, a function or a primitive |
| `TypeError: service name must be a string...`      | the name passed to the engine is not a string      |
| `TypeError: '<path>' service cannot be constructed` | a class service refused construction               |
| `TypeError: spawn must return an App`              | an overridden `spawn ( ... )` returned something else |
| `ReferenceError: '<path>' service is missing`      | no service under that name and no main service `$` |

