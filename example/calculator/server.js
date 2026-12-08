import { createInterface } from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';

import App from '@faddymichel/app';
import Calculator from '@faddymichel/app/example/calculator';

export default class Server {

prompt = 'calculate: ';

#user = createInterface ( { input, output } );

$ = new Calculator;

async _$serve ( { $ }, ... argv ) {

if ( ! argv .length ) {

const line = ( await this .#user .question ( this .prompt ) ) .trim ();

if ( ! line .length )
return $ ( Symbol .for ( 'serve' ) );

argv = [ ... line .matchAll ( /"([^"]*)"|'([^']*)'|(\S+)/g ) ]
.map ( ( [ , double, single, bare ] ) => double ?? single ?? bare );

};

console .log ( $ ( ... argv ) );

return $ ( Symbol .for ( 'serve' ) );

};

};

new App ( { name: 'calculator', manifest: new Server } )
.$ ( Symbol .for ( 'serve' ), ... process .argv .slice ( 2 ) );
