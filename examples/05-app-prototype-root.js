import App from '@faddymichel/app';

const app = new App ( { name: 'app', manifest: { $inner: { $ping: () => 'pong' } } } );

console .log ( 'is an app that started its own tree its own root?', app .root === app );   // true
