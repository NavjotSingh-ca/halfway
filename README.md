# Halfway

**A command got killed. You run it again and it says it worked. Did it?**

Not always. We killed <!--commands-->81<!--/--> commands <!--kills-->2,407<!--/--> times, ran each one again and checked the result. <!--broken-->27<!--/--> of them can say it worked while files are missing, damaged or there twice.

[See all commands](https://navjotsingh-ca.github.io/halfway/)

<!--table-->
| Command | Second try says it worked, but the result is wrong |
| --- | --- |
| `sqlite3 < file.sql` | 30 of 30 kills |
| `a loop that appends with >>` | 18 of 18 kills |
| `wget` | 29 of 30 kills |
| `redis-cli --pipe, adding to a list` | 28 of 30 kills |
| `ffmpeg` | 28 of 30 kills |
| `wget -nc (skip if it exists)` | 28 of 30 kills |
| `test -f file || curl -o file` | 28 of 30 kills |
| `pipx install` | 27 of 30 kills |
| `cp -r folder new-name` | 27 of 30 kills |
| `test -d folder || tar -xzf` | 27 of 30 kills |
| `mv folder to another disk` | 26 of 29 kills |
| `psql -f file.sql` | 24 of 30 kills |
| `mysql < file.sql` | 22 of 30 kills |
| `tar -xzf --skip-old-files` | 21 of 30 kills |
| `unzip -n (keep files that exist)` | 21 of 30 kills |
| `make, with a recipe that writes using >` | 14 of 30 kills |
| `uv pip install` | 13 of 30 kills |
| `cp -rn folder . (keep files that exist)` | 13 of 30 kills |
| `uv sync` | 11 of 30 kills |
| `python -m venv` | 10 of 30 kills |
| `npm install, with a lock file` | 7 of 30 kills |
| `git stash` | 5 of 30 kills |
| `npm install` | 4 of 30 kills |
| `npm create vite` | 2 of 30 kills |
| `poetry install` | 2 of 30 kills |
| `make, for a C program` | 2 of 30 kills |
| `git submodule update --init` | 2 of 30 kills |
<!--/-->

<!--stuck-->16<!--/--> more commands fail until you clean up, <!--leftovers-->6<!--/--> get it right but leave extra files or end with an error, and <!--safe-->32<!--/--> were right every time.

## Use it

**Claude Code.** This plugin speaks up only when a command was stopped and needs a cleanup:

```
/plugin install halfway --marketplace NavjotSingh-ca/halfway
```

**Any agent with MCP**

```json
{ "mcpServers": { "halfway": { "command": "npx", "args": ["-y", "github:NavjotSingh-ca/halfway", "mcp"] } } }
```

**In a terminal.** It needs Node.js 18 or newer:

```bash
npx -y github:NavjotSingh-ca/halfway "npm install"
```

It only looks things up. It never runs or deletes anything, and works offline.

## How it is tested

1. Run the command to the end three times, to know how long it takes and when it writes files.
2. Kill it at about 30 different moments: 20 times hard (SIGKILL), 10 times gently first (SIGTERM).
3. After each kill, run the same command again and check the result: every file, or every row.
4. If it is wrong, run the cleanup and check again. The cleanups worked <!--cleanups-->1,426 of 1,426<!--/--> times.

Everything runs twice, once on our computer and once on GitHub's. Of <!--both-->0<!--/--> commands tested on both, <!--same-->0<!--/--> got the same verdict.

## Know before you rely on it

- Half of the kills were aimed at the time when files are written. The numbers show what can happen, not how often it happens in daily life.
- Everything ran on Linux, with small examples and full download caches.
- "Safe" means that nothing went wrong in these tries.
- Some cleanups throw away changes. Read the warning next to them.
- Made with AI (Claude), and no other person has reviewed it yet.

## Check it yourself

`python3 kill/run.py npm-install` runs one test. Use a computer you can throw away. The results of every single kill are in [`data/`](data).

## Related

[CLI Agent Spec](https://github.com/cli-agent-spec/cli-agent-spec.github.io) is for people who build command line tools. [doover](https://github.com/CaydenChik/doover) can undo commands that an agent ran.

## License

Code: [MIT](LICENSE). Data: [CC0](data/LICENSE), free to use for anything. Fonts on the website: SIL Open Font License.
