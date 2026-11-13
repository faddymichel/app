export default class App {

static #TestManifest = class TestManifest {

[ Symbol .for ( 'app/main' ) ] ( ... argv ) {

const good = [ "This is the main service of this test manifest" ];

if ( ! argv .length )
good .push ( "No arguments were provided during this call" );

else
good .push ( "Here are the provided arguments:", ... argv .map ( ( argument, index ) => `${ ++index }. ${ argument }` ) );

return good .join ( '\n' );

};

};

constructor ( manifest = new App .#TestManifest ) {

if ( manifest === null || typeof manifest !== 'object' ) throw new TypeError ( 'manifest must be an object' );

this .#manifest = manifest;

Object .defineProperty ( this, 'main', { value: this .#main .bind ( this ) } );

};

#manifest;
#cache = new WeakMap;

async #main ( ... argv ) {

let [ name, ... rest ] = argv;
const manifest = this .#manifest;
const key = '$' + name;

if ( ! argv .length || ! manifest [ key ] ) {

const fallback = manifest [ Symbol .for ( 'app/main' ) ];

if ( typeof fallback === 'function' ) return fallback .call ( manifest, ... argv );

throw new ReferenceError ( `unknown service '${ String ( name ) }'` );

};

const service = manifest [ key ];

if ( typeof service === 'function' ) return service .call ( manifest, ... rest );

if ( service !== null && typeof service === 'object' ) {

let subapp;

if ( this .#cache .has ( service ) )
subapp = this .#cache .get ( service );

else {

subapp = new App ( service );

this .#cache .set ( service, subapp );

};

return subapp .main ( ... rest );

};

return service;

};

};
