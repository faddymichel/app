import App from '@faddymichel/app';

const app = new App ( { name: 'app', manifest: { $version: '1.0.0', $port: 8080 } } );

console .log ( 'version service:', app .$ ( 'version' ) ); // '1.0.0'
console .log ( 'port service:', app .$ ( 'port' ) );       // 8080
