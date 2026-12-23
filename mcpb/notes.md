**Fixed: some answers said "safe" when it was not.** `npm install --no-audit`, `mysql db < file.sql`, `cp -R` and others written in a slightly different way now get the right answer.

**Corrected: `pg_restore`.** It said that a second try repairs the result. It does not: with several tables, most second tries failed and some rows were there twice.

**11 new commands**, such as `git push`, `git cherry-pick`, `rm -rf`, `gradle build`, `alembic upgrade`, and `CREATE INDEX CONCURRENTLY` stopped with Ctrl-C.

**The first line says what to do:** run it again, run it again and clean up only if it fails, or clean up first.

83 commands were killed and checked again: 80 got the same verdict, and for the other 3 the bad moment is rare.
