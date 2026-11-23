import App from '@faddymichel/app';

const app = new App ( {

	name: 'app',

	manifest: {

		$ ( { fallback }, ... argv ) { return { fallback, argv } },

		$ping: () => 'pong'

	}

} );

console .log ( 'ping service:', app .$ ( 'ping' ) );                                      // 'pong'
console .log ( 'main service asked for by name:', app .$ ( '', 1, 2 ) );                  // { fallback: false, argv: [ 1, 2 ] }
console .log ( 'main service without a name:', app .$ () );                               // { fallback: false, argv: [] }
console .log ( 'main service caught as the fallback:', app .$ ( 'pong', 1 ) );            // { fallback: true, argv: [ 'pong', 1 ] }
console .log ( 'a blank name is a name, never found:', app .$ ( '   ' ) );                // { fallback: true, argv: [ '   ' ] }
