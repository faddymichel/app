// App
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

#engine = Object .defineProperty (

this .#processor .bind ( this ),
'name', { value: '@faddymichel/app' }

);

get $ () { return this .#engine };

#cache = new WeakMap;

static #Path = class Path extends Array {

static get [ Symbol .species ] () { return Array }

get value () { return [ '@faddymichel/app: .', ... this ] .map ( String ) .join ( ' ' ) };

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

const manifest = this .#manifest;

// processor path is private to it and cannot be forged
// it is copied on entry so that no caller ever sees it mutated
const path = App .#path ( argv [ 0 ] instanceof App .#Path ? argv .shift () : [] );

let [ name, ... rest ] = argv;

if ( name !== undefined && argv .length && typeof name !== 'string' )
throw new TypeError ( `service name must be a string. Provided is of type ${ typeof name }` );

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

this .$ .bind ( this, App .#path ( path ) ),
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

let subapp = service === manifest ? this : this .#cache .get ( service );

if ( ! subapp ) {

subapp = this .spawn ( service );

if ( ! ( subapp instanceof App ) )
throw new TypeError ( 'spawn must return an App' );

this .#cache .set ( service, subapp );

};

if ( name !== '' )
path .push ( name );

return subapp .$ ( path, ... rest );

};

};

// Service whose value is undefined or null is treated as missing
// in this case the main service is provided with full argv to be fully free on how to operate this call

if ( typeof manifest .$ === 'function' )
return this .$ ( path, '', ... argv );

if ( typeof name === 'symbol' || name === '' )
throw new ReferenceError ( `${ path .value } provides no main service` );

throw new ReferenceError ( `${ path .value } provides no service named "${ name }"` );

};

// classes that extends `App` should override `App .prototype .spawn ( manifest )` so that new subapps can be constructed using `App` subclasse constructor with the desired function signature

spawn ( manifest ) { return new App ( manifest ) };

};
