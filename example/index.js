export default class Notebook {

$ ( _, key, ... note ) {

if ( ! note .length )
return Object .keys ( this ) .filter ( key => key .startsWith ( '$' ) && this [ key ] instanceof Notebook .#Note ) .map ( key => this [ key ] );

this [ '$' + note .shift () ] = new Notebook .#Note ( note .join ( ' ' ) );

};

static #Note = class Note {



};

};
