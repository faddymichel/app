export default class App {

constructor ( manifest = new App .#TestManifest ) {

if ( manifest === null || typeof manifest !== 'object' ) throw new TypeError ( 'manifest must be an object of any class' );

this .#manifest = manifest;

Object .defineProperty ( this, 'main', { value: this .#main .bind ( this ) } );

};

#manifest;
#cache = new WeakMap;

async #main ( ... argv ) {

const [ name, ... rest ] = argv;
const manifest = this .#manifest;

// registered symbols are resolved through their registry key, prefixed with '_' to never collide with string names

const key = typeof name === 'symbol' ? '$_' + Symbol .keyFor ( name ) : '$' + name;

// both owned and Inherited properties are treated as services

const service = manifest [ key ];

switch ( typeof service ) {

case 'boolean':
case 'number':
case 'string':
case 'symbol':

return service;

// function services are never treated as sub-manifests

case 'function':

return service .call ( manifest, ... rest );

case 'object':

if ( service !== null ) {

let subapp;

if ( this .#cache .has ( service ) )
this .#cache .set ( service, new App ( service ) );

return this .#cache .get ( service ) .main ( ... rest );

};

case 'undefined':

// Service whose value is undefined or null is treated as missing

const fallback = manifest [ Symbol .for ( 'app/main' ) ];

// in this case the main service is provided with full argv to be fully free on how to operate this call

if ( typeof fallback === 'function' ) return fallback .call ( manifest, ... argv );

throw new ReferenceError ( `'${ String ( name ) }'` service is missing` );

};

};

};

};
