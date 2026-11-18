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

if ( ! argv .length || name === undefined )
name = '';

if ( typeof name !== 'string' )
throw new TypeError ( `service name must be a string. Provided is of type ${ typeof name }` );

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

const context = Object .freeze ( {

$: this .engine .bind ( this, App .#path ( path ) ),
path: [ ... path ]

} );

// a class must be constructed while a plain function must be called
// class detection is not reliable so both forms are attempted
// and only a rejection of the form itself falls back to the other one

const source = Function .prototype .toString .call ( service );

if (

Object .getOwnPropertyDescriptor ( service, 'prototype' ) ?.writable === false
|| /^\s*class[\s{]/ .test ( source )

) {

try { return new service ( context, ... rest ) }

catch ( error ) {

if ( error instanceof TypeError && /is not a constructor/ .test ( error .message ) )
throw new TypeError ( `'${ [ ... path, name ] .filter ( name => name !== '' ) .join ( ' ' ) }' service cannot be constructed` );

throw error;

};

};

try { return service .call ( manifest, context, ... rest ) }

catch ( error ) {

if ( error instanceof TypeError && /without 'new'|requires 'new'/ .test ( error .message ) )
return new service ( context, ... rest );

throw error;

};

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

return subapp .engine ( path, ... rest );

};

};

// Service whose value is undefined or null is treated as missing
// in this case the main service is provided with full argv to be fully free on how to operate this call

if ( typeof manifest .$ === 'function' )
return this .engine ( path, '', ... argv );

throw new ReferenceError ( `'${ path .map ( String ) .join ( ' ' ) }' service is missing` );

};

// classes that extends `App` should override `App .prototype .spawn ( manifest )` so that new subapps can be constructed using `App` subclasse constructor with the desired function signature

spawn ( manifest ) { return new App ( manifest ) };

};
