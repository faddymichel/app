// Blockers

// 1. `engine` is a dead extension point: every nested call goes through the private
//    `#processor` — `#engine` binds it once in a field initializer and the subapp branch
//    calls `subapp .#processor ( ... )` directly — so a subclass overriding `engine`
//    is silently bypassed for everything but the very first call. `spawn` is the only
//    hook that actually runs.

// 2. The missing-service fallback lies about the path: the unresolved name is already
//    pushed onto `path` before `manifest .$` is reached, and the same name is then
//    passed again at the head of `argv`. The main service receives it twice and sees a
//    path pointing at a service that was never resolved — the same path is what the
//    ReferenceError message is built from.

// 3. Class detection is a guess: `Object .getOwnPropertyDescriptor ( service, 'prototype' ) ?.writable === false`
//    is true for any frozen plain function (constructed with `new`, wrongly) and false
//    for bound or proxied classes and for anything without an own `prototype`
//    (called without `new`, which throws).

// 4. Lookup walks the prototype chain, so the `$` namespace is injectable: anything
//    that lands on a shared base class — or on `Object .prototype` — becomes a service
//    of every manifest that does not own that key.

// 5. `#cache` is per parent instance, so the same sub-manifest reached from two parents
//    spawns two subapps with two caches, and nothing bounds recursion: a manifest graph
//    with a cycle of `$` main services recurses until the stack dies.

// 6. `context` is frozen but `manifest` is handed over raw, so any service can rewrite
//    the whole app's service table — including the subapps already cached against it.

// App
// for developing Apps as Languages

// Faddy Michel <faddymichel@gmail.com> (https://github.com/faddymichel)

export default class App {

#manifest;

constructor ( manifest ) {

// User provides App constructor with a manifest a non-function/non-null object of any class
// a manifest holds the services provided by this app whether by ownership or inheritance

if ( manifest === null || typeof manifest !== 'object' )
throw new TypeError ( 'manifest must be a non-function object of any class' );

this .#manifest = manifest;

};

#engine = this .#processor .bind ( this );

get engine () { return this .#engine };

#cache = new WeakMap;

static #Path = class Path extends Array { static get [ Symbol .species ] () { return Array } };

// paths are always built by pushing, never by spreading into the constructor
// so that a single numeric name cannot hit the `new Array ( length )` overload

static #path ( names = [] ) {

const path = new App .#Path;

path .push ( ... names );

return path;

};

#processor ( ... argv ) {

const manifest = this .#manifest;

// processor path is private to it and cannot be forged
// it is copied on entry so that no caller ever sees it mutated
const path = App .#path ( argv [ 0 ] instanceof App .#Path ? argv .shift () : [] );

let [ name, ... rest ] = argv;

if ( typeof name === 'string' )
name = name .trim ();

if ( argv .length && name !== '' && name !== undefined ) {

switch ( typeof name ) {

case 'string':
case 'number':

path .push ( name );

break;

default:

throw new TypeError ( `service name must be a string or a number. Provided is of type ${ typeof name }` );

}

}

else
name = '';

// numbers are used as given and then coerced to a string, exactly as a property key would be

const key = '$' + name;

// both owned and Inherited properties are treated as services

const service = manifest [ key ];

switch ( typeof service ) {

// primitive service is returned as is

case 'boolean':
case 'number':
case 'bigint':
case 'string':
case 'symbol':

return service;

// function services are never treated as sub-manifests

case 'function': {

// a class service — a function whose `prototype` cannot be written — is constructed with `new`
// since `this` cannot be bound on a construct call, the manifest is handed over as an explicit first argument

const context = Object .freeze ( {

$: this .#processor .bind ( this, App .#path ( path ) ),
manifest,
path: [ ... path ]

} );

if ( Object .getOwnPropertyDescriptor ( service, 'prototype' ) ?.writable === false )
return new service ( manifest, context, ... rest );

return service .call ( manifest, context, ... rest );

};

// non-function/non-null object service is manifest of inner subapp

case 'object': {

if ( service === null )
break;

let subapp = service === manifest ? this : this .#cache .get ( service );

if ( ! subapp ) {

subapp = this .spawn ( service );

if ( ! ( subapp instanceof App ) )
throw new TypeError ( 'spawn must return an App' );

this .#cache .set ( service, subapp );

};

// private methods are class-scoped, so the path token cannot be intercepted by an overridden `engine`

return subapp .#processor ( path, ... rest );

};

};

// Service whose value is undefined or null is treated as missing
// in this case the main service is provided with full argv to be fully free on how to operate this call

if ( typeof manifest .$ === 'function' )
return this .#processor ( path, '', ... argv );

throw new ReferenceError ( `'${ path .map ( String ) .join ( ' ' ) }' service is missing` );

};

// classes that extends `App` should override `App .prototype .spawn ( manifest )` so that new subapps can be constructed using `App` subclasse constructor with the desired function signature

spawn ( manifest ) { return new App ( manifest ) };

};
