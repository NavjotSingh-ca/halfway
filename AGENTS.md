# Adding a command

1. Add it to `kill/commands.py`: how to prepare, the command, a check of the result, and a cleanup.
   The check must exit 0 only when everything is right, and 3 when it is right but extra files stayed behind.
2. Add its words to `kill/words.py`, and how to recognise it. Use `like` for commands that are close but were not tested themselves.
   Add a few ways to write it to `tests/all.test.mjs`.
3. Run `python3 kill/run.py <id>`, then `python3 site/build.py && npm test`.

Never write a result by hand. If a number looks wrong, run the test again.
The tests create and delete files in `/tmp/halfway-*`, `/var/tmp/halfway-my` and `/dev/shm/halfway-mv`, and start their own databases. Use a computer you can throw away.
