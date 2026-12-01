// App
// Faddy Michel <faddymichel@gmail.com> (https://github.com/faddymichel)
// License: The Unlicense

export default class App {

#manifest;
#engine;
#root;
#cache;

// the constructor builds the app around its manifest
// `name` is the label given to the engine function and is used as the root of every service path
// `manifest` is validated here because every later lookup assumes it is an object

// `root` is the app at the root of the tree this app joins
// it is left out by the app that starts a tree, and that app becomes its own root

constructor ( { name = 'app', manifest, root } ) {

// the App constructor takes a manifest: a non-null, non-function object of any class
// a manifest holds the services provided by this app, whether owned or inherited

if ( typeof name !== 'string' || ! name .length )
throw new TypeError ( 'name must be a non-empty string' );

if ( manifest === null || typeof manifest !== 'object' )
throw new TypeError ( 'manifest must be a non-function object of any class' );

this .#manifest = manifest;
this .#engine = Object .defineProperty ( this .#processor .bind ( this ), 'name', { value: name } );

if ( root === undefined ) {

// an app given no root starts a tree: it is its own root and owns the cache its whole tree shares
// it registers itself so that any branch reaching this manifest resolves back to this very app

this .#root = this;
this .#cache = new WeakMap;

this .#cache .set ( manifest, this );

}

else {

if ( ! ( root instanceof App ) )
throw new TypeError ( 'root must be an App' );

// an app given a root joins that tree and borrows its cache
// it is registered by the engine that spawned it, once that engine verified it

this .#root = root;
this .#cache = root .#cache;

};

};

// `$` exposes the engine: the bound processor function that resolves service names against the manifest
// it is the only public entry point, so the manifest and the cache stay private while callers keep a plain function to call

get $ () { return this .#engine };

// `name` exposes the label this app was built with, the first segment of every path it produces
// it saves callers, and subclasses, from reaching into the engine to read it

get name () { return this .#engine .name };

// `root` exposes the app at the root of the tree this app belongs to
// an app that started its own tree answers itself

get root () { return this .#root };

static #Path = class Path extends Array {

static get [ Symbol .species ] () { return Array }

get value () { return this .map ( String ) .join ( '/' ) };

};

// paths are always built by pushing, never by spreading into the constructor
// so that a single numeric name cannot hit the `new Array ( length )` overload

static #path ( names = [] ) {

const path = new App .#Path;

path .push ( ... names );

return path;

};

// `#missing` is the answer of `#resolve` for a service whose value is undefined or null
// it stays private, so no service can ever yield it and be read as a missing one

static #missing = Symbol ( 'missing' );

// `#Context` is the object handed to a function service as its first argument
// it is frozen, and its members are built only when the service reads them,
// so a service that only reads its arguments — the common case — costs one object and nothing else

static #Context = class Context {

// private names are lexically scoped, so none of these may repeat a name App declares:
// a `#path` or an `#engine` here would shadow `App .#path` and `App .prototype .#engine`
// inside this body, and every read of `$` would throw instead of reaching them

#app;
#route;
#bound;

constructor ( app, route, fallback ) {

this .#app = app;
this .#route = route;

// true only for a main service catching a request for a service that was missing,
// in which case the first argument is the name that was asked for

this .fallback = fallback;

// freezing the instance leaves the private fields writable,
// so the engine can still be built and kept on first read

Object .freeze ( this );

};

get $ () {

return this .#bound ??= Object .defineProperty (

this .#app .#engine .bind ( this .#app, App .#path ( this .#route ) ),
'name', { value: this .#route .value }

);

};

get path () { return [ ... this .#route ] };

};

#processor ( ... argv ) {

const manifest = this .#manifest;

// processor path is private to it and cannot be forged
// it is copied on entry so that no caller ever sees it mutated
const path = App .#path ( argv [ 0 ] instanceof App .#Path ? argv .shift () : [ this .#engine .name ] );

let [ name, ... rest ] = argv;

// a service name may also be a symbol, as long as it is registered in the global symbol registry:
// its key names the service, and the `_$` prefix keeps symbol services apart from string ones,
// so `Symbol .for ( 'x' )` reads `_$x` while `'x'` reads `$x`

const symbolic = typeof name === 'symbol';

// a symbol kept out of the registry has no key, so it names no property and can match no service
// rather than refusing the call, it is handed to the main service as a fallback,
// which reads the symbol itself, untouched, as the name it was asked to catch

let unregistered = false;

if ( symbolic ) {

const key = Symbol .keyFor ( name );

if ( key === undefined )
unregistered = true;

else
name = key;

};

// an unregistered symbol names nothing to look up, so the manifest is walked only for a name that may exist

if ( ! unregistered ) {

const prefix = symbolic ? '_$' : '$';

if ( name !== undefined && typeof name !== 'string' )
throw new TypeError ( `Couldn't process request at ${ path.value }: service name must be a string or a registered symbol. Provided is of type ${ typeof name }` );

// a missing name is read as the empty name, the name of the main service

if ( name === undefined )
name = '';

// both owned and Inherited properties are treated as services

const resolved = this .#resolve ( path, name, manifest [ prefix + name ], rest );

if ( resolved !== App .#missing )
return resolved;

};

// Service whose value is undefined or null is treated as missing
// in this case the main service is provided with full argv to be fully free on how to operate this call
// it is dispatched with the value just read, so a single request never walks the manifest twice
// and it is told, through `context .fallback`, that it was reached this way,
// so it never has to guess whether the first argument is a name it was asked to catch

if ( unregistered || symbolic || name !== '' ) {

const main = manifest .$;

if ( main !== undefined && main !== null )
return this .#resolve ( path, '', main, argv, true );

};

if ( ! symbolic && name === '' )
throw new ReferenceError ( `App at ${ path .value } provides no main service` );

throw new ReferenceError ( `App at ${ path .value } provides no service named ${ unregistered ? String ( name ) : symbolic ? `Symbol .for ( "${ name }" )` : `"${ name }"` }` );

};

// `#resolve` dispatches a service value that the processor already holds
// and answers `#missing` when there is nothing to dispatch, so the caller alone decides what a miss means
// `fallback` says whether this dispatch catches a request for a service that was missing,
// and it is handed as is to a function service in its context

#resolve ( path, name, service, rest, fallback = false ) {

const manifest = this .#manifest;

switch ( typeof service ) {

// primitive service is returned as is

case 'boolean':
case 'number':
case 'bigint':
case 'string':
case 'symbol':

return service;

// function services are never treated as sub-manifests

case 'function':

return service .call ( manifest, new App .#Context ( this, path, fallback ), ... rest );

// non-function/non-null object service is manifest of inner subapp

case 'object': {

if ( service === null )
break;

// a nameless branch, the main service, adds no segment to the path
// and names its subapp after the app holding it, whose path it shares

const named = name !== '';

if ( named )
path .push ( name );

let subapp = this .#cache .get ( service );

if ( ! subapp ) {

subapp = this .spawn ( { name: named ? name : this .#engine .name, manifest: service, root: this .#root } );

// the three guards are located by the path, so a rejected subapp says which request produced it

if ( ! ( subapp instanceof App ) )
throw new TypeError ( `Couldn't process request at ${ path .value }: spawn must return an App` );

// a subapp is adopted only once it confirms it wraps the very manifest it was spawned for
// so that a careless override cannot map a manifest to the app of another one, for the whole life of the tree

if ( ! subapp .#verify ( service ) )
throw new TypeError ( `Couldn't process request at ${ path .value }: spawn must return an App wrapping the manifest it was given` );

// a subapp that did not keep our root started a tree of its own, with a cache of its own
// caching it here would hide duplicate state behind a shared manifest, so it is refused instead

if ( subapp .#root !== this .#root )
throw new TypeError ( `Couldn't process request at ${ path .value }: spawn must return an App rooted in the tree it was spawned for` );

this .#cache .set ( service, subapp );

};

return subapp .$ ( path, ... rest );

};

};

// there was nothing to dispatch: the caller decides whether a main service catches it or an error is thrown

return App .#missing;

};

// `spawn` builds a subapp with the very class of the app spawning it,
// so a subclass whose constructor keeps the `{ name, manifest, root }` signature inherits its whole tree for free
// classes that extends `App` with another constructor signature should override `App .prototype .spawn ( options )` so that new subapps can be constructed with what that constructor needs

spawn ( options ) { return new this .constructor ( options ) };

// `#verify` answers whether this app wraps the given manifest, so the engine can check a spawned app without the manifest ever leaving the app

#verify ( manifest ) { return this .#manifest === manifest };

};

