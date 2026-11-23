import App from '@faddymichel/app';

const app = new App ( {

	name: 'app',

	manifest: {

		$: {

			$list: ( context, ... argv ) => [ 'list', ... argv ],

			$ ( { path }, name ) { return `unknown service '${ name }' at [${ path }]` }

		},

		$ping: () => 'pong'

	}

} );

console .log ( 'ping service:', app .$ ( 'ping' ) );                                      // 'pong'
console .log ( 'list service of the default manifest:', app .$ ( 'list', 1 ) );           // [ 'list', 1 ]
console .log ( 'the same service asked for by the empty name:', app .$ ( '', 'list', 1 ) ); // [ 'list', 1 ]
console .log ( 'default service of the default manifest:', app .$ ( 'nope' ) );           // "unknown service 'nope' at [app]"
