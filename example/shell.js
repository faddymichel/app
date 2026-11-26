import { createInterface } from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';

import App from '@faddymichel/app';
import manifest from '@faddymichel/app/example';

// a shell is an app that keeps asking the user for a call, then makes it

class Shell extends App {

  constructor ( { name = 'shell', manifest, root, prompt = '> ' } = {} ) {

    super ( { name, manifest, root } );

    this .prompt = prompt;

  };

  // a line is an argument list: bare words, or anything between quotes

  static parse ( line ) {

    return [ ... line .matchAll ( /"([^"]*)"|'([^']*)'|(\S+)/g ) ]
      .map ( ( [ , double, single, bare ] ) => double ?? single ?? bare );

  };

  async run () {

    const terminal = createInterface ( { input, output } );

    try {

      for ( ;; ) {

        const line = ( await terminal .question ( this .prompt ) ) .trim ();

        if ( ! line ) continue;

        if ( line === 'exit' || line === 'quit' ) break;

        try { console .log ( JSON .stringify ( await this .$ ( ... Shell .parse ( line ) ) ?? null, null, 2 ) ) }
        catch ( error ) { console .error ( error .message ) }

      };

    }

    finally { terminal .close () };

  };

};

await new Shell ( { manifest } ) .run ();

export default Shell;
