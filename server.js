#!/usr/bin/env node

import App from './index.js';

class Store {

$new = Store;

constructor ( context = {} ) { console .log ( context ) };

  items = [];

  $add ( _, item ) { this .items .push ( item ); return this .items .length };

  $list () { return this .items .join ( ', ' ) };

get $ () { return this .$list };

};

try {

const { $ } = new App ( new Store );

console .log ( [

$ ( 'add', 'pen' ),
$ ( 'list' ),
$ ( undefined ),
$ ( 'new' )

] .join ( '\n' ) ); 

} catch ( error ) { console .error ( error ) };
