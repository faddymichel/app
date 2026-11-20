# App

**App** is a tiny engine that turns a plain manifest object into an application made of nested services.

A manifest is an ordinary object whose properties, when prefixed with `$`, are the services the app offers. Services can be values, functions, classes, or other manifests — and a manifest inside a manifest simply becomes a nested app.

```js
import App from '@faddymichel/app';

const home = new App ( {

	$kitchen: {

		$kettle: ( context, cups = 1 ) => `boiling ${ cups } cup(s)`,
		$temperature: 21

	}

} );

const $ = home .engine;

$ ( 'kitchen', 'kettle', 2 );   // 'boiling 2 cup(s)'
$ ( 'kitchen', 'temperature' ); // 21
```

## Installation

```sh
npm install @faddymichel/app
```

The package is ESM only and requires Node 18 or later.

```js
import App from '@faddymichel/app';
```

## Constructor

### Syntax

```js
new App ( manifest )
```

`App ()` can only be used with [`new`](https://developer.mozilla.org/docs/Web/JavaScript/Reference/Operators/new).

### Parameters

* `manifest`

	A non-`null`, non-function object of any class. Its `$`-prefixed properties — owned **or inherited** — are the services of the app.

### Exceptions

* `TypeError`

	Thrown if `manifest` is `null`, a function, or a primitive.

```js
new App ( 'not an object' ); // TypeError: manifest must be a non-function object of any class
```

## Instance properties

### `App.prototype.engine`

A read-only function that resolves a service and returns its result. It is bound to its app, so you can pass it around freely.

#### Syntax

```js
engine ()
engine ( name )
engine ( name, ... rest )
engine ( name, subName, ... rest )
```

#### Parameters

* `name` <small>(optional)</small>

	The name of the service, **without** the `$` prefix. Surrounding whitespace is trimmed. Omitting it, or passing `''`, asks for the *default* service `$`.

* `rest` <small>(optional)</small>

	Arguments forwarded to the service. When the named service is a nested manifest, the first of them is read as the name of the service to resolve inside it.

#### Return value

Whatever the resolved service yields — see [Resolution rules](#resolution-rules).

#### Exceptions

* `TypeError`

	Thrown when `name` is given but is not a string.

* `ReferenceError`

	Thrown when the service is missing (`undefined` or `null`) and the manifest has no default `$` function to fall back to.

```js
const home = new App ( { $door: 'locked' } );

home .engine ( 42 );       // TypeError: service name must be a string. Provided is of type number
home .engine ( 'window' ); // ReferenceError: Service 'window' at [App: .] is missing
```

## Instance methods

### `App.prototype.spawn ( manifest )`

Creates the app used for a nested manifest. It returns `new App ( manifest )` by default and must return an `App`; otherwise a `TypeError` is thrown.

Override it when you subclass `App`, so nested apps are built with your own constructor:

```js
class Shop extends App {

	constructor ( manifest, currency ) {

		super ( manifest );

		this .currency = currency;

	};

	spawn ( manifest ) { return new Shop ( manifest, this .currency ) };

};
```

## Description

### Services

Every property of the manifest whose key starts with `$` is a service. The rest of the object is invisible to the engine, so a manifest can hold private helpers, state, or anything else next to its services.

```js
const fridge = {

	shelves: [ 'milk', 'eggs' ],                 // private, not reachable through the engine
	$list: function () { return this .shelves }  // a service, reachable as $ ( 'list' )

};
```

### Resolution rules

| Type of `manifest [ '$' + name ]` | What the engine does |
| --- | --- |
| `boolean`, `number`, `bigint`, `string`, `symbol` | returns the value as is |
| class (a function with a non-writable `prototype`) | returns `new Service ( context, ... rest )` |
| any other function | returns `Service .call ( manifest, context, ... rest )`, so `this` is the manifest |
| non-`null` object | treats it as a nested manifest and forwards the remaining arguments to it |
| `undefined` or `null` | falls back to the default service `$`, or throws `ReferenceError` |

Functions are never treated as nested manifests, even when they carry `$` properties of their own.

### The context object

The first argument given to a function or class service is a frozen context:

* `context.$`

	The engine of the app the service belongs to, already positioned at the current path. Use it to call sibling services or to go deeper.

* `context.path`

	An array copy of the names traversed to reach this app, for logging and error messages. Mutating it changes nothing.

```js
const kitchen = {

	$water: 'cold',
	$tea: ( { $, path } ) => `${ $ ( 'water' ) } water poured in the ${ path .join ( ' ' ) }`

};

const home = new App ( { $kitchen: kitchen } );

home .engine ( 'kitchen', 'tea' ); // 'cold water poured in the kitchen'
```

A service can reach its own app and anything nested under it; there is no way back up to the parent app.

### Classes as services

When the service is a class, the engine constructs it. This makes a manifest a neat place to keep the objects your app hands out:

```js
class Receipt {

	constructor ( { $ }, item, quantity ) {

		this .item = item;
		this .total = $ ( 'price', item ) * quantity;

	};

};

const shop = new App ( {

	$price: ( context, item ) => ( { bread: 2, milk: 1 } ) [ item ],
	$receipt: Receipt

} );

shop .engine ( 'receipt', 'bread', 3 ); // Receipt { item: 'bread', total: 6 }
```

### Nested apps

An object service becomes a sub-app, and the call simply continues inside it:

```js
const home = new App ( {

	$kitchen: {

		$fridge: {

			$open: ( { path } ) => `opening the fridge at ${ path .join ( '/' ) }`

		}

	}

} );

home .engine ( 'kitchen', 'fridge', 'open' ); // 'opening the fridge at kitchen/fridge'
```

Each nested manifest gets exactly one app, kept in a `WeakMap`, so repeated calls reuse the same sub-app and whatever state it holds. A manifest that references itself reuses the very same app, which makes recursive structures safe:

```js
const mirror = { $hall: null, $echo: ( context, word ) => word };

mirror .$hall = mirror;

new App ( mirror ) .engine ( 'hall', 'hall', 'echo', 'hello' ); // 'hello'
```

### The default service

The service named `$` answers when no name is given, and also when the requested name is missing. In the second case it receives the original arguments, name first, so it can decide what to do:

```js
const concierge = new App ( {

	$: ( { path }, name, ... rest ) =>
		name ? `Sorry, nobody here handles "${ name }"` : 'Welcome!',

	$taxi: () => 'a taxi is on its way'

} );

concierge .engine ();            // 'Welcome!'
concierge .engine ( 'taxi' );    // 'a taxi is on its way'
concierge .engine ( 'balloon' ); // 'Sorry, nobody here handles "balloon"'
```

Asking for a nested manifest without naming anything inside it calls that manifest's default service:

```js
const home = new App ( { $garden: { $: () => 'the garden is quiet' } } );

home .engine ( 'garden' ); // 'the garden is quiet'
```

### Inheritance

Because inherited properties count, a manifest can be an instance of a class, and its services can live on the prototype:

```js
class Vehicle {

	$start () { return `${ this .name } started` };

};

class Car extends Vehicle {

	name = 'car';

};

new App ( new Car ) .engine ( 'start' ); // 'car started'
```

## Full example

```js
import App from '@faddymichel/app';

const library = new App ( {

	$: ( context, name ) => `the library has no "${ name }" desk`,

	$hours: '09:00 – 17:00',

	$catalogue: {

		books: { dune: 1, hobbit: 0 },

		$copies: function ( context, title ) { return this .books [ title ] ?? 0 },

		$available: ( { $ }, title ) => $ ( 'copies', title ) > 0

	}

} );

const $ = library .engine;

$ ( 'hours' );                              // '09:00 – 17:00'
$ ( 'catalogue', 'available', 'dune' );     // true
$ ( 'catalogue', 'available', 'hobbit' );   // false
$ ( 'parking' );                            // 'the library has no "parking" desk'
```

## License

[Unlicense](https://unlicense.org)
