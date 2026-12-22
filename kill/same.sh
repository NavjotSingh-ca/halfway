# same.sh result original [options for diff]: 0 the same, 1 something is missing or damaged, 3 all there, but extra files were left behind
o=$(diff -rq "${@:3}" "$1" "$2" 2>&1); [ -z "$o" ] && exit 0
bad=$(printf '%s\n' "$o" | grep -v "^Only in $1"); if [ -n "$bad" ]; then printf '%s\n' "$bad" | head -5; exit 1; fi
printf '%s\n' "$o" | head -5; exit 3
