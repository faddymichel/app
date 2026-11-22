import App from '@faddymichel/app';

const app = new App ( { name: 'app', manifest: { $math: { $add: ( c, a, b ) => a + b } } } );

try { app .$ ( 'math', 'div', 6, 3 ) } catch ( { message } ) { console .log ( 'error message for a missing named service:', message ) };
// 'App at app/math provides no service named "div"'

try { app .$ () } catch ( { message } ) { console .log ( 'error message for a missing default service:', message ) };
// 'App at app provides no main service'
