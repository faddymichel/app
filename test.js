// App — tests
// run with `node --test`

import test from 'node:test';
import assert from 'node:assert/strict';

import App from './index.js';

// apps are built from an options object holding an optional name and a manifest
// the name roots every path the app builds

const create = ( manifest, name = 'app' ) => new App ( { name, manifest } );

// construction

test ( 'constructor rejects non-object manifests', () => {

assert .throws ( () => new App ( { manifest: null } ), TypeError );
assert .throws ( () => new App ( {} ), TypeError );
assert .throws ( () => new App ( { manifest: () => {} } ), TypeError );
assert .throws ( () => new App ( { manifest: class {} } ), TypeError );
assert .throws ( () => new App ( { manifest: 'manifest' } ), TypeError );
assert .throws ( () => new App ( { manifest: 42 } ), TypeError );
assert .throws ( () => new App ( { manifest: Symbol () } ), TypeError );
assert .throws ( () => new App ( { manifest: true } ), TypeError );

} );

test ( 'constructor rejects a name that is not a non-empty string', () => {

assert .throws (

() => new App ( { name: '', manifest: {} } ),
{ name: 'TypeError', message: 'name must be a non-empty string' }

);

assert .throws ( () => new App ( { name: 42, manifest: {} } ), TypeError );
assert .throws ( () => new App ( { name: null, manifest: {} } ), TypeError );
assert .throws ( () => new App ( { name: Symbol ( 'app' ), manifest: {} } ), TypeError );

} );

test ( 'constructor rejects a missing options object', () => {

assert .throws ( () => new App (), TypeError );
assert .throws ( () => new App ( null ), TypeError );

} );

test ( 'constructor accepts objects of any class', () => {

assert .ok ( new App ( { manifest: {} } ) instanceof App );
assert .ok ( new App ( { manifest: [] } ) instanceof App );
assert .ok ( new App ( { manifest: Object .create ( null ) } ) instanceof App );
assert .ok ( new App ( { manifest: new ( class {} ) } ) instanceof App );

} );

// the engine

test ( 'the engine is a stable bound function named @faddymichel/app by default', () => {

const app = new App ( { manifest: { $ping: () => 'pong' } } );

assert .equal ( typeof app .$, 'function' );
assert .equal ( app .$, app .$ );
assert .equal ( app .$ .name, '@faddymichel/app' );

const { $ } = app;

assert .equal ( $ ( 'ping' ), 'pong' );

} );

test ( 'the app name is given at construction and roots every path', () => {

const app = new App ( {

name: 'app',
manifest: { $here: ( { $ } ) => $ .name }

} );

assert .equal ( app .$ .name, 'app' );
assert .equal ( app .$ ( 'here' ), 'app' );

} );

test ( 'service names must be strings', () => {

const app = create ( { $ping: () => 'pong' } );

assert .throws (

() => app .$ ( 42 ),
{ name: 'TypeError', message: "Couldn't process request at app: service name must be a string. Provided is of type number" }

);

assert .throws ( () => app .$ ( Symbol ( 'ping' ) ), TypeError );
assert .throws ( () => app .$ ( null ), TypeError );

} );

// primitive services

test ( 'primitive services are returned as they are', () => {

const symbol = Symbol ( 'token' );

const app = create ( {

$version: '1.0.0',
$port: 8080,
$debug: false,
$huge: 9007199254740993n,
$token: symbol

} );

assert .equal ( app .$ ( 'version' ), '1.0.0' );
assert .equal ( app .$ ( 'port' ), 8080 );
assert .equal ( app .$ ( 'debug' ), false );
assert .equal ( app .$ ( 'huge' ), 9007199254740993n );
assert .equal ( app .$ ( 'token' ), symbol );

} );

// function services

test ( 'function services are called with the manifest as this', () => {

const manifest = { $self () { return this } };

const app = create ( manifest );

assert .equal ( app .$ ( 'self' ), manifest );

} );

test ( 'function services receive the context then the arguments', () => {

const app = create ( {

$sum: ( context, ... numbers ) => numbers .reduce ( ( a, b ) => a + b, 0 ),
$context: context => context

} );

assert .equal ( app .$ ( 'sum', 1, 2, 3 ), 6 );
assert .equal ( app .$ ( 'sum' ), 0 );

const context = app .$ ( 'context' );

assert .ok ( Object .isFrozen ( context ) );
assert .equal ( typeof context .$, 'function' );
assert .ok ( Array .isArray ( context .path ) );

} );

test ( 'class services are constructed', () => {

class Counter {

constructor ( { path }, start = 0 ) {

this .path = path;
this .value = start;

};

increment () { return ++ this .value };

};

const app = create ( { $counter: Counter } );

const counter = app .$ ( 'counter', 10 );

assert .ok ( counter instanceof Counter );
assert .equal ( counter .increment (), 11 );
assert .deepEqual ( counter .path, [ 'app' ] );

} );

test ( 'functions with an unwritable prototype are constructed', () => {

function Legacy ( context, value ) { this .value = value };

Object .defineProperty ( Legacy, 'prototype', { writable: false } );

const app = create ( { $legacy: Legacy } );

assert .equal ( app .$ ( 'legacy', 7 ) .value, 7 );

} );

test ( 'arrow functions are called, never constructed', () => {

const app = create ( { $arrow: ( context, value ) => value } );

assert .equal ( app .$ ( 'arrow', 'ok' ), 'ok' );

} );

test ( 'functions are never walked into as manifests', () => {

const service = () => 'called';

service .$inner = { $ping: () => 'pong' };

const app = create ( { $service: service } );

assert .equal ( app .$ ( 'service', 'inner', 'ping' ), 'called' );

} );

// object services

test ( 'object services are nested manifests', () => {

const app = create ( {

$math: {

$add: ( context, a, b ) => a + b,
$mul: ( context, a, b ) => a * b,

$vector: { $length: ( context, x, y ) => Math .hypot ( x, y ) }

}

} );

assert .equal ( app .$ ( 'math', 'add', 2, 3 ), 5 );
assert .equal ( app .$ ( 'math', 'mul', 2, 3 ), 6 );
assert .equal ( app .$ ( 'math', 'vector', 'length', 3, 4 ), 5 );

} );

test ( 'numeric looking names do not break paths', () => {

const app = create ( { $2: { $path: ( { path } ) => path } } );

assert .deepEqual ( app .$ ( '2', 'path' ), [ 'app', '2' ] );

} );

test ( 'a manifest may reference itself', () => {

const manifest = { $ping: () => 'pong' };

manifest .$self = manifest;

const app = create ( manifest );

assert .equal ( app .$ ( 'self', 'self', 'ping' ), 'pong' );

} );

test ( 'a nested manifest may have a null prototype', () => {

const inner = Object .create ( null );

inner .$ping = () => 'pong';

const app = create ( { $inner: inner } );

assert .equal ( app .$ ( 'inner', 'ping' ), 'pong' );

// such a manifest holds no main service either, and says so like any other

assert .throws (

() => app .$ ( 'inner', 'nope' ),
{ name: 'ReferenceError', message: 'App at app/inner provides no service named "nope"' }

);

} );

test ( 'the $ prefix keeps object builtins out of the way', () => {

const app = create ( {

$constructor: () => 'built',
$toString: () => 'printed',
$hasOwnProperty: () => 'owned',

$inner: { $constructor: () => 'inner built' }

} );

assert .equal ( app .$ ( 'constructor' ), 'built' );
assert .equal ( app .$ ( 'toString' ), 'printed' );
assert .equal ( app .$ ( 'hasOwnProperty' ), 'owned' );
assert .equal ( app .$ ( 'inner', 'constructor' ), 'inner built' );

// a builtin the manifest does not hold as a service is missing like any other name

assert .throws (

() => app .$ ( 'valueOf' ),
{ name: 'ReferenceError', message: 'App at app provides no service named "valueOf"' }

);

assert .throws ( () => app .$ ( 'prototype' ), ReferenceError );

} );

test ( 'subapps are cached per manifest object', () => {

let spawns = 0;

class Counted extends App {

spawn ( options ) { spawns ++; return new Counted ( options ) };

};

const app = new Counted ( {

name: 'app',
manifest: { $inner: { $ping: () => 'pong' } }

} );

assert .equal ( app .$ ( 'inner', 'ping' ), 'pong' );
assert .equal ( app .$ ( 'inner', 'ping' ), 'pong' );
assert .equal ( spawns, 1 );

} );

test ( 'a subapp is named after the service holding it', () => {

const spawned = [];

class Named extends App {

spawn ( options ) {

const subapp = new Named ( options );

spawned .push ( subapp );

return subapp;

};

};

const app = new Named ( {

name: 'app',
manifest: { $inner: { $deep: { $ping: () => 'pong' } } }

} );

assert .equal ( app .$ ( 'inner', 'deep', 'ping' ), 'pong' );
assert .deepEqual ( spawned .map ( ( { $ } ) => $ .name ), [ 'inner', 'deep' ] );

// a subapp used on its own reports its own name

assert .throws (

() => spawned [ 0 ] .$ ( 'nope' ),
{ name: 'ReferenceError', message: 'App at inner provides no service named "nope"' }

);

} );

test ( 'a cycle resolves back to the very same apps', () => {

let spawns = 0;

class Counted extends App {

spawn ( options ) { spawns ++; return new Counted ( options ) };

};

const a = { $ping: () => 'pong' };
const b = { $a: a };

a .$b = b;

const app = new Counted ( { name: 'app', manifest: a } );

assert .equal ( app .$ ( 'b', 'a', 'b', 'a', 'ping' ), 'pong' );

// the cache is filled lazily, so the app built on `a` is not an entry of it:
// the walk spawns one app for `b` and one for `a`, then loops over those two forever

assert .equal ( spawns, 2 );
assert .equal ( app .$ ( 'b', 'a', 'b', 'a', 'ping' ), 'pong' );
assert .equal ( spawns, 2 );

} );

// the cache

test ( 'constructor rejects a cache that is not a WeakMap', () => {

assert .throws ( () => new App ( { manifest: {}, cache: null } ), TypeError );
assert .throws ( () => new App ( { manifest: {}, cache: new Map } ), TypeError );
assert .throws ( () => new App ( { manifest: {}, cache: {} } ), TypeError );
assert .throws ( () => new App ( { manifest: {}, cache: WeakMap } ), TypeError );

} );

test ( 'an app never registers itself in the cache', () => {

const manifest = { $ping: () => 'pong' };
const cache = new WeakMap;

const app = new App ( { name: 'app', manifest, cache } );

// a manifest enters the cache only when it is reached as a nested one

assert .equal ( cache .get ( manifest ), undefined );

// so two apps may be built on the same manifest and the same cache without either evicting the other

const other = new App ( { name: 'other', manifest, cache } );

assert .equal ( app .$ ( 'ping' ), 'pong' );
assert .equal ( other .$ ( 'ping' ), 'pong' );
assert .equal ( cache .get ( manifest ), undefined );

} );

test ( 'apps built on one cache share their subapps', () => {

const inner = { $ping: () => 'pong' };
const cache = new WeakMap;

const a = new App ( { name: 'a', manifest: { $inner: inner }, cache } );
const b = new App ( { name: 'b', manifest: { $inner: inner }, cache } );

assert .equal ( a .$ ( 'inner', 'ping' ), 'pong' );

const subapp = cache .get ( inner );

assert .ok ( subapp instanceof App );
assert .equal ( b .$ ( 'inner', 'ping' ), 'pong' );
assert .equal ( cache .get ( inner ), subapp );

} );

test ( 'spawn receives the cache of the tree', () => {

const received = [];

class Tracked extends App {

spawn ( options ) { received .push ( options ); return new Tracked ( options ) };

};

const app = new Tracked ( {

name: 'app',
manifest: { $inner: { $deep: { $ping: () => 'pong' } } }

} );

assert .equal ( app .$ ( 'inner', 'deep', 'ping' ), 'pong' );
assert .equal ( received .length, 2 );
assert .ok ( received [ 0 ] .cache instanceof WeakMap );
assert .equal ( received [ 0 ] .cache, received [ 1 ] .cache );

} );

test ( 'an app handed back by a spawn override keeps its own cache', () => {

let spawns = 0;

const inner = { $ping: () => 'pong' };
const library = { $inner: inner };

class Counted extends App {

spawn ( options ) { spawns ++; return new Counted ( options ) };

};

const shared = new Counted ( { name: 'shared', manifest: library } );

assert .equal ( shared .$ ( 'inner', 'ping' ), 'pong' );
assert .equal ( spawns, 1 );

class Host extends Counted {

spawn ( options ) { return options .manifest === library ? shared : super .spawn ( options ) };

};

const host = new Host ( { name: 'host', manifest: { $library: library } } );

assert .equal ( host .$ ( 'library', 'inner', 'ping' ), 'pong' );

// the adopted app still resolves `inner` in the cache it was built with

assert .equal ( spawns, 1 );
assert .equal ( shared .$ ( 'inner', 'ping' ), 'pong' );
assert .equal ( spawns, 1 );

} );

// inheritance

test ( 'inherited properties are services too', () => {

class Services {

$ping () { return 'pong' };

};

assert .equal ( create ( new Services ) .$ ( 'ping' ), 'pong' );

const base = { $ping: () => 'pong' };

assert .equal ( create ( Object .create ( base ) ) .$ ( 'ping' ), 'pong' );

} );

// the context

test ( 'the context engine reaches siblings by their bare name', () => {

const app = create ( {

$host: 'root',

$server: {

$url ( { $ } ) { return `http://${ $ ( 'host' ) }:${ $ ( 'port' ) }` },

$host: 'localhost',
$port: 8080

}

} );

assert .equal ( app .$ ( 'server', 'url' ), 'http://localhost:8080' );

} );

test ( 'the context engine is named after the current path', () => {

const app = create ( {

$here ( { $ } ) { return $ .name },

$deep: { $here ( { $ } ) { return $ .name } }

} );

assert .equal ( app .$ ( 'here' ), 'app' );
assert .equal ( app .$ ( 'deep', 'here' ), 'app/deep' );

} );

test ( 'the context path is a plain array copy', () => {

const app = create ( {

$deep: { $deeper: { $path: ( { path } ) => path } }

} );

const path = app .$ ( 'deep', 'deeper', 'path' );

assert .ok ( Array .isArray ( path ) );
assert .equal ( path .constructor, Array );
assert .deepEqual ( path, [ 'app', 'deep', 'deeper' ] );

path .push ( 'forged' );

assert .deepEqual ( app .$ ( 'deep', 'deeper', 'path' ), [ 'app', 'deep', 'deeper' ] );

} );

test ( 'the path cannot be forged from the outside', () => {

const app = create ( { $path: ( { path } ) => path } );

assert .throws (

() => app .$ ( [ 'forged' ], 'path' ),
{ name: 'TypeError', message: "Couldn't process request at app: service name must be a string. Provided is of type object" }

);

} );

// the default service

test ( 'the default service catches missing ones with the whole argument list', () => {

const app = create ( {

$ ( context, ... argumentList ) { return argumentList },

$ping: () => 'pong'

} );

assert .equal ( app .$ ( 'ping' ), 'pong' );
assert .deepEqual ( app .$ ( 'pong' ), [ 'pong' ] );
assert .deepEqual ( app .$ ( 'route', 1, 2 ), [ 'route', 1, 2 ] );
assert .deepEqual ( app .$ (), [] );

} );

test ( 'the default service is requested by an empty or missing name', () => {

const app = create ( { $: () => 'default' } );

assert .equal ( app .$ (), 'default' );
assert .equal ( app .$ ( '' ), 'default' );
assert .equal ( app .$ ( '   ' ), 'default' );
assert .equal ( app .$ ( undefined ), 'default' );

} );

test ( 'a missing name is read as the empty name', () => {

const app = create ( { $: ( context, ... argv ) => argv } );

assert .deepEqual ( app .$ (), [] );
assert .deepEqual ( app .$ ( '' ), [] );
assert .deepEqual ( app .$ ( undefined ), [] );
assert .deepEqual ( app .$ ( '', 1, 2 ), [ 1, 2 ] );

} );

test ( 'an empty argument list takes the same route as the empty name', () => {

// an empty call is decided by the name alone, so it walks into a nested default manifest

const router = create ( { $: { $: ( context, ... argv ) => argv } } );

assert .deepEqual ( router .$ (), router .$ ( '' ) );
assert .deepEqual ( router .$ (), [] );

// and reports the missing main service when the manifest holds none

const bare = create ( { $ping: () => 'pong' } );

assert .throws (

() => bare .$ (),
{ name: 'ReferenceError', message: 'App at app provides no main service' }

);

assert .throws (

() => bare .$ ( '' ),
{ name: 'ReferenceError', message: 'App at app provides no main service' }

);

} );

test ( 'the default service may be a nested manifest', () => {

const app = create ( { $: { $ping: () => 'pong' } } );

assert .equal ( app .$ ( '', 'ping' ), 'pong' );

} );

test ( 'a nested default manifest keeps the path of its parent', () => {

const spawned = [];

class Named extends App {

spawn ( options ) {

const subapp = new Named ( options );

spawned .push ( subapp );

return subapp;

};

};

const app = new Named ( {

name: 'app',
manifest: { $: { $ping: () => 'pong', $path: ( { path } ) => path } }

} );

assert .equal ( app .$ ( '', 'ping' ), 'pong' );
assert .deepEqual ( app .$ ( '', 'path' ), [ 'app' ] );

// reached as the default service, the subapp takes the name of the app holding it

assert .deepEqual ( spawned .map ( ( { $ } ) => $ .name ), [ 'app' ] );

} );

test ( 'a nested default manifest is reached without a name', () => {

const app = create ( { $: { $: ( context, ... argv ) => argv } } );

assert .deepEqual ( app .$ (), [] );
assert .deepEqual ( app .$ ( '' ), [] );

} );

test ( 'a nested default manifest catches missing names as a router', () => {

const app = create ( {

$: {

$list: ( context, ... argv ) => [ 'list', ... argv ],

$ ( { path }, name ) { return `${ path .join ( '/' ) }:${ name }` }

},

$ping: () => 'pong'

} );

assert .equal ( app .$ ( 'ping' ), 'pong' );
assert .deepEqual ( app .$ ( 'list', 1, 2 ), [ 'list', 1, 2 ] );
assert .equal ( app .$ ( 'unknown', 3 ), 'app:unknown' );

} );

test ( 'the main service is read once per request', () => {

let reads = 0;

const app = create ( {

get $ () { reads ++; return ( context, ... argv ) => argv }

} );

assert .deepEqual ( app .$ ( 'unknown', 1 ), [ 'unknown', 1 ] );
assert .equal ( reads, 1 );

reads = 0;

assert .deepEqual ( app .$ ( '', 1 ), [ 1 ] );
assert .equal ( reads, 1 );

reads = 0;

assert .deepEqual ( app .$ (), [] );
assert .equal ( reads, 1 );

} );

test ( 'a default manifest is read once when it catches a missing name', () => {

let reads = 0;

const router = { $ ( context, name ) { return `routed:${ name }` } };

const app = create ( {

get $ () { reads ++; return router }

} );

assert .equal ( app .$ ( 'unknown' ), 'routed:unknown' );
assert .equal ( reads, 1 );

} );

// missing services

test ( 'undefined and null services are missing', () => {

const app = create ( { $nothing: null, $nada: undefined } );

assert .throws (

() => app .$ ( 'nothing' ),
{ name: 'ReferenceError', message: 'App at app provides no service named "nothing"' }

);

assert .throws ( () => app .$ ( 'nada' ), ReferenceError );
assert .throws ( () => app .$ ( 'unknown' ), ReferenceError );
assert .throws ( () => app .$ (), ReferenceError );

} );

test ( 'a missing nested service reports its path', () => {

const app = create ( { $math: { $add: ( context, a, b ) => a + b } } );

assert .throws (

() => app .$ ( 'math', 'div', 6, 3 ),
{ name: 'ReferenceError', message: 'App at app/math provides no service named "div"' }

);

} );

// spawn

test ( 'spawn returns an App by default', () => {

assert .ok ( create ( {} ) .spawn ( { manifest: {} } ) instanceof App );

} );

test ( 'spawn is overridable for subclasses', () => {

class LoggedApp extends App {

#logger;

constructor ( { name, manifest, cache, logger } ) {

super ( { name, manifest, cache } );

this .#logger = logger;

};

get logger () { return this .#logger };

spawn ( options ) { return new LoggedApp ( { ... options, logger: this .#logger } ) };

};

const logs = [];

const app = new LoggedApp ( {

name: 'app',
manifest: { $inner: { $spy ( { $ } ) { return $ } } },
logger: logs

} );

assert .equal ( app .$ ( 'inner', 'spy' ) .name, 'app/inner' );
assert .equal ( app .spawn ( { manifest: {} } ) .logger, logs );

} );

test ( 'spawn must return an App', () => {

class Broken extends App {

spawn () { return {} };

};

assert .throws (

() => new Broken ( { name: 'app', manifest: { $inner: { $ping: () => 'pong' } } } ) .$ ( 'inner', 'ping' ),
{ name: 'TypeError', message: "Couldn't process request at app/inner: spawn must return an App" }

);

} );

test ( 'a spawn that returns no App reports the path that reached the manifest', () => {

class Broken extends App {

spawn () { return {} };

};

const app = new Broken ( { name: 'app', manifest: { $math: { $vector: { $ping: () => 'pong' } } } } );

assert .throws (

() => app .$ ( 'math', 'vector', 'ping' ),
{ name: 'TypeError', message: "Couldn't process request at app/math: spawn must return an App" }

);

} );

test ( 'spawn must return an App wrapping the manifest it was given', () => {

const inner = { $ping: () => 'pong' };
const other = { $ping: () => 'other' };

class Wrong extends App {

spawn ( { name, cache } ) { return new App ( { name, manifest: other, cache } ) };

};

const app = new Wrong ( { name: 'app', manifest: { $inner: inner } } );

assert .throws (

() => app .$ ( 'inner', 'ping' ),
{ name: 'TypeError', message: "Couldn't process request at app/inner: spawn must return an App wrapping the manifest it was given" }

);

} );

test ( 'an app wrapping another manifest is neither cached nor rewritten', () => {

const inner = { $ping: () => 'pong' };
const other = { $ping: () => 'other' };
const cache = new WeakMap;

const stranger = new App ( { name: 'stranger', manifest: other } );

class Wrong extends App {

spawn () { return stranger };

};

const app = new Wrong ( { name: 'app', manifest: { $inner: inner }, cache } );

assert .throws ( () => app .$ ( 'inner', 'ping' ), TypeError );

// the rejected app still wraps the manifest it was built on, and nothing was cached for `inner`

assert .equal ( stranger .$ ( 'ping' ), 'other' );
assert .equal ( cache .get ( inner ), undefined );

} );

// a small application

test ( 'a small application works end to end', () => {

const items = [];

const app = new App ( {

name: 'app',

manifest: {

$name: 'todo',

$todo: {

$add ( { $ }, title ) {

const list = $ ( 'list' );

list .push ( { title, done: false } );

return list .length;

},

$done ( { $ }, index ) {

$ ( 'list' ) [ index ] .done = true;

return true;

},

$list: () => items,

$ ( { path }, name ) {

throw new ReferenceError ( `no todo action '${ name }' at [${ path }]` );

}

}

}

} );

assert .equal ( app .$ ( 'name' ), 'todo' );
assert .equal ( app .$ ( 'todo', 'add', 'write docs' ), 1 );
assert .equal ( app .$ ( 'todo', 'done', 0 ), true );
assert .deepEqual ( app .$ ( 'todo', 'list' ), [ { title: 'write docs', done: true } ] );

assert .throws (

() => app .$ ( 'todo', 'drop', 0 ),
{ name: 'ReferenceError', message: "no todo action 'drop' at [app,todo]" }

);

} );

