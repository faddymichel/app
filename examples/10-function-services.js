import App from '@faddymichel/app';

class Counter {

	constructor ( { path }, start = 0 ) {

		this .path = path;
		this .value = start;

	};

	increment () { return ++ this .value };

};

const app = new App ( { name: 'app', manifest: { $counter: ( ... argv ) => new Counter ( ... argv ) } } );

const counter = app .$ ( 'counter', 10 );

console .log ( 'path of the counter service:', counter .path );               // [ 'app' ]
console .log ( 'counter value after one increment:', counter .increment () ); // 11
