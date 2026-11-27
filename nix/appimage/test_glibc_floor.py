"""Real-ELF fixtures for the glibc floor check; uses a fake version prefix."""

import subprocess
import tempfile
import unittest
from pathlib import Path

import glibc_floor
from glibc_floor import check, fix, parse_version

PREFIX = "FAKE_"
FLOOR = (1, 0)


class GlibcFloorTest(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        self.appdir = self.root / "app"
        (self.appdir / "usr/lib").mkdir(parents=True)
        # A "libc" with an old and a new symbol version.
        (self.root / "fake.map").write_text(
            "FAKE_1.0 { global: old_fn; local: *; };\n"
            "FAKE_2.0 { global: sqrtf; new_fn; } FAKE_1.0;\n"
        )
        (self.root / "fake.c").write_text(
            "int old_fn(void){return 1;}\nint new_fn(void){return 2;}\n"
            "int sqrtf(void){return 3;}\n"
        )
        self.cc(["-shared", "-fPIC", f"-Wl,--version-script={self.root}/fake.map",
                 "-Wl,-soname,libfake.so.1", "-o", str(self.root / "libfake.so.1"),
                 str(self.root / "fake.c")])

    def cc(self, args):
        subprocess.check_call(["cc", "-w", *args])

    def user(self, name, calls):
        source = self.root / f"{name}.c"
        extern = "".join(f"extern int {c}(void);" for c in calls)
        body = "+".join(f"{c}()" for c in calls)
        source.write_text(f"{extern}\nint use(void){{return {body};}}\n")
        target = self.appdir / "usr/lib" / f"{name}.so"
        self.cc(["-shared", "-fPIC", "-o", str(target), str(source),
                 f"-L{self.root}", "-l:libfake.so.1", "-Wl,--no-as-needed"])
        return target

    def test_check_reports_new_versions_and_symbols(self):
        self.user("libnew", ["new_fn", "old_fn"])
        self.user("libold", ["old_fn"])
        files, failures = check(self.appdir, FLOOR, PREFIX)
        self.assertEqual(len(files), 2)
        self.assertEqual(len(failures), 1)
        self.assertIn("libnew.so", failures[0])
        self.assertIn("FAKE_2.0", failures[0])
        self.assertIn("new_fn", failures[0])

    def test_fix_rejects_unknown_symbols(self):
        self.user("libnew", ["new_fn"])
        with self.assertRaisesRegex(RuntimeError, "new_fn"):
            fix(self.appdir, FLOOR, PREFIX, known={"sqrtf"})

    def test_fix_makes_check_pass_and_keeps_old_symbols_versioned(self):
        lib = self.user("libnew", ["sqrtf", "old_fn"])
        patched = fix(self.appdir, FLOOR, PREFIX, known={"sqrtf"})
        self.assertEqual(patched, [lib])
        self.assertEqual(check(self.appdir, FLOOR, PREFIX)[1], [])
        symbols = subprocess.check_output(["objdump", "-T", str(lib)], text=True)
        self.assertRegex(symbols, r"\*UND\*\s+0+\s+Base\s+sqrtf")
        self.assertRegex(symbols, r"\(FAKE_1\.0\)\s+old_fn")
        # Idempotent: a second run has nothing left to do.
        self.assertEqual(fix(self.appdir, FLOOR, PREFIX, known={"sqrtf"}), [])

    def test_patched_library_still_loads(self):
        lib = self.user("libnew", ["sqrtf", "old_fn"])
        fix(self.appdir, FLOOR, PREFIX, known={"sqrtf"})
        harness = self.root / "load.c"
        harness.write_text(
            '#include <dlfcn.h>\n#include <stdio.h>\n'
            'int main(int c, char **v){ void *h = dlopen(v[1], RTLD_NOW);'
            ' if(!h){puts(dlerror());return 1;}'
            ' int (*u)(void)=dlsym(h,"use"); return u()==4?0:2; }\n'
        )
        program = self.root / "load"
        self.cc([str(harness), "-ldl", "-o", str(program)])
        subprocess.check_call(
            [str(program), str(lib)], env={"LD_LIBRARY_PATH": str(self.root)}
        )

    def test_shipped_defaults(self):
        self.assertEqual(glibc_floor.FLOOR, (2, 39))
        self.assertEqual(parse_version("2.2.5"), (2, 2, 5))
        self.assertFalse(glibc_floor.OLD_VERSION_EXISTS & glibc_floor.SHIMMED)


if __name__ == "__main__":
    unittest.main()
