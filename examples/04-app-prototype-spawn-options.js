import App from '@faddymichel/app';

class LoggedApp extends App {

	#logger;

	constructor ( { name, manifest, cache, logger } ) {

		super ( { name, manifest, cache } );

		this .#logger = logger;

	};

	spawn ( options ) { return new LoggedApp ( { ... options, logger: this .#logger } ) };

};

const app = new LoggedApp ( {

	name: 'app',
	manifest: { $inner: { $ping: () => 'pong' } },
	logger: console

} );

console .log ( 'ping service of the nested manifest:', app .$ ( 'inner', 'ping' ) ); // 'pong'
