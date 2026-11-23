import App from '@faddymichel/app';

const app = new App ( {

	name: 'app',

	manifest: {

		$version: '1.0.0',

		$ping: () => 'pong',

		$secret: () => 'hidden',

		$services () {

			const names = new Set;

			for ( let object = this; object && object !== Object .prototype; object = Object .getPrototypeOf ( object ) )
			for ( const key of Object .getOwnPropertyNames ( object ) )
			if ( key .startsWith ( '$' ) )
			names .add ( key .slice ( 1 ) );

			// the main service answers to the empty name, and some services are not for everyone

			names .delete ( '' );
			names .delete ( 'secret' );

			return [ ... names ] .sort ();

		}

	}

} );

console .log ( 'services of the app:', app .$ ( 'services' ) ); // [ 'ping', 'services', 'version' ]
