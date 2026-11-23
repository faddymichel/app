import App from '@faddymichel/app';

const manifest = { $ping: () => 'pong' };

manifest .$self = manifest;

const app = new App ( { name: 'app', manifest } );

console .log ( 'ping service reached through the self references:', app .$ ( 'self', 'self', 'ping' ) ); // 'pong'
