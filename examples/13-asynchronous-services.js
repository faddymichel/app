import App from '@faddymichel/app';

const app = new App ( {

	name: 'app',

	manifest: {

		async $fetch ( context, id ) { return { id } },

		$ready: () => Promise .resolve ( 'ready' )

	}

} );

console .log ( 'does the fetch service answer a promise?', app .$ ( 'fetch', 1 ) instanceof Promise ); // true
console .log ( 'awaited fetch service:', await app .$ ( 'fetch', 1 ) );                                // { id: 1 }
console .log ( 'awaited ready service:', await app .$ ( 'ready' ) );                                   // 'ready'
