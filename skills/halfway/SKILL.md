---
name: halfway
description: "What a command leaves behind when it was killed, timed out, was cancelled or lost its connection, and the cleanup that was tested. Use BEFORE running such a command again: npm, pnpm, pip, uv, pipx, git, make, psql, mysql, sqlite3, pg_restore, migrations, cp, mv, tar, unzip, curl, wget, ffmpeg and others. Some report success on the second try while files are missing or rows are there twice."
license: MIT
---

# Halfway

A command that was killed can leave half-written files. The second try often says it worked without repairing them.

1. Look the command up, in quotes:

   ```bash
   npx -y github:NavjotSingh-ca/halfway "npm install"
   ```

   Exit code 0: safe to run again. 1: read what it says first. 3: not tested, or a part of the line was not.
   The first line says what to do: just run it again, run it again and clean up only if it fails, or clean up first.
2. Read the "Careful" line above the cleanup. Some cleanups delete a folder or a whole database. Ask before you do that.
   Put real names in the place of <names>, and look first that they are the right ones.
3. Clean up if it says so, run it again, and check the result itself, not only the exit code.

If the command was not tested: look for half-written files, lock files and rows that are there twice, or start again in an empty folder.
