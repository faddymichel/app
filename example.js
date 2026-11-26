export default class Notebook {

$ ( _, key, ... note ) {

if ( ! note .length )
return Object .keys ( this ) .filter ( property => property .startsWith ( '$' ) && this [ property ] instanceof Notebook .#Note ) .map ( property => this [ property ] );

this [ '$' + note .shift () ] = new Notebook .#Note ( note .join ( ' ' ) );

};

static #Note = class Note {



};

};
