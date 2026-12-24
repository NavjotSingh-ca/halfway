# Halfway

**A command got killed. You run it again and it says it worked. Did it?**

Not always. We killed <!--commands-->104<!--/--> commands <!--kills-->8,558<!--/--> times, ran each one again and checked the result. <!--broken-->31<!--/--> of them can say it worked while files are missing, damaged or there twice.

[See all commands](https://navjotsingh-ca.github.io/halfway/)

<!--table-->
| Command | Second try says it worked, but the result is wrong |
| --- | --- |
| `a loop that appends with >>` | 62 of 62 kills |
| `sqlite3 < file.sql` | 89 of 90 kills |
| `redis-cli --pipe, adding to a list` | 87 of 90 kills |
| `wget` | 86 of 90 kills |
| `wget -nc (skip if it exists)` | 86 of 90 kills |
| `CREATE INDEX CONCURRENTLY IF NOT EXISTS, stopped with Ctrl-C` | 28 of 30 kills |
| `cp -r folder new-name` | 110 of 120 kills |
| `test -f file \|\| curl -o file` | 82 of 90 kills |
| `test -d folder \|\| tar -xzf` | 82 of 90 kills |
| `mv folder to another disk` | 79 of 89 kills |
| `pipx install` | 103 of 120 kills |
| `ffmpeg` | 77 of 90 kills |
| `psql -f file.sql` | 75 of 90 kills |
| `mysql < file.sql` | 70 of 90 kills |
| `unzip -n (keep files that exist)` | 67 of 90 kills |
| `tar -xzf --skip-old-files` | 86 of 120 kills |
| `make, with a recipe that writes using >` | 46 of 90 kills |
| `cp -rn folder . (keep files that exist)` | 58 of 120 kills |
| `uv pip install` | 36 of 90 kills |
| `uv sync` | 32 of 90 kills |
| `python -m venv` | 27 of 90 kills |
| `npm install, with a lock file` | 23 of 90 kills |
| `git stash` | 24 of 120 kills |
| `npm install` | 13 of 90 kills |
| `uv add <package>` | 11 of 90 kills |
| `mvn package` | 3 of 30 kills |
| `poetry install` | 6 of 90 kills |
| `git submodule update --init` | 7 of 120 kills |
| `npm install <package> in a new project` | 1 of 30 kills |
| `npm create vite` | 3 of 90 kills |
| `make, for a C program` | 2 of 90 kills |
<!--/-->

<!--stuck-->25<!--/--> more commands can fail until you clean up, <!--leftovers-->6<!--/--> get it right but leave extra files or end with an error, and <!--safe-->42<!--/--> were right every time.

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

The first line says whether you can just run it again. It knows many ways to write a command, such as `sudo`, `bash -c` or `npm i 2>&1 | tail`. When it only tested something similar, or does not know a part of the line, it says so.

It only looks things up. It never runs or deletes anything, and works offline.

## How it is tested

1. Run the command to the end three times, to know how long it takes and when it writes files.
2. Kill it 30 times, at up to 20 different moments: 20 times hard (SIGKILL), 10 times gently first (SIGTERM).
3. After each kill, run the same command again and check the result: every file, or every row.
4. If it is wrong, run the cleanup and check again. The cleanups worked <!--cleanups-->3,826 of 3,826<!--/--> times.

Most commands were tested twice, once on our computer and once on GitHub's. Of <!--both-->83<!--/--> commands tested on both, <!--same-->78<!--/--> got the same verdict. In a later review, also by AI, we tested <!--review-->83<!--/--> of them again, and <!--again-->80<!--/--> got the same verdict as before. The others differ because a bad moment is rare there: it came up in one run and not in another. <!--once-->20<!--/--> commands were tested in one place only.

## Know before you rely on it

- Half of the kills were aimed at the time when files are written. The numbers show what can happen, not how often it happens in daily life.
- Everything ran on Linux, with small examples and full download caches.
- "Safe" means that nothing went wrong in these tries.
- Killing is not the only way to stop a command. Ctrl-C can leave something else behind. We only tested that for `CREATE INDEX CONCURRENTLY`.
- Some cleanups delete or overwrite something. The warning above them says what. Read it first, also when an AI agent wants to run it.
- Two older cleanups failed once each: `pipx install --force`, and the one for `apt-get install` when we did not wait for the program that apt had started. Both have a new cleanup that worked every time.
- Made with AI (Claude), and no other person has reviewed it yet.

## Check it yourself

`python3 kill/run.py npm-install` runs one test. Use a computer you can throw away. The results of every single kill are in [`data/`](data): `first` from our computer, `second` from GitHub's, `third` from the review, and `fourth` from a last check, after we made the cleanups for git, `cp`, `tar`, `pipx` and `apt-get` safer. The number of cleanups that worked only counts the cleanups you see now.

## Works well with

Four tools for AI agents, for four different moments. Each works alone.

| Tool | When | What it does |
| --- | --- | --- |
| [homebound](https://github.com/NavjotSingh-ca/homebound) | before a command runs | It says no if the command would change files outside your project. |
| [Said OK](https://github.com/NavjotSingh-ca/said-ok) | after a command said OK | It knows which commands say OK when the job was not done, and what to check. |
| [Real Limits](https://github.com/NavjotSingh-ca/real-limits) | while you design or debug | It knows the sizes and times at which 112 programs really stop. |

In Claude Code you get them from the same list:

```
claude plugin install homebound@halfway
claude plugin install said-ok@halfway
claude plugin install real-limits@halfway
```

## Related

[CLI Agent Spec](https://github.com/cli-agent-spec/cli-agent-spec.github.io) is for people who build command line tools. [doover](https://github.com/CaydenChik/doover) can undo commands that an agent ran.

## License

Code: [MIT](LICENSE). Data: [CC0](data/LICENSE), free to use for anything. Fonts on the website: SIL Open Font License.
