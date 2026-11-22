import App from '@faddymichel/app';

const app = new App ( {

	name: 'app',

	manifest: {

		$config: { $host: 'localhost', $port: 8080 },

		$server: {

			$url ( { $, path } ) {

				console .log ( 'path of the url service:', path ); // [ 'app', 'server' ]

				return `http://${ $ ( 'host' ) }:${ $ ( 'port' ) }`;

			},

			$host: 'localhost',
			$port: 8080

		}

	}

} );

console .log ( 'url service:', app .$ ( 'server', 'url' ) ); // 'http://localhost:8080'
