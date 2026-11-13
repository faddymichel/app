export default class App {

constructor ( manifest = {

hello: ( ... argv ) => console .log ( "Hello " + ( argv .length ? argv .join ( ' ' ) : "World!" ) )

} ) {

if ( manifest === null || typeof manifest !== 'object' ) throw new TypeError ( 'manifest must be an object' );

this .#manifest = manifest;

Object .defineProperty ( this, 'main', { value: this .#main .bind ( this ) } );

};

#manifest;
#cache = new WeakMap;

#main ( ... argv ) {

if ( ! argv .length ) return this;

let [ key, ... rest ] = argv;
const manifest = this .#manifest;

if ( ! Object .hasOwn ( manifest, key ) ) {

const fallback = manifest [ Symbol .for ( 'app/main' ) ];

if ( typeof fallback === 'function' ) return fallback .call ( manifest, ... argv );

throw new ReferenceError ( `unknown service "${ String ( key ) }"` );

};

const service = manifest [ key ];

if ( typeof service === 'function' ) return service .call ( manifest, ... rest );

if ( service !== null && typeof service === 'object' ) {

let subapp;

if ( this .#cache .has ( service ) )
subapp = this .#cache .get ( service );

else {

subapp = new this .constructor ( service );

this .#cache .set ( service, subapp );

};

return subapp .main ( ... rest );

};

return service;

};

};
