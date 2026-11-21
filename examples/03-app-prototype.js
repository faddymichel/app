import App from '@faddymichel/app';

const app = new App ( { $greet: () => 'Hello world' } );

const { $ } = app;

console .log ( 'greet service from the destructured engine:', $ ( 'greet' ) );   // 'Hello world'
console .log ( 'is the engine always the same function?', $ === app .$ );        // true
