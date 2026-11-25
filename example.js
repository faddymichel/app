import App from './index.js';

// A to-do list is an app: every command is a service, and every item may grow
// its own sub-list, which is nothing but another to-do app grafted on this one.

class ToDo {

  items = new Map;
  sequence = 0;

  // the main service: with no name it lists the items,
  // with a name it does not know it says so

  $ ( { fallback, path }, name ) {

    if ( fallback )
      throw new ReferenceError ( `${ path .join ( '/' ) }: unknown command "${ name }"` );

    return [ ... this .items .values () ]
      .map ( item => `[${ item .done ? 'x' : ' ' }] ${ item .id } ${ item .title }` );

  }

  $add ( context, ... words ) {

    const id = String ( ++ this .sequence );

    this .items .set ( id, { id, title: words .join ( ' ' ), done: false } );

    return id;

  }

  $check ( context, id ) { return this .flag ( id, true ) }
  $uncheck ( context, id ) { return this .flag ( id, false ) }

  $delete ( context, id ) {

    delete this [ '$' + id ];

    return this .items .delete ( id );

  }

  // an item holding a sub-list: the new to-do app answers to the id of the item,
  // so `$ ( '2', 'add', 'milk' )` walks straight into it

  $todo ( context, ... words ) {

    const id = this .$add ( context, ... words );

    this [ '$' + id ] = new ToDo;

    return id;

  }

  // short names for the impatient

  '$+' ( context, ... words ) { return this .$add ( context, ... words ) }
  '$x' ( context, id ) { return this .$check ( context, id ) }
  '$o' ( context, id ) { return this .$uncheck ( context, id ) }
  '$-' ( context, id ) { return this .$delete ( context, id ) }

  // private: no leading `$`, so only the services above can reach it

  flag ( id, done ) {

    const item = this .items .get ( id );

    if ( ! item ) return false;

    item .done = done;

    return true;

  }

};

const list = new App ( { name: 'todo', manifest: new ToDo } );
const $ = list .$;

$ ( 'add', 'buy', 'milk' );           // '1'
$ ( 'todo', 'trip', 'to', 'rome' );   // '2', an item with a list of its own
$ ( '2', 'add', 'book', 'hotel' );    // '1', inside the sub-list
$ ( '2', 'x', '1' );                  // true, checked with the short name
$ ( 'x', '1' );                       // true

console .log ( $ () );        // [ '[x] 1 buy milk', '[ ] 2 trip to rome' ]
console .log ( $ ( '2' ) );   // [ '[x] 1 book hotel' ]

export default $;

}=
