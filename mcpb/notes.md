**Safer cleanups.** The cleanups for `git checkout`, `merge`, `pull`, `rebase`, `cherry-pick` and `stash pop` no longer throw away work that is not committed: it goes into a stash. The ones for `cp`, `tar --skip-old-files` and `git submodule` delete less. Every cleanup that deletes or overwrites something now says so above the command.

**Nothing to paste by accident.** Words between the commands now stand behind a `#`. Before, a few cleanups had plain words in the same line as `rm`.

**Fixed: "safe" for commands that were not tested in that form.** For example `wget -nc`, `cp -u`, `unzip -u`, `curl -X POST -o`, `pip install --target` and `npm ci && ./deploy.sh`. The answer is now "not tested", or the right warning.

**New: a warning for lines that delete what they need,** such as `tar -czf a.tgz x && rm -rf x`. If the first try got to the `rm`, a second try packs what is left of `x` over the good copy.

**Fixed: wrong matches,** such as `make-release.sh` for `make`, `git checkout file.txt` for a branch, and `rm -rf app/node_modules && npm install` for a clean start.

17 commands were killed and checked again with the new cleanups. All 104 got the same verdict as before.
