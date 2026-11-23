import App from '@faddymichel/app';

const app = new App ( { name: 'demo', manifest: { $ping: () => 'pong' } } );

console .log ( 'name of the app:', app .name );                                    // 'demo'
console .log ( 'is it the name of the engine?', app .name === app .$ .name );      // true
console .log ( 'default name of an app:', new App ( { manifest: {} } ) .name );    // 'app'
