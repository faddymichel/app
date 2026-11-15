# App

The **`App`** class turns a plain object — called a *manifest* — into a callable application that resolves a command line, or any list of arguments, to the *service* that should handle it.

Services are the properties of the manifest whose name starts with `$`. A service may be a value, a function, or another object acting as a sub-manifest, which makes an `App` a tree of nested applications.

> Author: Faddy Michel

## Syntax

```js
new App ( manifest )
```

### Parameters

- `manifest`
  - : A non-`null` object of any class holding the services of the application. Both own and inherited properties are looked up, so a manifest may be an instance of a class whose prototype carries the services.

### Exceptions

- [`TypeError`](https://developer.mozilla.org/docs/Web/JavaScript/Reference/Global_Objects/TypeError)
  - : Thrown if `manifest` is `null`, a function, or any primitive value.

## Description

An application is described by data, not by control flow: every key of the manifest that begins with `$` is a service, and the rest of the object is ignored by `App`.

```js
const app = new App ( {

  $version: '1.0.0',

  $greet ( who = 'world' ) { return `hello ${ who }` },

  $db: {
    $migrate () { return 'migrated' },
  },

} );

app .main ( 'version' );          // '1.0.0'
app .main ( 'greet', 'Faddy' );   // 'hello Faddy'
app .main ( 'db', 'migrate' );    // 'migrated'
```

### Resolution

Calling [`main()`](#app-prototype-main) with `( name, ... rest )` performs the following steps:

1. If `name` is a string it is trimmed. When no argument is given, or the name is an empty string, the name becomes `''`.
2. The key `'$' + name` is read from the manifest, inherited properties included.
3. The value found decides what happens next:

| Type of the service | Result |
| --- | --- |
| `boolean`, `number`, `bigint`, `string`, `symbol` | The value is returned as is. |
| `function` | Called as `service .call ( manifest, ... rest )`, so `this` is the manifest itself. A function is **never** treated as a sub-manifest. |
| non-`null` `object` | A sub-application is created with [`spawn()`](#app-prototype-spawn), cached, and asked to resolve `... rest`. |
| `undefined`, `null` | The service is considered missing — see below. |

4. When the service is missing and the requested name was not the main service itself, the manifest's `$` service is called with the **whole** untouched argument list, `$ ( ... argv )`, leaving it entirely free to decide how to handle the call — default command, suggestions, help, errors.
5. Otherwise a [`ReferenceError`](https://developer.mozilla.org/docs/Web/JavaScript/Reference/Global_Objects/ReferenceError) naming the full path of the request is thrown.

### The `$` service

`$` is the main service of a manifest. It answers a call made with no name:

```js
app .main ();
```

and it is also the fallback invoked whenever a named service cannot be found.

### Nesting and caching

Object services are sub-manifests. The sub-application built from one is kept in an internal [`WeakMap`](https://developer.mozilla.org/docs/Web/JavaScript/Reference/Global_Objects/WeakMap) keyed by that object, so the same sub-manifest always resolves to the same `App` instance, and it is released as soon as the manifest itself becomes unreachable.

The path walked so far travels with the call, which is why a failure deep in the tree reports the whole route:

```js
app .main ( 'db', 'seed' );
// ReferenceError: 'db seed' service is missing
```

## Constructor

- [`App ()`](#syntax)
  - : Creates a new `App` object from a manifest.

## Instance properties

### `App .prototype .main`

A read-only getter returning the entry point of the application, already bound to its instance. Because it is bound, it can be detached and passed around freely:

```js
const { main } = app;

main ( 'greet' );                   // 'hello world'
main ( ... process .argv .slice ( 2 ) );
```

#### Syntax

```js
main ( ... argv )
```

#### Parameters

- `name` {{optional_inline}}
  - : A string or a number naming the service to run. Strings are trimmed; an empty or missing name selects the `$` service.
- `... rest`
  - : The remaining arguments, forwarded to the service, or to the sub-application when the service is a sub-manifest.

#### Return value

Whatever the resolved service returns, or the service value itself when it is a primitive.

#### Exceptions

- [`TypeError`](https://developer.mozilla.org/docs/Web/JavaScript/Reference/Global_Objects/TypeError)
  - : Thrown if the service name is neither a string nor a number.
- [`ReferenceError`](https://developer.mozilla.org/docs/Web/JavaScript/Reference/Global_Objects/ReferenceError)
  - : Thrown if no service matches and the manifest has no `$` function to fall back on.

## Instance methods

### `App .prototype .spawn ()`

Builds the application that will handle a sub-manifest. The default implementation returns `new App ( manifest )`.

#### Syntax

```js
spawn ( manifest )
```

#### Parameters

- `manifest`
  - : The object service to wrap.

#### Return value

An `App`, or any object exposing a compatible `main`.

Subclasses with a different constructor signature should override this method so that nested manifests are built with the right arguments:

```js
class Cli extends App {

  #out;

  constructor ( manifest, out = console .log ) {

    super ( manifest );

    this .#out = out;

  };

  spawn ( manifest ) { return new Cli ( manifest, this .#out ) };

};
```

## Examples

### A small command line

```js
import App from './index.js';

const { main } = new App ( {

  $ ( ... argv ) {

    if ( ! argv .length ) return 'usage: tool <command>';

    throw new ReferenceError ( `unknown command '${ argv [ 0 ] }'` );

  },

  $version: '1.0.0',

  $add ( ... numbers ) { return numbers .reduce ( ( a, b ) => a + Number ( b ), 0 ) },

} );

console .log ( main ( ... process .argv .slice ( 2 ) ) );
```

```bash
$ tool                # usage: tool <command>
$ tool version        # 1.0.0
$ tool add 1 2 3      # 6
```

### A manifest built from a class

Inherited services work, so state can live in the manifest and be reached through `this`:

```js
class Store {

  items = [];

  $add ( item ) { this .items .push ( item ); return this .items .length };

  $list () { return this .items .join ( ', ' ) };

};

const store = new App ( new Store );

store .main ( 'add', 'pen' );   // 1
store .main ( 'list' );         // 'pen'
```
