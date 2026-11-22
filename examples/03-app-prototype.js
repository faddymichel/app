import App from '@faddymichel/app';

const app = new App ( { name: 'app', manifest: { $greet: () => 'Hello world' } } );

const { $ } = app;

console .log ( 'greet service from the destructured engine:', $ ( 'greet' ) );   // 'Hello world'
console .log ( 'is the engine always the same function?', $ === app .$ );        // true
console .log ( 'name of the engine:', $ .name );                                 // 'app'
