// App — tests
// run with `node --test`

import test from 'node:test';
import assert from 'node:assert/strict';

import App from './index.js';

// construction

test ( 'constructor rejects non-object manifests', () => {

assert .throws ( () => new App ( null ), TypeError );
assert .throws ( () => new App (), TypeError );
assert .throws ( () => new App ( () => {} ), TypeError );
assert .throws ( () => new App ( class {} ), TypeError );
assert .throws ( () => new App ( 'manifest' ), TypeError );
assert .throws ( () => new App ( 42 ), TypeError );

} );

test ( 'constructor accepts objects of any class', () => {

assert .ok ( new App ( {} ) instanceof App );
assert .ok ( new App ( [] ) instanceof App );
assert .ok ( new App ( Object .create ( null ) ) instanceof App );
assert .ok ( new App ( new ( class {} ) ) instanceof App );

} );

// the engine

test ( 'the engine is a stable bound function named app', () => {

const app = new App ( { $ping: () => 'pong' } );

assert .equal ( typeof app .$, 'function' );
assert .equal ( app .$, app .$ );
assert .equal ( app .$ .name, 'app' );

const { $ } = app;

assert .equal ( $ ( 'ping' ), 'pong' );

} );

test ( 'service names must be strings', () => {

const app = new App ( { $ping: () => 'pong' } );

assert .throws (

() => app .$ ( 42 ),
{ name: 'TypeError', message: 'service name must be a string. Provided is of type number' }

);

assert .throws ( () => app .$ ( Symbol ( 'ping' ) ), TypeError );
assert .throws ( () => app .$ ( null ), TypeError );

} );

test ( 'service names are trimmed', () => {

const app = new App ( { $ping: () => 'pong' } );

assert .equal ( app .$ ( '  ping  ' ), 'pong' );
assert .equal ( app .$ ( '\tping\n' ), 'pong' );

} );

// primitive services

test ( 'primitive services are returned as they are', () => {

const symbol = Symbol ( 'token' );

const app = new App ( {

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

const app = new App ( manifest );

assert .equal ( app .$ ( 'self' ), manifest );

} );

test ( 'function services receive the context then the arguments', () => {

const app = new App ( {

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

const app = new App ( { $counter: Counter } );

const counter = app .$ ( 'counter', 10 );

assert .ok ( counter instanceof Counter );
assert .equal ( counter .increment (), 11 );
assert .deepEqual ( counter .path, [] );

} );

test ( 'functions with an unwritable prototype are constructed', () => {

function Legacy ( context, value ) { this .value = value };

Object .defineProperty ( Legacy, 'prototype', { writable: false } );

const app = new App ( { $legacy: Legacy } );

assert .equal ( app .$ ( 'legacy', 7 ) .value, 7 );

} );

test ( 'arrow functions are called, never constructed', () => {

const app = new App ( { $arrow: ( context, value ) => value } );

assert .equal ( app .$ ( 'arrow', 'ok' ), 'ok' );

} );

test ( 'functions are never walked into as manifests', () => {

const service = () => 'called';

service .$inner = { $ping: () => 'pong' };

const app = new App ( { $service: service } );

assert .equal ( app .$ ( 'service', 'inner', 'ping' ), 'called' );

} );

// object services

test ( 'object services are nested manifests', () => {

const app = new App ( {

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

const app = new App ( { $2: { $path: ( { path } ) => path } } );

assert .deepEqual ( app .$ ( '2', 'path' ), [ '2' ] );

} );

test ( 'a manifest may reference itself', () => {

const manifest = { $ping: () => 'pong' };

manifest .$self = manifest;

const app = new App ( manifest );

assert .equal ( app .$ ( 'self', 'self', 'ping' ), 'pong' );

} );

test ( 'subapps are cached per manifest object', () => {

let spawns = 0;

class Counted extends App {

spawn ( manifest ) { spawns ++; return new Counted ( manifest ) };

};

const app = new Counted ( { $inner: { $ping: () => 'pong' } } );

assert .equal ( app .$ ( 'inner', 'ping' ), 'pong' );
assert .equal ( app .$ ( 'inner', 'ping' ), 'pong' );
assert .equal ( spawns, 1 );

} );

// inheritance

test ( 'inherited properties are services too', () => {

class Services {

$ping () { return 'pong' };

};

assert .equal ( new App ( new Services ) .$ ( 'ping' ), 'pong' );

const base = { $ping: () => 'pong' };

assert .equal ( new App ( Object .create ( base ) ) .$ ( 'ping' ), 'pong' );

} );

// the context

test ( 'the context engine reaches siblings by their bare name', () => {

const app = new App ( {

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

const app = new App ( {

$here ( { $ } ) { return $ .name },

$deep: { $here ( { $ } ) { return $ .name } }

} );

assert .equal ( app .$ ( 'here' ), 'App: .' );
assert .equal ( app .$ ( 'deep', 'here' ), 'App: . deep' );

} );

test ( 'the context path is a plain array copy', () => {

const app = new App ( {

$deep: { $deeper: { $path: ( { path } ) => path } }

} );

const path = app .$ ( 'deep', 'deeper', 'path' );

assert .ok ( Array .isArray ( path ) );
assert .equal ( path .constructor, Array );
assert .deepEqual ( path, [ 'deep', 'deeper' ] );

path .push ( 'forged' );

assert .deepEqual ( app .$ ( 'deep', 'deeper', 'path' ), [ 'deep', 'deeper' ] );

} );

test ( 'the path cannot be forged from the outside', () => {

const app = new App ( { $path: ( { path } ) => path } );

assert .throws (

() => app .$ ( [ 'forged' ], 'path' ),
{ name: 'TypeError', message: 'service name must be a string. Provided is of type object' }

);

} );

// the default service

test ( 'the default service catches missing ones with the whole argument list', () => {

const app = new App ( {

$ ( context, name, ... rest ) { return [ name, ... rest ] },

$ping: () => 'pong'

} );

assert .equal ( app .$ ( 'ping' ), 'pong' );
assert .deepEqual ( app .$ ( 'pong' ), [ 'pong' ] );
assert .deepEqual ( app .$ ( 'route', 1, 2 ), [ 'route', 1, 2 ] );
assert .deepEqual ( app .$ (), [] );

} );

test ( 'the default service is requested by an empty or missing name', () => {

const app = new App ( { $: () => 'default' } );

assert .equal ( app .$ (), 'default' );
assert .equal ( app .$ ( '' ), 'default' );
assert .equal ( app .$ ( '   ' ), 'default' );
assert .equal ( app .$ ( undefined ), 'default' );

} );

test ( 'the default service may be a nested manifest', () => {

const app = new App ( { $: { $ping: () => 'pong' } } );

assert .equal ( app .$ ( '', 'ping' ), 'pong' );

} );

test ( 'the default service of a nested manifest knows its path', () => {

const app = new App ( {

$todo: { $ ( { path }, name ) { return `${ path .join ( '/' ) }:${ name }` } }

} );

assert .equal ( app .$ ( 'todo', 'drop' ), 'todo:drop' );

} );

// missing services

test ( 'undefined and null services are missing', () => {

const app = new App ( { $nothing: null, $nada: undefined } );

assert .throws (

() => app .$ ( 'nothing' ),
{ name: 'ReferenceError', message: "Service 'nothing' at [App: .] is missing" }

);

assert .throws ( () => app .$ ( 'nada' ), ReferenceError );
assert .throws ( () => app .$ ( 'unknown' ), ReferenceError );
assert .throws ( () => app .$ (), ReferenceError );

} );

test ( 'a missing nested service reports its path', () => {

const app = new App ( { $math: { $add: ( context, a, b ) => a + b } } );

assert .throws (

() => app .$ ( 'math', 'div', 6, 3 ),
{ name: 'ReferenceError', message: "Service 'div' at [App: . math] is missing" }

);

} );

// spawn

test ( 'spawn returns an App by default', () => {

assert .ok ( new App ( {} ) .spawn ( {} ) instanceof App );

} );

test ( 'spawn is overridable for subclasses', () => {

class LoggedApp extends App {

#logger;

constructor ( manifest, logger ) {

super ( manifest );

this .#logger = logger;

};

get logger () { return this .#logger };

spawn ( manifest ) { return new LoggedApp ( manifest, this .#logger ) };

};

const logs = [];

const app = new LoggedApp ( { $inner: { $spy ( { $ } ) { return $ } } }, logs );

assert .equal ( app .$ ( 'inner', 'spy' ) .name, 'App: . inner' );
assert .equal ( app .spawn ( {} ) .logger, logs );

} );

test ( 'spawn must return an App', () => {

class Broken extends App {

spawn () { return {} };

};

assert .throws (

() => new Broken ( { $inner: { $ping: () => 'pong' } } ) .$ ( 'inner', 'ping' ),
{ name: 'TypeError', message: 'spawn must return an App' }

);

} );

// a small application

test ( 'a small application works end to end', () => {

const items = [];

const app = new App ( {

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

} );

assert .equal ( app .$ ( 'name' ), 'todo' );
assert .equal ( app .$ ( 'todo', 'add', 'write docs' ), 1 );
assert .equal ( app .$ ( 'todo', 'done', 0 ), true );
assert .deepEqual ( app .$ ( 'todo', 'list' ), [ { title: 'write docs', done: true } ] );

assert .throws (

() => app .$ ( 'todo', 'drop', 0 ),
{ name: 'ReferenceError', message: "no todo action 'drop' at [todo]" }

);

} );

