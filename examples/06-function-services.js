import App from '@faddymichel/app';

const app = new App ( {

	name: 'app',

	manifest: {

		$sum: ( context, ... numbers ) => numbers .reduce ( ( a, b ) => a + b, 0 )

	}

} );

console .log ( 'sum of 1, 2 and 3:', app .$ ( 'sum', 1, 2, 3 ) ); // 6
