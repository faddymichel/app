# App

A tiny dispatcher that turns a plain object — the **manifest** — into a callable tree of services.

* zero dependencies, one default export, one public entry point: `app .$`
* a service is any manifest property whose name starts with `$`
* nesting is just objects inside objects, resolved lazily and memoized per tree
* Author: Faddy Michel — License: The Unlicense

```js
import App from './index.js';
```

## 30 seconds

```js
const api = new App ( { name: 'api', manifest: {

$version: '1.4.0',                                // primitive: returned as is

$hello ( context, who ) { return `hi ${ who }` }, // function: called

$users: {                                         // object: nested app

$get ( context, id ) { return { id } }

},

$ ( context, name ) {                             // main service: catches the rest
throw new Error ( `unknown service: ${ name }` );
}

} } );

api .$ ( 'version' );         // '1.4.0'
api .$ ( 'hello', 'world' );  // 'hi world'
api .$ ( 'users', 'get', 7 ); // { id: 7 }
api .$ ( 'nope' );            // Error: unknown service: nope
```

## Constructor

`new App ( { name, manifest, root } )`

* `name` — optional string, defaults to `'app'`, must be non-empty; it is the function name of the engine and the first segment of every path
* `manifest` — required; any non-null, non-function object, of any class, with or without a prototype chain
* `root` — optional `App`; leave it out to start a new tree, pass one to join an existing tree (the engine does this for you when it spawns subapps)

Throws `TypeError` when `name` is not a non-empty string, when `manifest` is not an object, or when `root` is not an `App`.

## Instance API

* `app .$` — the engine: a bound, named function, the only way to call services; safe to detach (`const $ = app .$`)
* `app .name` — the label the app was built with
* `app .root` — the app at the root of the tree; an app that started its own tree answers itself
* `app .spawn ( options )` — builds subapps, `new this .constructor ( options )` by default; override it when your subclass changes the constructor signature

Everything else — the manifest, the cache, the path logic — is private.

## Service kinds

What the engine does with the value it finds at `manifest [ '$' + name ]`:

* `boolean`, `number`, `bigint`, `string`, `symbol` — returned as is, never called
* `function` — called as `service .call ( manifest, context, ... argv )`, so `this` is the manifest (private fields and sibling methods work) and the first parameter is always the context
* non-null `object` — treated as the manifest of a subapp; the rest of the arguments are forwarded to it
* `undefined` or `null` — treated as **missing**: the main service catches the call, otherwise a `ReferenceError` is thrown

Own and inherited properties are both services, so prototype chains give you defaults for free.

## Call protocol

`app .$ ( name, ... argv )`

* `name` must be a string, or be left out entirely — anything else throws `TypeError`
* a missing `name` means the empty name, which is the **main service**, the `$` property
* lookup is a single read of `'$' + name` on the manifest, including inherited properties
* when the value is missing and `name` is not empty, the main service is called instead with the **whole** argument list (`name` first) and `context .fallback === true`
* when nothing can answer, you get a `ReferenceError`

## Context

The frozen object handed to every function service as its first argument:

* `context .$` — an engine bound to the current app and path; call siblings with it: `context .$ ( 'other', ... argv )`; its function name is the joined path, handy in stack traces
* `context .path` — a fresh array copy of the path segments leading to the app that holds this service
* `context .fallback` — `true` only when this main service is catching a request for a service that was missing; `false` when it was asked for directly

It is built lazily: a service that only reads its arguments costs nothing extra.

## Paths

* a path starts with the root app's `name`
* every **named** object branch pushes its name onto the path
* function services push nothing: `context .path` is the path of the app holding them
* an object sitting on the main service (`$`) pushes nothing either and keeps the parent's name
* paths only ever appear in error messages, `context .path` and the name of `context .$`
* paths cannot be forged from outside: the internal path class is private, so passing an array as the first argument is just a bad service name

## Caching and identity

* each tree owns one `WeakMap` from manifest object to app, created by the root and shared by every branch
* the root registers its own manifest, so a branch pointing back at it resolves to the root app itself
* the same manifest object mounted in two places resolves to the same subapp instance (its `name` comes from the first mount, its path always comes from the current call)
* subapps are only built on first use, never at construction time

## Errors

* `TypeError: name must be a non-empty string`
* `TypeError: manifest must be a non-function object of any class`
* `TypeError: root must be an App`
* `TypeError: Couldn't process request at <path>: service name must be a string. Provided is of type <type>`
* `TypeError: Couldn't process request at <path>: spawn must return an App`
* `TypeError: Couldn't process request at <path>: spawn must return an App wrapping the manifest it was given`
* `TypeError: Couldn't process request at <path>: spawn must return an App rooted in the tree it was spawned for`
* `ReferenceError: App at <path> provides no main service`
* `ReferenceError: App at <path> provides no service named "<name>"`

## Subclassing

Keep the `{ name, manifest, root }` signature and your subclass inherits the whole tree for free. Change it, and override `spawn`:

```js
class Traced extends App {

#logger;

constructor ( { name, manifest, root, logger } ) {

super ( { name, manifest, root } );

this .#logger = logger;

};

spawn ( options ) { return new this .constructor ( { ... options, logger: this .#logger } ) };

};

const app = new Traced ( { name: 'api', manifest, logger: console } );
```

`spawn` must return an `App` that wraps the manifest it was given and that is rooted in the same tree — the engine checks all three and refuses anything else.

## Recipes

### Configuration tree

```js
const config = new App ( { name: 'config', manifest: {

$port: Number ( process .env .PORT ?? 8080 ),
$host: process .env .HOST ?? '0.0.0.0',

$database: {

$url: process .env .DATABASE_URL,
$pool: 10

}

} } );

config .$ ( 'port' );                 // 8080
config .$ ( 'database', 'url' );      // 'postgres://…'
```

### HTTP router, with ids caught by the main service

```js
const router = new App ( { name: 'api', manifest: {

$users: {

$search ( context, query ) { return database .users .search ( query ) },

$ ( context, id ) {

// '/users'      -> no name at all, fallback is false
// '/users/42'   -> '42' was not a service, fallback is true

return context .fallback
? database .users .find ( Number ( id ) )
: database .users .all ();

}

},

$ ( context, name ) { throw Object .assign ( new Error ( `no route for "${ name }"` ), { status: 404 } ) }

} } );

server .on ( 'request', ( request, response ) => {

const segments = new URL ( request .url, 'http://host' ) .pathname .split ( '/' ) .filter ( Boolean );

try { response .end ( JSON .stringify ( router .$ ( ... segments ) ) ) }

catch ( error ) {

response .statusCode = error .status ?? 500;
response .end ( error .message );

};

} );
```

### Service container with lazy singletons

A manifest can be a class instance, so private state stays private and `this` is the container itself:

```js
class Container {

#database;

$config = { $url: process .env .DATABASE_URL, $pool: 10 };

$database ( context ) {

return this .#database ??= new Database (

context .$ ( 'config', 'url' ),
context .$ ( 'config', 'pool' )

);

};

$users ( context ) { return new UserRepository ( context .$ ( 'database' ) ) };

};

const services = new App ( { name: 'services', manifest: new Container } );

await services .$ ( 'users' ) .find ( 1 );
```

### Translations with a fallback locale

An object on the main service delegates the **whole** request, path untouched:

```js
const english = { $greeting: 'Hello', $bye: 'Bye' };
const french  = { $greeting: 'Bonjour', $: english };

const i18n = new App ( { name: 'i18n', manifest: { $en: english, $fr: french } } );

i18n .$ ( 'fr', 'greeting' ); // 'Bonjour'
i18n .$ ( 'fr', 'bye' );      // 'Bye'   — caught by the fallback locale
```

### Settings with defaults on the prototype

```js
const defaults = { $theme: 'light', $pageSize: 20, $beta: false };

const preferences = Object .create ( defaults );

preferences .$theme = 'dark';

const settings = new App ( { name: 'settings', manifest: preferences } );

settings .$ ( 'theme' );    // 'dark'      — own
settings .$ ( 'pageSize' ); // 20          — inherited
```

### CLI dispatch

```js
const cli = new App ( { name: 'cli', manifest: {

$build ( context, ... argv ) { return build ( argv ) },
$test ( context, ... argv ) { return test ( argv ) },

$ ( context, name ) {

console .error ( name ? `unknown command: ${ name }` : 'usage: cli <build|test> [options]' );

process .exitCode = 1;

}

} } );

cli .$ ( ... process .argv .slice ( 2 ) );
```

## Gotchas

* the `$` prefix lives in the manifest only — you ask for `'users'`, the engine reads `$users`
* the `$` property is the main service, the service with the empty name
* function services are never sub-manifests; nest with plain objects or class instances
* always skip the context: `function ( context, ... yourArguments )`; arrow functions work too, they just lose `this`
* a service holding `undefined` or `null` is missing, so a value you want to return as `null` must come from a function
* arrays are objects: `$tags: [ 'a', 'b' ]` becomes a subapp, not a value — return arrays from functions instead
* never mount an `App` instance as a service value, mount the manifest it wraps
* service names must be strings: numeric route segments are caught by the main service with `context .fallback === true`
* the engine is bound and the context is frozen, so both can be passed around safely
* `app .$ ()` and `app .$ ( '' )` both call the main service directly, with `context .fallback === false`
