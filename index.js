// Fixes applied to this file:
//
// 1. 'path .concat ( name )' created a new array and discarded it, so 'path'
//    stayed empty forever: sub-manifest calls lost their trace and the final
//    ReferenceError always reported an empty service name. It is now
//    'path .push ( name )', which is the mutating call that was intended.
//
// 2. Symbol service names were used as-is, so two equivalent but distinct
//    symbols (different modules/realms) never matched the same service.
//    Symbol names are now normalised through 'Symbol .for', the same way
//    string and number names are merged with the '$' prefix.

export default class App {

static main = Symbol .for ( 'app/main' );

static HelloManifest = class HelloManifest {

[ App .main ] ( ... argv ) { return `Hello ${ argv .length ? argv .join ( ' ' ) : "World" }!` };

};

// manifest is user defined
constructor ( manifest = new App .HelloManifest ) {

if ( manifest === null || typeof manifest !== 'object' ) throw new TypeError ( 'manifest must be a non-function object of any class' );

this .#manifest = manifest;

// 'this .main' is non-writable/non-enumerable/non-configurable
Object .defineProperty ( this, 'main', { value: this .#main .bind ( this ) } );

};

#manifest;
#cache = new WeakMap;

static #Path = class Path extends Array {};

spawn ( manifest ) { return new App ( manifest ) };

#main ( ... argv ) {

const path = argv [ 0 ] instanceof App .#Path ? argv .shift () : new App .#Path;
let [ name, ... rest ] = argv;
const manifest = this .#manifest;

if ( ! argv .length )
name = App .main;

switch ( typeof name ) {

case 'symbol':
case 'string':
case 'number':

if ( name !== App .main )
path .push ( name );

break;

default: throw new TypeError ( 'service name must be a symbol, a string or a number. Provided is ' + String ( name ) );

};

// string and number names merge safely
// symbol names only merge safely once they are registered, so normalise them here
if ( typeof name === 'symbol' && Symbol .keyFor ( name ) === undefined )
name = Symbol .for ( name .description ?? '' );

const key = typeof name === 'symbol' ? name : '$' + name;

// both owned and Inherited properties are treated as services

const service = manifest [ key ];

switch ( typeof service ) {

case 'boolean':
case 'number':
case 'bigint':
case 'string':
case 'symbol':

return service;

// function services are never treated as sub-manifests

case 'function':

return service .call ( manifest, ... rest );

case 'object': {

if ( service === null )
break;

let subapp = this .#cache .get ( service );

if ( ! subapp )
// classes that extends App should pay attention to signature of this App class constructor and how it's called here
this .#cache .set ( service, subapp = this .spawn ( service ) );

return subapp .main ( path, ... rest );

};

};

// Service whose value is undefined or null is treated as missing
// in this case the main service is provided with full argv to be fully free on how to operate this call

if ( typeof manifest [ App .main ] === 'function' )
return this .main ( path, App .main, ... argv );

throw new ReferenceError ( `'${ path .map ( name => String ( name ) ) .join ( ' ' ) }' service is missing` );

};

};
