export default class App {

static main = Symbol .for ( 'app/main' );

constructor ( manifest = {

[ App .main ] ( ... argv ) { return `Hello ${ argv .length ? argv .join ( ' ' ) : "World" }!` }

} ) {

if ( manifest === null || typeof manifest !== 'object' ) throw new TypeError ( 'manifest must be an object of any class' );

this .#manifest = manifest;

// 'main' is non-writable/non-enumerable/non-configurable
Object .defineProperty ( this, 'main', { value: this .#main .bind ( this ) } );

};

#manifest;
#cache = new WeakMap;

async #main ( ... argv ) {

const [ name, ... rest ] = argv;
const manifest = this .#manifest;

switch ( typeof name ) {

case 'symbol':
case 'string':
case 'number': break;

default: throw new TypeError ( 'service name must be a symbol, a string or a number' );

};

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

if ( service !== null ) {

let subapp = this .#cache .get ( service );

if ( ! subapp )
// classes that extends App should pay attention to this App class constructor
this .#cache .set ( service, subapp = new this .constructor ( service ) );

return subapp .main ( ... rest );

};

};

case 'undefined': {

// Service whose value is undefined or null is treated as missing

const fallback = manifest [ App .main ];

// in this case the main service is provided with full argv to be fully free on how to operate this call

if ( typeof fallback === 'function' ) return fallback .call ( manifest, ... argv );

throw new ReferenceError ( `'${ String ( name ) }' service is missing` );

};

};

};

};
