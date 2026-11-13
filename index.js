export default class App {

constructor ( manifest = {} ) {

if ( manifest === null || typeof manifest !== 'object' ) throw new TypeError ( 'manifest must be an object' );

this .#manifest = manifest;

Object .defineProperty ( this, 'main', { value: this .#main .bind ( this ) } );

};

#manifest;

#cache = new WeakMap;

#main ( ... argv ) {

if ( ! argv .length ) return this;

const [ key, ... rest ] = argv;
const manifest = this .#manifest;
const service = manifest [ key ];

if ( typeof service === 'function' ) return service .call ( manifest, ... rest );

if ( service !== null && typeof service === 'object' ) {

let subapp = this .#cache .get ( service );

if ( ! subapp ) {

subapp = new App ( service );

this .#cache .set ( service, subapp );

};

return subapp .main ( ... rest );

};

return service;
};

};

const { main } = new App;

main ( ... process .argv .slice ( 2 ) );
