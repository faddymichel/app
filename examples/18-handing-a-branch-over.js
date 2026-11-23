import App from '@faddymichel/app';

const app = new App ( {

	name: 'app',

	manifest: {

		$math: {

			$engine: ( { $ } ) => $,

			$add: ( context, a, b ) => a + b

		}

	}

} );

const math = app .$ ( 'math', 'engine' );

console .log ( 'name of the branch engine:', math .name );                   // 'app/math'
console .log ( 'add service called on the branch:', math ( 'add', 2, 3 ) );  // 5
