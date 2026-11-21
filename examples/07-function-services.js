import App from '@faddymichel/app';

class Counter {

	constructor ( { path }, start = 0 ) {

		this .path = path;
		this .value = start;

	};

	increment () { return ++ this .value };

};

const app = new App ( { $counter: Counter } );

const counter = app .$ ( 'counter', 10 );

console .log ( 'counter value after one increment:', counter .increment () ); // 11
