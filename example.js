export default class Notebook {

$ ( _, key, ... note ) {

if ( ! note .length )
return Object .keys ( this ) .filter ( property => property .startsWith ( '$' ) ) .map ( property => this [ property ] );

this [ '$' + note .shift () ] = new Notebook .#Note ( note .join ( ' ' ) );

};

static #Note = class Note {



};

};
