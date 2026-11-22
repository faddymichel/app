import App from '@faddymichel/app';

const app = new App ( {

	name: 'demo',

	manifest: {

		$name: 'demo',

		$greet ( { $ }, who = 'world' ) { return `Hello ${ who }, from ${ $ ( 'name' ) }` }

	}

} );

console .log ( 'name service:', app .$ ( 'name' ) );                                  // 'demo'
console .log ( 'greet service:', app .$ ( 'greet' ) );                                // 'Hello world, from demo'
console .log ( 'greet service with a name:', app .$ ( 'greet', 'Faddy' ) );           // 'Hello Faddy, from demo'
