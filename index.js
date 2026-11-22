// App
// Faddy Michel <faddymichel@gmail.com> (https://github.com/faddymichel)
// License: The Unlicense

export default class App {

#manifest;
#engine;

// the constructor builds the app around its manifest
// `name` is the label given to the engine function and is used as the root of every service path
// `manifest` is validated here because every later lookup assumes it is an object

constructor ( { name = '@faddymichel/app', manifest } ) {

// the App constructor takes a manifest: a non-null, non-function object of any class
// a manifest holds the services provided by this app, whether owned or inherited

if ( manifest === null || typeof manifest !== 'object' )
throw new TypeError ( 'manifest must be a non-function object of any class' );

this .#manifest = manifest;
this .#engine = Object .defineProperty ( this .#processor .bind ( this ), 'name', { value: name } );

// the app registers itself so that any branch reaching this manifest resolves back to this very app

this .#cache .set ( manifest, this );

};

// `$` exposes the engine: the bound processor function that resolves service names against the manifest
// it is the only public entry point, so the manifest and the cache stay private while callers keep a plain function to call

get $ () { return this .#engine };

// the cache is shared across the whole app tree: a spawned subapp drops its own cache and adopts its parent's one
// this way a manifest reached from any branch always resolves to one single app, cycles included

#cache = new WeakMap;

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

static #undefinedService = Symbol ( 'Undefined service name' );

#processor ( ... argv ) {

const { $ } = this;
const manifest = this .#manifest;

// processor path is private to it and cannot be forged
// it is copied on entry so that no caller ever sees it mutated
const path = App .#path ( argv [ 0 ] instanceof App .#Path ? argv .shift () : [ $ .name ] );

let [ name, ... rest ] = argv;

if ( name !== undefined && typeof name !== 'string' )
throw new TypeError ( `Couldn't process request at ${ path.value }: service name must be a string. Provided is of type ${ typeof name }` );

if ( ! argv .length || name === undefined )
name = App .#undefinedService;

const key = '$' + ( typeof name === 'symbol' ? '' : name );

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

const context = Object .freeze ( {

$: Object .defineProperty (

$ .bind ( this, App .#path ( path ) ),
'name', { value: path .value }

),
path: [ ... path ]

} );

// a class must be constructed while a plain function must be called

if ( Object .getOwnPropertyDescriptor ( service, 'prototype' ) ?.writable === false )
return new service ( context, ... rest );

return service .call ( manifest, context, ... rest );

};

// non-function/non-null object service is manifest of inner subapp

case 'object': {

if ( service === null )
break;

// the path is extended before the subapp is spawned, so that the subapp is named after its own path
// an empty or undefined name adds no segment, so a nested default manifest keeps the path of its parent

if ( typeof name === 'string' && name !== '' )
path .push ( name );

let subapp = this .#cache .get ( service );

if ( ! subapp ) {

subapp = this .spawn ( {

name: path .value,
manifest: service

} );

if ( ! ( subapp instanceof App ) )
throw new TypeError ( 'spawn must return an App' );

// the fresh subapp joins the tree cache, then it is registered in it

subapp .#cache = this .#cache;

this .#cache .set ( service, subapp );

};

return subapp .$ ( path, ... rest );

};

};

// Service whose value is undefined or null is treated as missing
// in this case the main service is provided with full argv to be fully free on how to operate this call

if ( manifest .$ !== undefined && manifest .$ !== null )
return $ ( path, '', ... argv );

if ( typeof name === 'symbol' || name === '' )
throw new ReferenceError ( `App at ${ path .value } provides no main service` );

throw new ReferenceError ( `App at ${ path .value } provides no service named "${ name }"` );

};

// classes that extends `App` should override `App .prototype .spawn ( manifest )` so that new subapps can be constructed using `App` subclasse constructor with the desired function signature

spawn ( manifest ) { return new App ( manifest ) };

};


