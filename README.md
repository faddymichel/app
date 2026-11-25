# App

An app is a function.

Other JS frameworks build graphical user interfaces. `App` builds the app itself: a tree of subapps where every node is a plain function you can call, pass around, or hand to a foreign app so it can talk to yours.

Write the logic of your system once, as one app. Then give its function to a command-line app, to a browser app, to an HTTP server, to a test runner — none of them need to know anything but how to call a function.

## A taste

**The app** — the whole logic of the system, written once, knowing nothing about screens, sockets or terminals:

```js
import App from './index.js';

const notes = new App ( { name: 'notes', manifest: {

  // plain properties are private: only the services below can reach them

  items: new Map,
  sequence: 0,

  $add ( context, title, body = '' ) {

    const id = String ( ++ this .sequence );

    this .items .set ( id, { id, title, body } );

    return id;

  },

  $get ( context, id ) { return this .items .get ( id ) ?? null },
  $list () { return [ ... this .items .values () ] },
  $remove ( context, id ) { return this .items .delete ( id ) },

  // the main service answers a bare call, and catches whatever name it does not know

  $ ( { fallback, path }, name ) {

    if ( fallback )
      throw new ReferenceError ( `${ path .join ( '/' ) }: unknown command "${ name }"` );

    return 'notes: add | get | list | remove';

  },

} } );

export default notes .$;
```

**A command-line app** — it needs nothing but a function:

```js
import notes from './notes.js';

const cli = $ => {

  try { console .log ( JSON .stringify ( $ ( ... process .argv .slice ( 2 ) ), null, 2 ) ) }
  catch ( error ) { console .error ( error .message ), process .exitCode = 1 }

};

cli ( notes );
```

```sh
node cli.js add milk 'two bottles'   # "1"
node cli.js list                     # [ { "id": "1", "title": "milk", ... } ]
node cli.js                          # "notes: add | get | list | remove"
```

**A little server** — the URL path is the argument list:

```js
import { createServer } from 'node:http';
import notes from './notes.js';

const serve = $ => createServer ( ( request, response ) => {

  const argv = request .url .split ( '/' ) .filter ( Boolean ) .map ( decodeURIComponent );

  try {

    const answer = $ ( ... argv );

    response .writeHead ( 200, { 'content-type': 'application/json' } );
    response .end ( JSON .stringify ( answer ?? null ) );

  }

  catch ( error ) {

    response .writeHead ( error instanceof ReferenceError ? 404 : 400 );
    response .end ( error .message );

  };

} );

serve ( notes ) .listen ( 8080 );
```

**A little web client** — a remote app is still just a function, so it grafts onto a local tree as any other branch:

```js
import App from './index.js';

const remote = ( ... argv ) =>
  fetch ( '/' + argv .map ( encodeURIComponent ) .join ( '/' ) ) .then ( answer => answer .json () );

const ui = new App ( { name: 'ui', manifest: {

  // the server's app, reachable as a nameless branch of this one

  $notes: { $: ( context, ... argv ) => remote ( ... argv ) },

  async $render ( { $ } ) {

    document .body .innerHTML = ( await $ ( 'notes', 'list' ) )
      .map ( note => `<li>${ note .title }</li>` ) .join ( '' );

  },

} } );

await ui .$ ( 'notes', 'add', 'eggs' );
await ui .$ ( 'render' );
```

Three hosts, one app, zero glue: every one of them only ever learned how to call a function.

## The manifest

An app wraps a *manifest*: any non-null, non-function object, of any class.

Every property named with a leading `$` is a **service**. Everything else is private data, reachable only from inside the app, because a function service is called with `this` bound to the manifest.

```js
const todo = {

  items: [],

  $add ( context, text ) { return this .items .push ( text ) },
  $list () { return [ ... this .items ] },

};

const app = new App ( { name: 'todo', manifest: todo } );
```

Inherited properties count as services too, so a manifest can be a class instance and its methods are the services.

## The engine

`app .$` is the engine: a bound function named after the app. It is the only way in, so the manifest and the tree cache stay private.

```js
app .$ ( 'add', 'milk' );   // 1
app .$ ( 'list' );          // [ 'milk' ]
```

The first argument is the service name, the rest are its arguments. Hand `app .$` to anyone: it is a plain function.

```js
const cli = $ => $ ( ... process .argv .slice ( 2 ) );

cli ( app .$ );
```

## What a service value means

* **primitive (string, number, bigint, boolean, symbol)** — returns it as is.
* **function** — calls it: `service .call ( manifest, context, ... rest )`.
* **object (including arrays and class instances)** — treats it as the manifest of a **subapp** and forwards the rest of the call to it.
* **`undefined` or `null`, or absent** — **missing**, see fallback below.

## Trees

A service holding an object is a branch. Calls walk down it, one name per level.

```js
const system = new App ( { name: 'system', manifest: {

  $version: '1.0.0',
  $todo: todo,

} } );

system .$ ( 'version' );             // '1.0.0'
system .$ ( 'todo', 'add', 'eggs' ); // 2
```

Subapps are built on first use and cached per manifest object in a `WeakMap` shared by the whole tree, so the same manifest always answers as the same app, with the same state and identity.

* `app .name` — the label, and the first segment of every path.
* `app .root` — the app at the root of the tree; an app built without `root` is its own root and owns the cache.

## The main service

The service named `''` — the property `$` — is the **main service**. It answers a call with no name:

```js
app .$ ();   // calls manifest .$
```

It also catches any call for a missing service, receiving the **full** argument list, the asked-for name first, and `context .fallback === true`:

```js
const router = {

  $ ( { fallback, path }, name, ... rest ) {

    if ( fallback )
      return `${ path .join ( '/' ) }: no route named "${ name }"`;

    return 'welcome';

  },

};
```

A nameless branch adds no segment to the path and the subapp inherits the name of the app holding it.

## The context

A function service is called with a frozen context as its first argument:

* `context .$` — the engine of the app, bound to the current route, for calling siblings while keeping the path:
  ```js
  $total ( { $ } ) { return $ ( 'list' ) .length }
  ```
* `context .path` — an array of the segments walked to reach this call, e.g. `[ 'system', 'todo' ]`.
* `context .fallback` — `true` only when the main service is catching a request for a missing service.

Both `$` and `path` are built on first read, so a service that only reads its arguments costs nothing extra.

## Errors

* `TypeError` — `name` is not a non-empty string, `manifest` is not a non-function object, `root` is not an `App`, or a requested service name is not a string.
* `ReferenceError` — `App at <path> provides no main service`, or `App at <path> provides no service named "<name>"`.

Every message carries the path, so you always know where the call died.

## Extending

Subapps are built by `spawn ( { name, manifest, root } )`, which calls `new this .constructor ( options )`. Subclass freely:

```js
class Logged extends App {

  $ = ( ... argv ) => ( console .log ( this .name, argv ), super .$ ( ... argv ) );

};
```

If your subclass changes the constructor signature, override `spawn` so new subapps get what that constructor needs. A spawned app is adopted only if it is an `App`, wraps the very manifest it was given, and shares the root of the tree it was spawned for — otherwise the call throws.

## License

The Unlicense.
