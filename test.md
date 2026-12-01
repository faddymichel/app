# Splitting `test.js` into `test/`

The file already carries its own table of contents: every `// ...` banner inside it marks a
coherent group of tests. Those banners are the seams to cut along, one file per banner, plus one
file holding the few things every file needs.

## Proposed layout

```
test/
  helpers/app.js            the `create` shortcut and the App subclasses used to observe spawning
  construction.test.js      // construction
  engine.test.js            // the engine  (the `$` function, the name, service name validation)
  primitives.test.js        // primitive services
  functions.test.js         // function services
  objects.test.js           // object services  (nesting, cycles, the `$` prefix, subapp caching)
  tree.test.js              // the tree and its cache  (root, two trees, adoption)
  inheritance.test.js       // inheritance
  context.test.js           // the context
  main.test.js              // the main service
  symbols.test.js           // symbolic service names
  missing.test.js           // missing services
  spawn.test.js             // spawn
  app.test.js               // a small application  (the end to end case)
```

Thirteen files is a lot for ~60 tests; `inheritance` (2 asserts) and `primitives` (1 test) can be
folded into `services.test.js` together with the function and object ones if you prefer four or
five fatter files:

```
test/
  helpers/app.js
  construction.test.js      construction + the engine
  services.test.js          primitives + functions + objects + inheritance + missing
  context.test.js           the context + the main service
  tree.test.js              the tree and its cache + spawn
  symbols.test.js           symbolic service names
  app.test.js               a small application
```

Either way the rule stays the same: a file is named after what it is about, never after how many
tests fit in it.

## The shared helpers

`create` is used everywhere, and three throwaway subclasses (`Counted`, `Named`, `Tracked`,
`Broken`) are re-declared in test after test. Export them as **factories**, never as module level
state, so two files can never share a counter:

```js
// test/helpers/app.js

import App from '../../index.js';

export const create = ( manifest, name = 'app' ) => new App ( { name, manifest } );

// counts how many subapps a tree spawned

export const counted = () => {

const report = { spawns: 0 };

report .App = class Counted extends App {

spawn ( options ) { report .spawns ++; return new Counted ( options ) };

};

return report;

};

// keeps every subapp a tree spawned, in order

export const tracked = () => {

const report = { spawned: [], options: [] };

report .App = class Tracked extends App {

spawn ( options ) {

const subapp = new Tracked ( options );

report .options .push ( options );
report .spawned .push ( subapp );

return subapp;

};

};

return report;

};

// always returns something that is not an App

export const broken = () => class Broken extends App { spawn () { return {} } };
```

A test then reads:

```js
import test from 'node:test';
import assert from 'node:assert/strict';

import App from '../index.js';
import { create, counted } from './helpers/app.js';

test ( 'subapps are cached per manifest object', () => {

const { App: Counted, ... report } = counted ();

const app = new Counted ( { name: 'app', manifest: { $inner: { $ping: () => 'pong' } } } );

assert .equal ( app .$ ( 'inner', 'ping' ), 'pong' );
assert .equal ( app .$ ( 'inner', 'ping' ), 'pong' );
assert .equal ( report .spawns, 1 );

} );
```

## Running them

* every import of `./index.js` becomes `../index.js` (`../../index.js` from `test/helpers/`),
* `node --test` already walks `test/`, but its default pattern picks up **every** `.js` under it,
  helpers included — they would be loaded as test files holding zero tests. Either accept that
  (harmless, just noisy) or be explicit in `package.json`:

```json
{ "scripts": { "test": "node --test test/*.test.js" } }
```

* `node --test --watch test/context.test.js` then runs one group alone, which is exactly what the
  current run needs: the eight failures in `test.txt` are a single bug (`get $` reading `#engine`
  off a `this` that is not an App, i.e. the context engine losing its receiver when destructured),
  and they are spread over the engine, context, spawn and end to end groups. Split that way, the
  three files that matter can be run in isolation while the other ten stay green.

## Optional refinements

* wrap each file in a `suite ( 'the context', () => { ... } )` from `node:test` so the reporter
  keeps the banner names that the single file had,
* keep the two line header comment (`// App — <group>` and `// run with node --test`) at the top of
  each file so any of them can be read on its own,
* keep the end to end test last and alone: it is the only one that is not about a single rule, and
  it doubles as the README example.