export default class App {

static HelloManifest = class HelloManifest { $ ( ... argv ) { return `Hello ${ argv .length ? argv .join ( ' ' ) : "World" }!` } };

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

// without a name, the main service 'manifest .$' is requested
// string and number names merge safely into the '$' prefixed key

let key = '$';

if ( argv .length )

switch ( typeof name ) {

case 'string':
case 'number':

path .push ( name );
key += name;

break;

default: throw new TypeError ( 'service name must be a string or a number. Provided is ' + String ( name ) );

};

else
rest = [];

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

if ( key !== '$' && typeof manifest .$ === 'function' )
return manifest .$ ( ... argv );

throw new ReferenceError ( `'${ path .map ( name => String ( name ) ) .join ( ' ' ) }' service is missing` );

};

};
