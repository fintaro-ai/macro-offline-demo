"""MIT original. Test-only FD adapter, never a login or credential exporter."""
import os, sys
fd = int(sys.argv[1])
os.dup2(fd, 3, inheritable=True)
if fd != 3:
    os.close(fd)
os.execv(sys.argv[2], [sys.argv[2], '-test.run=^TestCLIFixtureProcess$', '--',
                       'vccli-fixture-process', *sys.argv[3:]])
