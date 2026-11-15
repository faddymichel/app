# Review — `App`

## Summary

The idea is sharp and the implementation is small, readable and mostly consistent with the README. The `$`-prefix convention neatly avoids collisions with `Object.prototype`, the private `Path` token is a genuinely good way to make the travelled path unforgeable, and the `engine` getter returning a pre-bound function makes destructuring safe.

Two real bugs hide in the path handling. Everything else below is polish.

## Bugs

### 1. `new App .#Path ( ... path )` misbuilds a single-number path — high

`Path` extends `Array`, so spreading a one-element numeric path hits the `new Array ( length )` overload:

```js
const app = new App ( { $2: ( { path } ) => path } );

app .engine ( 2 ); // context .path is [ 2 ] ✔ but the resolver bound in `context .$` got `new Path ( 2 )` — a 2-slot hole array
app .engine ( 2 ) ; // any `context .$ ( ... )` call from there reports a path of [ undefined, undefined, ... ]
```

So numeric service names — explicitly supported by the README — corrupt the path carried by `context.$`.

Never build a `Path` by spreading into its constructor. Create an empty one and push the names into it, so the `new Array ( length )` overload can never be reached:

```js
static #path ( names = [] ) {

const path = new App .#Path;

path .push ( ... names );

return path;

};
```

Then `App .#path ( path )` replaces `new App .#Path ( ... path )` everywhere, and a single numeric name yields a one-element path as expected.

### 2. The path array is shared and mutated — high

`#processor` does `path .push ( name )` on the array it received. `context.$` is bound to **one** `Path` instance, so every call made through the same context keeps pushing onto it:

```js
const app = new App ( {

$a: ( { $ } ) => [ $ ( 'b' ), $ ( 'c' ) ],
$b: ( { path } ) => path .join ( ' ' ),
$c: ( { path } ) => path .join ( ' ' )

} );

app .engine ( 'a' ); // [ 'a b', 'a b c' ] — expected [ 'a b', 'a c' ]
```

The same aliasing leaks into subapps (`subapp .engine ( path, ... rest )` hands over the live array) and into the missing-service fallback.

### Suggested fix for both

Never mutate an incoming path; rebuild it through a helper that cannot hit the `Array ( length )` overload:

```js
static #Path = class Path extends Array { static get [ Symbol .species ] () { return Array } };

static #path ( names = [] ) {

const path = new App .#Path;

path .push ( ... names );

return path;

};
```

then in `#processor`:

```js
const path = App .#path ( argv [ 0 ] instanceof App .#Path ? argv .shift () : [] );
```

and in the context:

```js
$: this .#processor .bind ( this, App .#path ( path ) ),
```

With the copy done on entry, the bound resolver stays pinned to the path it was created with, which is exactly what the README promises.

## Smaller issues

- **Overridable `engine` on the internal path.** Subapp forwarding and the missing-service fallback both go through the public `engine` getter, so a subclass that redefines `engine` breaks the private token protocol. Private methods are class-scoped, so `subapp .#processor ( path, ... rest )` and `this .#processor ( path, '', ... argv )` work on any `App` instance and cannot be intercepted.
- **`manifest .$` is read twice.** Once as `manifest [ key ]` (when `name` is `''`) and once in `typeof manifest .$ === 'function'`, then a third time through the recursive call. With a getter-based manifest that is three invocations and three chances to disagree. Caching the value once would be cheaper and more predictable.
- **Object main service is not a fallback.** If `$` is a sub-manifest rather than a function, an unknown name throws instead of being forwarded. Defensible, but it is an asymmetry worth stating in the README.
- **Empty-path error message.** `app .engine ()` on a manifest without `$` throws `'' service is missing`. `'main' service is missing` (or a dedicated wording when `path .length === 0`) reads much better.
- **Class detection edge cases.** The `prototype` descriptor test is a good heuristic, but a bound class or a `Proxy` over a class loses the own `prototype` property and is therefore `.call`ed, producing the raw `TypeError: Class constructor cannot be invoked without 'new'`. Worth either documenting or catching.
- **Missing semicolon** after `subapp = this .spawn ( service )` — ASI saves it, but it is the only statement in the file without one.
- **`spawn` default ignores the subclass.** `new App ( manifest )` rather than `new this .constructor ( manifest )` is a deliberate, documented choice; just make sure the README keeps shouting about it, since silently losing subclass behaviour in nested manifests is a classic trap.

## Documentation nits

- State that a whitespace-only name (`' '`) resolves to the main service, since trimming happens before the emptiness test.
- Mention that `engine ( '', ... args )` drops the empty name and forwards only `args`, while the missing-service fallback keeps the unresolved name in `argv` — the asymmetry is correct but surprising.
- `context.path` is a plain array copy and is **not** frozen, unlike the context itself; say so, or freeze it.

## Missing

There is no test file. The two bugs above are each a three-line test; a small suite covering names, kinds, nesting, fallback and path propagation would pin the contract the README already describes very precisely.
