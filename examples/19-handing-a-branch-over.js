import App from '@faddymichel/app';

class OpenApp extends App {

	#branches = new Map;

	spawn ( options ) {

		const subapp = super .spawn ( options );

		this .#branches .set ( options .name, subapp );

		return subapp;

	};

	at ( name ) { return this .#branches .get ( name ) };

};

const app = new OpenApp ( { name: 'app', manifest: { $math: { $add: ( c, a, b ) => a + b } } } );

console .log ( 'is the branch known before it is reached?', app .at ( 'math' ) !== undefined ); // false

app .$ ( 'math', 'add', 2, 3 );

const math = app .at ( 'math' );

console .log ( 'name of the branch app:', math .name );                      // 'math'
console .log ( 'is it rooted in the tree it came from?', math .root === app ); // true
console .log ( 'add service of the branch app:', math .$ ( 'add', 2, 3 ) );  // 5
