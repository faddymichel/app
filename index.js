export default class App {

constructor () {

Object .defineProperty ( this, 'main', { value: this .#main .bind ( this ) } );

};

#cache = new WeakMap;

#main ( ... argv ) {

if ( ! argv .length ) return this;

const [ key, ... rest ] = argv;

const service = ( this .manifest ?? {} ) [ key ];

if ( typeof service === 'function' ) return service .call ( this, ... rest );

if ( service !== null && typeof service === 'object' ) {

let subapp = this .#cache .get ( service );

if ( ! subapp ) {

subapp = Object .assign ( new App, { manifest: service } );

this .#cache .set ( service, subapp );

};

return subapp .main ( ... rest );

};

return service;
};

};

const { main } = new App;

main ( ... process .argv .slice ( 2 ) );
