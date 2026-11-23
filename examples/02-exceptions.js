import App from '@faddymichel/app';

class Services {

	$name () { return 'services' };

};

try { new App ( { manifest: null } ) } catch ( { message } ) { console .log ( 'error message for a null manifest:', message ) };   // 'manifest must be a non-function object of any class'
try { new App ( { manifest: () => {} } ) } catch ( { name } ) { console .log ( 'error name for a function manifest:', name ) };    // 'TypeError'
try { new App () } catch ( { name } ) { console .log ( 'error name for a missing options object:', name ) };                       // 'TypeError'
try { new App ( { name: '', manifest: {} } ) } catch ( { message } ) { console .log ( 'error message for an empty app name:', message ) };            // 'name must be a non-empty string'
try { new App ( { manifest: {}, cache: new Map } ) } catch ( { name } ) { console .log ( 'error name for a cache that is not a WeakMap:', name ) };   // 'TypeError'

const app = new App ( { name: 'services', manifest: new Services () } );

console .log ( 'is a class instance a valid manifest?', app instanceof App );                                                      // true, inherited `$…` properties are services
console .log ( 'name service of the class instance:', app .$ ( 'name' ) );                                                         // 'services'
