import App from '@faddymichel/app';

const app = new App ( {

	name: 'app',

	manifest: {

		$ ( context, name, ... rest ) { return `unknown service '${ name }'` },

		$ping: () => 'pong'

	}

} );

console .log ( 'ping service:', app .$ ( 'ping' ) );                             // 'pong'
console .log ( 'default service for a missing name:', app .$ ( 'pong' ) );       // "unknown service 'pong'"
console .log ( 'default service without a name:', app .$ () );                   // "unknown service 'undefined'"
