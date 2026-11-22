import App from '@faddymichel/app';

class Store {

	#items = new Map;

	set ( key, value ) { this .#items .set ( key, value ); return value };
	get ( key ) { return this .#items .get ( key ) };

};

const items = [];

const app = new App ( {

	name: 'app',

	manifest: {

		$name: 'todo',

		$store: new Store,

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

try { app .$ ( 'todo', 'remove', 0 ) } catch ( { message } ) { console .log ( 'error message for an unknown todo action:', message ) };
// "no todo action 'remove' at [app,todo]"
