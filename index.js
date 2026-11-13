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

$stringService = "This is a string returned by the 'stringService'";

$numberService = 42;

$functionService ( ... argv ) {

const good = [ "This is the value returned by the 'functionService'" ];

if ( ! argv .length )
good .push ( "No arguments were provided during this call" );

else
good .push ( "Here are the provided arguments:", ... argv .map ( ( argument, index ) => `${ ++index }. ${ argument }` ) );

return good .join ( '\n' );

};

$asyncService = async ( ... argv ) => `This is a value resolved by the 'asyncService' with ${ argv .length } argument(s)`;

$throwingService ( ) {

throw new Error ( "This is an error thrown by the 'throwingService'" );

};

$objectService = {

[ Symbol .for ( 'app/main' ) ] ( ... argv ) {

const good = [ "This is the main service of the 'objectService' sub manifest" ];

if ( ! argv .length )
good .push ( "No arguments were provided during this call" );

else
good .push ( "Here are the provided arguments:", ... argv .map ( ( argument, index ) => `${ ++index }. ${ argument }` ) );

return good .join ( '\n' );

},

$stringService: "This is a string returned by the 'objectService' sub manifest",

$functionService ( ... argv ) {

return `This is a value returned by the 'functionService' of the 'objectService' sub manifest with ${ argv .length } argument(s)`;

},

$objectService: {

$stringService: "This is a string returned by the deepest sub manifest"

}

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

if ( ! argv .length || manifest [ key ] === undefined ) {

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
