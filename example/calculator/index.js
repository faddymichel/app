export default class Calculator {

$ ( { path, $ }, ... argv ) {

return $ ( Symbol .for ( 'result' ), argv .length ? argv .shift () : this .#result, ... argv );

};

$plus ( { $ }, value, ... argv ) {

return $ ( Symbol .for ( 'result' ), this .#result + value );

};

$minus ( { $ }, value, ... argv ) {

return $ ( Symbol .for ( 'result' ), this .#result - value );

};

$by ( { $ }, value, ... argv ) {

return $ ( Symbol .for ( 'result' ), this .#result * value );

};

$over ( { $ }, value, ... argv ) {

return $ ( Symbol .for ( 'result' ), this .#result / value );

};

#result = 0;

_$result ( { $, path }, value, ... argv ) {

if ( isNaN ( value = parseFloat ( value ) ) )
throw "Input value is not a number: " + String ( value );

this .#result = value;

return $ ( ... argv );

};

};
