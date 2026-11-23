import App from '@faddymichel/app';

const items = [];

const app = new App ( {

	name: 'app',

	manifest: {

		$name: 'todo',

		$todo: {

			$add ( { $ }, title ) {

				const list = $ ( 'list' );

				list .push ( { title, done: false } );

				return list .length;

			},

			$done ( { $ }, index ) {

				$ ( 'list' ) [ index ] .done = true;

				return true;

			},

			$list: () => items,

			$ ( { path }, name ) {

				throw new ReferenceError ( `no todo action '${ name }' at [${ path }]` );

			}

		}

	}

} );

console .log ( 'number of todos after adding one:', app .$ ( 'todo', 'add', 'write docs' ) ); // 1
console .log ( 'is the first todo marked as done?', app .$ ( 'todo', 'done', 0 ) );           // true
console .log ( 'todo list:', app .$ ( 'todo', 'list' ) );                                     // [ { title: 'write docs', done: true } ]

try { app .$ ( 'todo', 'drop', 0 ) } catch ( { message } ) { console .log ( 'error message for an unknown todo action:', message ) };
// "no todo action 'drop' at [app,todo]"
