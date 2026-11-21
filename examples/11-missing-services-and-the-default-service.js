import App from '@faddymichel/app';

const app = new App ( { $math: { $add: ( c, a, b ) => a + b } } );

try { app .$ ( 'math', 'div', 6, 3 ) } catch ( { message } ) { console .log ( 'error message for a missing service:', message ) };
// "Service 'div' at [App: . math] is missing"
