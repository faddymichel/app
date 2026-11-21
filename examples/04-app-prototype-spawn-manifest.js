import App from '@faddymichel/app';

class LoggedApp extends App {

	#logger;

	constructor ( manifest, logger ) {

		super ( manifest );

		this .#logger = logger;

	};

	spawn ( manifest ) { return new LoggedApp ( manifest, this .#logger ) };

};

const app = new LoggedApp ( { $inner: { $ping: () => 'pong' } }, console );

console .log ( 'ping service of the nested manifest:', app .$ ( 'inner', 'ping' ) ); // 'pong'
