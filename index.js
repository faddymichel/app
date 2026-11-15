// What's blocking this code: the stray ';' right after the 'switch' block inside '#main'.
// 'if ( ... ) switch ( ... ) { ... };' closes the 'if' with that empty statement,
// so the 'else' below it has no 'if' left to attach to and the whole module dies
// at parse time with 'SyntaxError: Unexpected token else'.
// Fix: drop that semicolon, a statement body of an 'if'/'else' never needs one.
// (Side note, not a blocker: 'spawn' hardcodes 'new App ( manifest )', so subclasses
// spawn plain App sub-apps instead of instances of themselves.)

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

const manifest = this .#manifest;
const path = argv [ 0 ] instanceof App .#Path ? argv .shift () : new App .#Path;

let [ name, ... rest ] = argv;

if ( typeof name === 'string' )
name = name .trim ();

if ( argv .length && name !== '' )

switch ( typeof name ) {

case 'string':
case 'number':

path .push ( name );

break;

default: throw new TypeError ( 'service name must be a string or a number. Provided is ' + String ( name ) );

}

else
name = '';

let key = '$' + name;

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
