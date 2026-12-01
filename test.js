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

test ( 'the engine is a stable bound function named app by default', () => {

const app = new App ( { manifest: { $ping: () => 'pong' } } );

assert .equal ( typeof app .$, 'function' );
assert .equal ( app .$, app .$ );
assert .equal ( app .$ .name, 'app' );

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

test ( 'the app name is exposed without reaching into the engine', () => {

const named = new App ( { name: 'service', manifest: {} } );

assert .equal ( named .name, 'service' );
assert .equal ( named .name, named .$ .name );

const unnamed = new App ( { manifest: {} } );

assert .equal ( unnamed .name, 'app' );

} );

test ( 'service names must be strings or registered symbols', () => {

const app = create ( { $ping: () => 'pong' } );

assert .throws (

() => app .$ ( 42 ),
{ name: 'TypeError', message: "Couldn't process request at app: service name must be a string or a registered symbol. Provided is of type number" }

);

assert .throws ( () => app .$ ( null ), TypeError );
assert .throws ( () => app .$ ( {} ), TypeError );
assert .throws ( () => app .$ ( true ), TypeError );

// a symbol names a service instead of breaking the call,
// so an unregistered one is simply missing

assert .throws (

() => app .$ ( Symbol ( 'ping' ) ),
{ name: 'ReferenceError', message: 'App at app provides no service named Symbol(ping)' }

);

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

test ( 'a function service is always called, never constructed', () => {

function plain ( context, value ) { return { value, constructed: this === undefined } };

const app = create ( {

$plain: plain,
$arrow: ( context, value ) => value

} );

assert .equal ( app .$ ( 'plain', 7 ) .value, 7 );
assert .equal ( app .$ ( 'arrow', 'ok' ), 'ok' );

} );

test ( 'a frozen function service is called like any other', () => {

// freezing a function makes its `prototype` unwritable, which used to look like a class

function frozen ( context, value ) { return value };

Object .freeze ( frozen );

const app = create ( { $frozen: frozen } );

assert .equal ( app .$ ( 'frozen', 'ok' ), 'ok' );

} );

test ( 'a class service throws as any class called without new', () => {

class Counter { constructor ( context, start = 0 ) { this .value = start } };

const app = create ( { $counter: Counter } );

assert .throws ( () => app .$ ( 'counter', 10 ), TypeError );

} );

test ( 'a class is provided through a wrapper calling new itself', () => {

class Counter {

constructor ( { path }, start = 0 ) {

this .path = path;
this .value = start;

};

increment () { return ++ this .value };

};

const app = create ( { $counter: ( context, ... argv ) => new Counter ( context, ... argv ) } );

const counter = app .$ ( 'counter', 10 );

assert .ok ( counter instanceof Counter );
assert .equal ( counter .increment (), 11 );
assert .deepEqual ( counter .path, [ 'app' ] );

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
assert .deepEqual ( spawned .map ( ( { name } ) => name ), [ 'inner', 'deep' ] );

// a subapp used on its own reports its own name

assert .throws (

() => spawned [ 0 ] .$ ( 'nope' ),
{ name: 'ReferenceError', message: 'App at inner provides no service named "nope"' }

);

} );

test ( 'a cycle resolves back to the very app that was built', () => {

let spawns = 0;

class Counted extends App {

spawn ( options ) { spawns ++; return new Counted ( options ) };

};

const a = { $ping: () => 'pong' };
const b = { $a: a };

a .$b = b;

const app = new Counted ( { name: 'app', manifest: a } );

assert .equal ( app .$ ( 'b', 'a', 'b', 'a', 'ping' ), 'pong' );

// the root owns its own manifest in the cache it created,
// so the walk spawns one app for `b` alone and loops back on the app the user built

assert .equal ( spawns, 1 );
assert .equal ( app .$ ( 'b', 'a', 'b', 'a', 'ping' ), 'pong' );
assert .equal ( spawns, 1 );

} );

// the tree and its cache

test ( 'constructor rejects a root that is not an App', () => {

assert .throws (

() => new App ( { manifest: {}, root: null } ),
{ name: 'TypeError', message: 'root must be an App' }

);

assert .throws ( () => new App ( { manifest: {}, root: {} } ), TypeError );
assert .throws ( () => new App ( { manifest: {}, root: new WeakMap } ), TypeError );
assert .throws ( () => new App ( { manifest: {}, root: App } ), TypeError );

} );

test ( 'an app given no root starts a tree and owns its manifest in it', () => {

let spawns = 0;

class Counted extends App {

spawn ( options ) { spawns ++; return new Counted ( options ) };

};

const manifest = { $ping: () => 'pong' };

manifest .$self = manifest;

const app = new Counted ( { name: 'app', manifest } );

// the app registered itself on construction, so reaching its own manifest spawns nothing

assert .equal ( app .$ ( 'self', 'self', 'ping' ), 'pong' );
assert .equal ( spawns, 0 );
assert .equal ( app .root, app );

} );

test ( 'two apps built on one manifest start two trees', () => {

let spawns = 0;

class Counted extends App {

spawn ( options ) { spawns ++; return new Counted ( options ) };

};

const inner = { $ping: () => 'pong' };
const manifest = { $inner: inner };

const a = new Counted ( { name: 'a', manifest } );
const b = new Counted ( { name: 'b', manifest } );

// each app created a cache of its own, so neither evicted the other

assert .equal ( a .$ ( 'inner', 'ping' ), 'pong' );
assert .equal ( b .$ ( 'inner', 'ping' ), 'pong' );

assert .equal ( spawns, 2 );
assert .equal ( a .root, a );
assert .equal ( b .root, b );

} );

test ( 'every app of a tree answers the app that started it', () => {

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

assert .equal ( app .root, app );
assert .equal ( app .$ ( 'inner', 'deep', 'ping' ), 'pong' );
assert .deepEqual ( spawned .map ( subapp => subapp .root ), [ app, app ] );

} );

test ( 'spawn receives the root of the tree', () => {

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
assert .equal ( received [ 0 ] .root, app );
assert .equal ( received [ 1 ] .root, app );

} );

test ( 'an app rooted in another tree cannot be adopted', () => {

const inner = { $ping: () => 'pong' };
const library = { $inner: inner };

const shared = new App ( { name: 'shared', manifest: library } );

class Host extends App {

spawn ( options ) { return options .manifest === library ? shared : super .spawn ( options ) };

};

const host = new Host ( { name: 'host', manifest: { $library: library } } );

assert .throws (

() => host .$ ( 'library', 'inner', 'ping' ),
{ name: 'TypeError', message: "Couldn't process request at host/library: spawn must return an App rooted in the tree it was spawned for" }

);

// the refused app keeps working in the tree it started

assert .equal ( shared .$ ( 'inner', 'ping' ), 'pong' );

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
{ name: 'TypeError', message: "Couldn't process request at app: service name must be a string or a registered symbol. Provided is of type object" }

);

} );

test ( 'the context is frozen and holds fallback as its only own property', () => {

const app = create ( { $context: context => context } );

const context = app .$ ( 'context' );

assert .ok ( Object .isFrozen ( context ) );
assert .deepEqual ( Object .keys ( context ), [ 'fallback' ] );

assert .throws ( () => { context .fallback = true }, TypeError );
assert .throws ( () => { context .forged = true }, TypeError );

} );

test ( 'the context engine is built on first read and kept', () => {

const app = create ( {

$context: context => context,
$ping: () => 'pong'

} );

const context = app .$ ( 'context' );

assert .equal ( context .$, context .$ );
assert .equal ( context .$ .name, 'app' );
assert .equal ( context .$ ( 'ping' ), 'pong' );

} );

test ( 'a context built lazily still answers for the call that made it', () => {

const app = create ( {

$deep: {

$context: context => context,
$ping: () => 'pong'

}

} );

// nothing was read during the call, so both members are built now

const context = app .$ ( 'deep', 'context' );

assert .equal ( context .$ .name, 'app/deep' );
assert .equal ( context .$ ( 'ping' ), 'pong' );
assert .deepEqual ( context .path, [ 'app', 'deep' ] );

} );

test ( 'the context path is copied on every read', () => {

const app = create ( { $context: context => context } );

const context = app .$ ( 'context' );

assert .notEqual ( context .path, context .path );
assert .deepEqual ( context .path, context .path );

context .path .push ( 'forged' );

assert .deepEqual ( context .path, [ 'app' ] );

} );

test ( 'the context tells a main service it caught a missing name', () => {

const app = create ( {

$ ( { fallback }, name ) { return { fallback, name } },

$ping: ( { fallback } ) => fallback

} );

assert .equal ( app .$ ( 'ping' ), false );
assert .deepEqual ( app .$ ( 'unknown', 1 ), { fallback: true, name: 'unknown' } );
assert .deepEqual ( app .$ ( '' ), { fallback: false, name: undefined } );
assert .deepEqual ( app .$ (), { fallback: false, name: undefined } );

} );

// the main service

test ( 'the main service catches missing ones with the whole argument list', () => {

const app = create ( {

$ ( context, ... argumentList ) { return argumentList },

$ping: () => 'pong'

} );

assert .equal ( app .$ ( 'ping' ), 'pong' );
assert .deepEqual ( app .$ ( 'pong' ), [ 'pong' ] );
assert .deepEqual ( app .$ ( 'route', 1, 2 ), [ 'route', 1, 2 ] );
assert .deepEqual ( app .$ (), [] );

} );

test ( 'the main service is requested by an empty or missing name', () => {

const app = create ( { $: () => 'main' } );

assert .equal ( app .$ (), 'main' );
assert .equal ( app .$ ( '' ), 'main' );
assert .equal ( app .$ ( '   ' ), 'main' );
assert .equal ( app .$ ( undefined ), 'main' );

} );

test ( 'a missing name is read as the empty name', () => {

const app = create ( { $: ( context, ... argv ) => argv } );

assert .deepEqual ( app .$ (), [] );
assert .deepEqual ( app .$ ( '' ), [] );
assert .deepEqual ( app .$ ( undefined ), [] );
assert .deepEqual ( app .$ ( '', 1, 2 ), [ 1, 2 ] );

} );

test ( 'an empty argument list takes the same route as the empty name', () => {

// an empty call is decided by the name alone, so it walks into a nested main manifest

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

test ( 'the main service may be a nested manifest', () => {

const app = create ( { $: { $ping: () => 'pong' } } );

assert .equal ( app .$ ( '', 'ping' ), 'pong' );

} );

test ( 'a nested main manifest keeps the path of its parent', () => {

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

// reached as the main service, the subapp takes the name of the app holding it

assert .deepEqual ( spawned .map ( ( { $ } ) => $ .name ), [ 'app' ] );

} );

test ( 'a nested main manifest is reached without a name', () => {

const app = create ( { $: { $: ( context, ... argv ) => argv } } );

assert .deepEqual ( app .$ (), [] );
assert .deepEqual ( app .$ ( '' ), [] );

} );

test ( 'a nested main manifest catches missing names as a router', () => {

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

test ( 'a main manifest is read once when it catches a missing name', () => {

let reads = 0;

const router = { $ ( context, name ) { return `routed:${ name }` } };

const app = create ( {

get $ () { reads ++; return router }

} );

assert .equal ( app .$ ( 'unknown' ), 'routed:unknown' );
assert .equal ( reads, 1 );

} );

// symbolic service names

test ( 'a registered symbol names a service through the _$ prefix', () => {

const app = create ( {

$ping: () => 'string',
_$ping: () => 'symbol'

} );

assert .equal ( app .$ ( 'ping' ), 'string' );
assert .equal ( app .$ ( Symbol .for ( 'ping' ) ), 'symbol' );

} );

test ( 'symbol services and string services never read one another', () => {

const app = create ( {

$ping: () => 'string',
_$pong: () => 'symbol'

} );

assert .equal ( app .$ ( 'ping' ), 'string' );
assert .equal ( app .$ ( Symbol .for ( 'pong' ) ), 'symbol' );

assert .throws ( () => app .$ ( Symbol .for ( 'ping' ) ), ReferenceError );
assert .throws ( () => app .$ ( 'pong' ), ReferenceError );

// a string cannot reach a symbol service by spelling its prefix

assert .throws ( () => app .$ ( '_$pong' ), ReferenceError );

} );

test ( 'a symbol service may hold anything a string service may', () => {

const inner = Symbol .for ( 'inner' );

const app = create ( {

_$version: '1.0.0',
_$greet: ( context, who ) => `hello ${ who }`,
_$inner: { $ping: () => 'pong', $path: ( { path } ) => path }

} );

assert .equal ( app .$ ( Symbol .for ( 'version' ) ), '1.0.0' );
assert .equal ( app .$ ( Symbol .for ( 'greet' ), 'world' ), 'hello world' );
assert .equal ( app .$ ( inner, 'ping' ), 'pong' );

// the subapp is named after the key of the symbol holding it

assert .deepEqual ( app .$ ( inner, 'path' ), [ 'app', 'inner' ] );

} );

test ( 'a manifest reached by both a string and a symbol shares one subapp', () => {

let spawns = 0;

class Counted extends App {

spawn ( options ) { spawns ++; return new Counted ( options ) };

};

const inner = { $ping: () => 'pong' };

const app = new Counted ( {

name: 'app',
manifest: { $inner: inner, _$inner: inner }

} );

assert .equal ( app .$ ( 'inner', 'ping' ), 'pong' );
assert .equal ( app .$ ( Symbol .for ( 'inner' ), 'ping' ), 'pong' );
assert .equal ( spawns, 1 );

} );

test ( 'inherited symbol services are services too', () => {

class Services {

_$ping () { return 'pong' };

};

assert .equal ( create ( new Services ) .$ ( Symbol .for ( 'ping' ) ), 'pong' );

const base = { _$ping: () => 'pong' };

assert .equal ( create ( Object .create ( base ) ) .$ ( Symbol .for ( 'ping' ) ), 'pong' );

} );

test ( 'a missing symbol service reports the symbol it was asked for', () => {

const app = create ( { $ping: () => 'pong' } );

assert .throws (

() => app .$ ( Symbol .for ( 'nope' ) ),
{ name: 'ReferenceError', message: 'App at app provides no service named Symbol .for ( "nope" )' }

);

// a symbol kept out of the registry names nothing, and is reported as it prints

assert .throws (

() => app .$ ( Symbol ( 'token' ) ),
{ name: 'ReferenceError', message: 'App at app provides no service named Symbol(token)' }

);

// a nested manifest reports its own path

const nested = create ( { $math: { $add: ( context, a, b ) => a + b } } );

assert .throws (

() => nested .$ ( 'math', Symbol .for ( 'div' ) ),
{ name: 'ReferenceError', message: 'App at app/math provides no service named Symbol .for ( "div" )' }

);

} );

test ( 'the main service catches symbol names untouched', () => {

const registered = Symbol .for ( 'registered' );
const unregistered = Symbol ( 'unregistered' );

const app = create ( {

$ ( { fallback }, name, ... rest ) { return { fallback, name, rest } },

_$ping: () => 'pong'

} );

assert .equal ( app .$ ( Symbol .for ( 'ping' ) ), 'pong' );
assert .deepEqual ( app .$ ( registered, 1, 2 ), { fallback: true, name: registered, rest: [ 1, 2 ] } );
assert .deepEqual ( app .$ ( unregistered ), { fallback: true, name: unregistered, rest: [] } );

} );

test ( 'a nested main manifest catches symbol names too', () => {

const token = Symbol .for ( 'token' );

const app = create ( { $: { $ ( context, name ) { return name } } } );

assert .equal ( app .$ ( token ), token );

} );

test ( 'a symbol with an empty key names the _$ service, never the main one', () => {

const empty = Symbol .for ( '' );

const app = create ( {

_$: () => 'symbolic main',
$: () => 'main'

} );

assert .equal ( app .$ ( empty ), 'symbolic main' );
assert .equal ( app .$ ( '' ), 'main' );
assert .equal ( app .$ (), 'main' );

// without a `_$` service, the main service catches it like any other symbol

const caught = create ( { $ ( { fallback }, name ) { return { fallback, name } } } );

assert .deepEqual ( caught .$ ( empty ), { fallback: true, name: empty } );

// and a manifest holding neither says which symbol was asked for

const bare = create ( { $ping: () => 'pong' } );

assert .throws (

() => bare .$ ( empty ),
{ name: 'ReferenceError', message: 'App at app provides no service named Symbol .for ( "" )' }

);

} );

test ( 'a nameless symbol service may hold a nested manifest keeping the path', () => {

const empty = Symbol .for ( '' );

const app = create ( { _$: { $ping: () => 'pong', $path: ( { path } ) => path } } );

assert .equal ( app .$ ( empty, 'ping' ), 'pong' );
assert .deepEqual ( app .$ ( empty, 'path' ), [ 'app' ] );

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

test ( 'a null symbol service is missing like any other', () => {

const app = create ( {

_$nothing: null,

$ ( { fallback }, name ) { return { fallback, name } }

} );

const nothing = Symbol .for ( 'nothing' );

assert .deepEqual ( app .$ ( nothing ), { fallback: true, name: nothing } );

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

test ( 'spawn defaults to the class of the app spawning it', () => {

const built = [];

// a subclass keeping the constructor signature of App overrides nothing

class Sub extends App {

constructor ( options ) { super ( options ); built .push ( this ) };

};

const app = new Sub ( {

name: 'app',
manifest: { $inner: { $deep: { $ping: () => 'pong' } } }

} );

assert .ok ( app .spawn ( { manifest: {} } ) instanceof Sub );

built .length = 0;

assert .equal ( app .$ ( 'inner', 'deep', 'ping' ), 'pong' );
assert .equal ( built .length, 2 );
assert .ok ( built .every ( subapp => subapp instanceof Sub ) );
assert .deepEqual ( built .map ( subapp => subapp .root ), [ app, app ] );

} );

test ( 'spawn is overridable for subclasses', () => {

class LoggedApp extends App {

#logger;

constructor ( { name, manifest, root, logger } ) {

super ( { name, manifest, root } );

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

test ( 'a symbol service reaching a broken spawn reports its key in the path', () => {

class Broken extends App {

spawn () { return {} };

};

const app = new Broken ( { name: 'app', manifest: { _$inner: { $ping: () => 'pong' } } } );

assert .throws (

() => app .$ ( Symbol .for ( 'inner' ), 'ping' ),
{ name: 'TypeError', message: "Couldn't process request at app/inner: spawn must return an App" }

);

} );

test ( 'spawn must return an App wrapping the manifest it was given', () => {

const inner = { $ping: () => 'pong' };
const other = { $ping: () => 'other' };

class Wrong extends App {

spawn ( { name, root } ) { return new App ( { name, manifest: other, root } ) };

};

const app = new Wrong ( { name: 'app', manifest: { $inner: inner } } );

assert .throws (

() => app .$ ( 'inner', 'ping' ),
{ name: 'TypeError', message: "Couldn't process request at app/inner: spawn must return an App wrapping the manifest it was given" }

);

} );

test ( 'spawn must return an App rooted in the tree it was spawned for', () => {

const inner = { $ping: () => 'pong' };

// a subclass that drops the root starts a tree of its own, with a cache of its own

class Rootless extends App {

spawn ( { name, manifest } ) { return new App ( { name, manifest } ) };

};

const app = new Rootless ( { name: 'app', manifest: { $inner: inner } } );

assert .throws (

() => app .$ ( 'inner', 'ping' ),
{ name: 'TypeError', message: "Couldn't process request at app/inner: spawn must return an App rooted in the tree it was spawned for" }

);

} );

test ( 'an app wrapping another manifest is neither adopted nor rewritten', () => {

const inner = { $ping: () => 'pong' };
const other = { $ping: () => 'other' };

const stranger = new App ( { name: 'stranger', manifest: other } );

class Wrong extends App {

spawn () { return stranger };

};

const app = new Wrong ( { name: 'app', manifest: { $inner: inner } } );

assert .throws ( () => app .$ ( 'inner', 'ping' ), TypeError );

// the rejected app still wraps the manifest it was built on, and nothing was cached for `inner`

assert .equal ( stranger .$ ( 'ping' ), 'other' );
assert .throws ( () => app .$ ( 'inner', 'ping' ), TypeError );

} );

test ( 'a rejected spawn leaves the tree untouched', () => {

const inner = { $ping: () => 'pong' };

let reject = true;

class Flaky extends App {

spawn ( options ) { return reject ? {} : new Flaky ( options ) };

};

const app = new Flaky ( { name: 'app', manifest: { $inner: inner } } );

assert .throws ( () => app .$ ( 'inner', 'ping' ), TypeError );

// nothing was written for `inner`, so the very next request spawns again and succeeds

reject = false;

assert .equal ( app .$ ( 'inner', 'ping' ), 'pong' );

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

throw new ReferenceError ( `no todo action '${ String ( name ) }' at [${ path }]` );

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

// the same router catches a symbol, which reaches it as it is

assert .throws (

() => app .$ ( 'todo', Symbol ( 'drop' ) ),
{ name: 'ReferenceError', message: "no todo action 'Symbol(drop)' at [app,todo]" }

);

} );
