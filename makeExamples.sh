#!/usr/bin/env bash

# Writes every JavaScript example found in README.md into examples/,
# one file per fenced ```js block, named after the section it belongs to.

set -euo pipefail

root="$( cd "$( dirname "${BASH_SOURCE[ 0 ]}" )" && pwd )"
readme="$root/README.md"
output="$root/examples"

[ -f "$readme" ] || { echo "README.md not found next to $0" >&2; exit 1; }

rm -rf "$output"
mkdir -p "$output"

awk -v output="$output" '

	# remember the current section, it names the files

	/^#+ / && ! inside {

		heading = $0;

		sub ( /^#+ +/, "", heading );

		heading = tolower ( heading );

		gsub ( /[^a-z0-9]+/, "-", heading );
		gsub ( /^-+/, "", heading );
		gsub ( /-+$/, "", heading );

		next;

	}

	# only JavaScript blocks become examples

	/^```js[[:space:]]*$/ && ! inside { inside = 1; body = ""; next }

	/^```/ && inside {

		inside = 0;

		count ++;

		name = sprintf ( "%s/%02d-%s.js", output, count, heading == "" ? "example" : heading );

		printf ( "%s", body ) > name;

		close ( name );

		print "wrote " name;

		next;

	}

	inside { body = body $0 "\n" }

' "$readme"

