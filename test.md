# Testing `App`

The most minimal dependency‑free setup is the one Node already ships: the built‑in
[`node:test`](https://nodejs.org/api/test.html) runner and
[`node:assert/strict`](https://nodejs.org/api/assert.html). No install, no config, no dev
dependency, one file.

## Layout

```
index.js
test.js
```

## Running

```sh
node --test
```

or, since `test.js` imports the runner itself:

```sh
node test.js
```

Optionally, in `package.json`:

```json
{ "type": "module", "scripts": { "test": "node --test" } }
```

## `test.js`

```js
// App — tests

import test from 'node:test';
import assert from 'node:assert/strict';

import App from './index.js';

const engine = manifest => new App ( manifest ) .engine;

test ( 'constructor rejects non-objects', () => {

assert .throws ( () => new App ( null ), TypeError );
assert .throws ( () => new App ( () => {} ), TypeError );
assert .throws ( () => new App ( 42 ), TypeError );

assert .ok ( new App ( {} ) instanceof App );

} );

test ( 'engine is bound and detachable', () => {

const { engine } = new App ( { $a: 1 } );

assert .equal ( engine ( 'a' ), 1 );

} );

test ( 'primitive services are returned as is', () => {

const symbol = Symbol ( 's' );
const $ = engine ( { $n: 0, $s: '', $b: false, $big: 1n, $sym: symbol } );

assert .equal ( $ ( 'n' ), 0 );
assert .equal ( $ ( 's' ), '' );
assert .equal ( $ ( 'b' ), false );
assert .equal ( $ ( 'big' ), 1n );
assert .equal ( $ ( 'sym' ), symbol );

} );

test ( 'names are trimmed and the empty name is the main service', () => {

const $ = engine ( { $: () => 'main', $a: () => 'a' } );

assert .equal ( $ (), 'main' );
assert .equal ( $ ( '' ), 'main' );
assert .equal ( $ ( undefined ), 'main' );
assert .equal ( $ ( '  a  ' ), 'a' );

} );

test ( 'name must be a string', () => {

const $ = engine ( { $a: 1 } );

assert .throws ( () => $ ( 42 ), TypeError );
assert .throws ( () => $ ( null ), TypeError );

} );

test ( 'inherited services are found', () => {

class Service { $ping () { return 'pong' } };

assert .equal ( engine ( new Service ) ( 'ping' ), 'pong' );

} );

test ( 'function services are called with the manifest as this', () => {

const manifest = {

value: 7,
$read () { return this .value }

};

assert .equal ( engine ( manifest ) ( 'read' ), 7 );

} );

test ( 'arguments are forwarded after the context', () => {

const $ = engine ( { $add: ( context, a, b ) => a + b } );

assert .equal ( $ ( 'add', 2, 3 ), 5 );

} );

test ( 'class services are constructed', () => {

class Counter { constructor ( context, start = 0 ) { this .value = start } };

const result = engine ( { $counter: Counter } ) ( 'counter', 10 );

assert .ok ( result instanceof Counter );
assert .equal ( result .value, 10 );

} );

test ( 'a service detected as a class but not constructable throws', () => {

const fake = ( context ) => 'never';

Object .defineProperty ( fake, 'prototype', { value: {}, writable: false } );

assert .throws (

() => engine ( { $math: { $add: fake } } ) ( 'math', 'add' ),
{ name: 'TypeError', message: /'math add' service cannot be constructed/ }

);

} );

test ( 'functions are never sub-manifests', () => {

const service = () => 'called';

service .$inner = () => 'inner';

assert .equal ( engine ( { $service: service } ) ( 'service', 'inner' ), 'called' );

} );

test ( 'object services are nested sub-apps', () => {

const $ = engine ( {

$math: {

$add: ( context, a, b ) => a + b,
$sub: ( context, a, b ) => a - b

}

} );

assert .equal ( $ ( 'math', 'add', 2, 3 ), 5 );
assert .equal ( $ ( 'math', 'sub', 5, 3 ), 2 );

} );

test ( 'context exposes a sibling engine and the path', () => {

const $ = engine ( {

$math: {

$add: ( context, a, b ) => a + b,
$double: ( { $ }, n ) => $ ( 'add', n, n ),
$where: ( { path } ) => path

}

} );

assert .equal ( $ ( 'math', 'double', 4 ), 8 );
assert .deepEqual ( $ ( 'math', 'where' ), [ 'math' ] );

} );

test ( 'the exposed path is a copy', () => {

const $ = engine ( {

$a: { $read: ( { path } ) => { path .push ( 'x' ); return path } }

} );

assert .deepEqual ( $ ( 'a', 'read' ), [ 'a', 'x' ] );
assert .deepEqual ( $ ( 'a', 'read' ), [ 'a', 'x' ] );

} );

test ( 'numeric names do not forge a path', () => {

const $ = engine ( { $5: { $read: ( { path } ) => path } } );

assert .deepEqual ( $ ( '5', 'read' ), [ '5' ] );

} );

test ( 'sub-apps are cached per sub-manifest', () => {

const seen = [];

class Counting extends App {

spawn ( manifest ) { seen .push ( manifest ); return new Counting ( manifest ) };

};

const inner = { $a: 1 };
const $ = new Counting ( { $inner: inner } ) .engine;

$ ( 'inner', 'a' );
$ ( 'inner', 'a' );

assert .deepEqual ( seen, [ inner ] );

} );

test ( 'self-referencing manifests reuse the same app', () => {

const manifest = { $ping: () => 'pong' };

manifest .$self = manifest;

const $ = engine ( manifest );

assert .equal ( $ ( 'self', 'self', 'self', 'ping' ), 'pong' );

} );

test ( 'spawn must return an App', () => {

class Bad extends App { spawn () { return {} } };

assert .throws ( () => new Bad ( { $inner: {} } ) .engine ( 'inner' ), TypeError );

} );

test ( 'missing services fall back to the main service with full argv', () => {

const $ = engine ( { $: ( context, ... argv ) => argv .join ( ' ' ) } );

assert .equal ( $ ( 'nope', 1, 2 ), 'nope 1 2' );

} );

test ( 'undefined and null services are missing', () => {

const $ = engine ( { $a: undefined, $b: null, $: () => 'main' } );

assert .equal ( $ ( 'a' ), 'main' );
assert .equal ( $ ( 'b' ), 'main' );

} );

test ( 'missing services without a main service throw', () => {

const $ = engine ( { $math: { $add: () => 0 } } );

assert .throws ( () => $ ( 'nope' ), { name: 'ReferenceError', message: /'' service is missing|service is missing/ } );
assert .throws (

() => $ ( 'math', 'nope' ),
{ name: 'ReferenceError', message: /'math' service is missing/ }

);

} );

test ( 'errors thrown by services are not swallowed', () => {

const $ = engine ( { $boom: () => { throw new RangeError ( 'boom' ) } } );

assert .throws ( () => $ ( 'boom' ), { name: 'RangeError', message: 'boom' } );

} );
```

## Why this and nothing else

* `node:test` gives names, nesting, reporting and a non‑zero exit code on failure.
* `node:assert/strict` gives `equal`, `deepEqual` and `throws`, which is everything these tests need.
* Nothing is installed, nothing is transpiled, the suite is one file next to `index.js`.

If even the runner must go, the same file works with a four‑line shim:

```js
const tests = [];
const test = ( name, body ) => tests .push ( [ name, body ] );

for ( const [ name, body ] of tests )
try { await body (); console .log ( 'ok  ', name ) }
catch ( error ) { process .exitCode = 1; console .error ( 'fail', name, error .message ) };
```
