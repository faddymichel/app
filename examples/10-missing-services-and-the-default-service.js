import App from '@faddymichel/app';

const app = new App ( {

	name: 'app',

	manifest: {

		$ ( context, ... argv ) { return argv },

		$ping: () => 'pong'

	}

} );

console .log ( 'ping service:', app .$ ( 'ping' ) );                                      // 'pong'
console .log ( 'default service asked for by name:', app .$ ( '', 1, 2 ) );               // [ 1, 2 ]
console .log ( 'default service without a name:', app .$ () );                            // []
console .log ( 'default service caught as the fallback:', app .$ ( 'pong', 1 ) );         // [ 'pong', 1 ]
console .log ( 'a blank name is a name, never found:', app .$ ( '   ' ) );                // [ '   ' ]
