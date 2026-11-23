import App from '@faddymichel/app';

const app = new App ( {

	name: 'app',

	manifest: {

		$math: {

			$add: ( context, a, b ) => a + b,
			$mul: ( context, a, b ) => a * b,

			$vector: {

				$length: ( context, x, y ) => Math .hypot ( x, y )

			}

		}

	}

} );

console .log ( 'sum of 2 and 3:', app .$ ( 'math', 'add', 2, 3 ) );                               // 5
console .log ( 'length of the vector 3, 4:', app .$ ( 'math', 'vector', 'length', 3, 4 ) );       // 5
