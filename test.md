# Splitting `test.js`

`test.js` is one flat file of ~60 tests already cut into sections by comments.
Those comments are the seams: each one becomes a file.

## What we want

* `node test/context.test.js` runs one suite alone (the runner prints TAP as soon as `test ()` is called, no flag needed),
* `node --test test/context.test.js` runs that same suite through the runner,
* `node --test` runs them all, one process per file,
* `node test/` runs them all in a single process.

## Layout

```
index.js                       the App class
test/
  helpers.js                   shared `create` and spawn trackers
  index.js                     the aggregator, for `node test/`
  construction.test.js         // construction
  engine.test.js               // the engine
  primitives.test.js           // primitive services
  functions.test.js            // function services
  manifests.test.js            // object services + inheritance
  tree.test.js                 // the tree and its cache
  context.test.js              // the context
  main.test.js                 // the main service
  symbols.test.js              // symbolic service names
  missing.test.js              // missing services
  spawn.test.js                // spawn
  application.test.js          // a small application
```

The three cache tests sitting at the end of the *object services* section
( `subapps are cached per manifest object`, `a subapp is named after the service holding it`,
`a cycle resolves back to the very app that was built` ) move to `tree.test.js`,
where the rest of the cache already lives.

## The shared helpers

Every file imports `App` from `../index.js` instead of `./index.js`,
and the `create` shortcut moves out of the suites, together with the
`Counted` / `Named` / `Tracked` subclasses that are copy-pasted a dozen times today.

```js
// test/helpers.js

import App from '../index.js';

export const create = ( manifest, name = 'app' ) => new App ( { name, manifest } );

// a subclass recording every spawn it answers,
// replacing the `let spawns = 0` and `const spawned = []` blocks

export const tracked = () => {

const spawned = [];
const requests = [];

class Tracked extends App {

spawn ( options ) {

requests .push ( options );

const subapp = new Tracked ( options );

spawned .push ( subapp );

return subapp;

};

};

return { Tracked, spawned, requests };

};
```

A test then reads:

```js
const { Tracked, spawned } = tracked ();

const app = new Tracked ( { name: 'app', manifest: { $inner: { $deep: { $ping: () => 'pong' } } } } );

assert .equal ( app .$ ( 'inner', 'deep', 'ping' ), 'pong' );
assert .deepEqual ( spawned .map ( ( { name } ) => name ), [ 'inner', 'deep' ] );
```

## A suite file

Each file is self contained: it imports what it needs and registers its own tests,
so it runs alone exactly as it runs in the batch.

```js
// App — context tests
// run with `node test/context.test.js` or `node --test test/context.test.js`

import test from 'node:test';
import assert from 'node:assert/strict';

import App from '../index.js';
import { create } from './helpers.js';

test ( 'the context engine reaches siblings by their bare name', () => { /* ... */ } );
```

No state crosses files: every test builds its own app, as it does today.

## The aggregator

```js
// test/index.js
// run with `node test/`

import './construction.test.js';
import './engine.test.js';
import './primitives.test.js';
import './functions.test.js';
import './manifests.test.js';
import './tree.test.js';
import './context.test.js';
import './main.test.js';
import './symbols.test.js';
import './missing.test.js';
import './spawn.test.js';
import './application.test.js';
```

`node test/` resolves the directory to `index.js`, which pulls every suite into one process
and prints one report. It needs `"type": "module"` in `package.json`, which we already have.

## The one gotcha

With no path given, `node --test` discovers, among other patterns, **every** `.js` file under a
`test/` directory — so it would also pick `test/index.js`, run the whole batch a second time, and
double every line of the report.

Two ways out, pick one:

1. **Guard the aggregator.** The runner sets `NODE_TEST_CONTEXT` in the processes it spawns,
   so `index.js` can stay quiet there and only do its job when started by hand:

   ```js
   // test/index.js

   if ( ! process .env .NODE_TEST_CONTEXT ) await Promise .all ( [

   './construction.test.js',
   './engine.test.js',
   // ...

   ] .map ( file => import ( file ) ) );
   ```

   `test/helpers.js` is discovered too, but it registers no test and is reported as an empty file.

2. **Give the runner the glob**, and keep `index.js` plain:

   ```json
   "scripts": { "test": "node --test test/*.test.js" }
   ```

I would take the first, so that the bare `node --test` someone types out of habit stays correct,
and still add the script:

```json
"scripts": {

  "test": "node --test",
  "test:watch": "node --test --watch"

}
```

## Migration, in order

1. create `test/helpers.js` with `create` and `tracked`,
2. move each commented section of `test.js` into its file, fixing the `App` import to `../index.js`,
3. replace the inline `Counted` / `Named` / `Tracked` classes with `tracked ()`,
4. add `test/index.js` with the guard,
5. delete `test.js`,
6. check the three entry points give the same 60-odd tests: `node --test`, `node test/`, `node test/spawn.test.js`.
