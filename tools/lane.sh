#!/usr/bin/env bash
# Run a heavy command (Playwright, full builds) in one of two shared places.
# Usage: tools/lane.sh <command...>. Waits for a free place, then runs.
set -u
[ $# -gt 0 ] || {
	echo "usage: tools/lane.sh <command...>" >&2
	exit 2
}
dir="${TMPDIR:-/tmp}/driveaashan-lanes-$(id -u)"
mkdir -p "$dir"
while :; do
	for lane in 1 2; do
		exec 9>"$dir/$lane.lock"
		if flock -n 9; then
			"$@"
			exit $?
		fi
	done
	sleep 2
done
