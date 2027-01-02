#!/bin/sh
# Run only as the migration user with the key volume mounted read-write.
set -eu
version=${1:?Supply the next integer version}
case "$version" in ''|*[!0-9]*|0*) exit 2 ;; esac
[ "$version" -gt 1 ] && [ "$version" -le 2147483647 ] || exit 2
cd /home/app/.sport-club
umask 077
set -C
for field in email phone title messages; do
    test -s "$field.key"
    file="$field-v$version.key"
    if [ ! -e "$file" ]; then
        head -c 32 /dev/urandom > "$file"
    fi
    [ "$(wc -c < "$file")" -eq 32 ] || exit 1
done
echo "Prepared version $version. Back up the volume before activating it."
