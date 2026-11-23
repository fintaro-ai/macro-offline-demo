# Source exporter

Exports are private until all checks and publication review pass. Keep the
explicit deploy file inventory and reasons current. Never let licensing names
bypass private path exclusions or the deploy inventory; require review before
excluding a recognized licensing input. Never log matched values,
scan reports, local denylist contents or source excerpts. Keep Git object reads
independent of worktree state. Do not add publishing operations to this tool.

## Checks

- `python3 -m unittest discover -s tooling/fintaro/export-source -p 'test_*.py'`
- `just check`
- Run a snapshot export with the private denylist; report only counts, paths and
  rule IDs, resolved commits, build commands and exit codes.
