"""Real-ELF fixtures for the glibc floor check; uses a fake version prefix."""

import struct
import subprocess
import tempfile
import unittest
from pathlib import Path

import glibc_floor
from glibc_floor import Elf, check, parse_version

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

    def test_check_rejects_unknown_glibc_abi_tag(self):
        (self.root / "fake.map").write_text(
            "GLIBC_ABI_GNU2_TLS { global: old_fn; };\n"
        )
        self.cc(["-shared", "-fPIC", f"-Wl,--version-script={self.root}/fake.map",
                 "-Wl,-soname,libfake.so.1", "-o", str(self.root / "libfake.so.1"),
                 str(self.root / "fake.c")])
        self.user("libtagged", ["old_fn"])
        _, failures = check(self.appdir)
        self.assertEqual(len(failures), 1)
        self.assertIn("GLIBC_ABI_GNU2_TLS", failures[0])

        available = frozenset(Elf(self.root / "libfake.so.1").definitions())
        self.assertEqual(check(self.appdir, abi_versions=available)[1], [])

    def test_shipped_defaults(self):
        self.assertEqual(glibc_floor.FLOOR, (2, 39))
        self.assertEqual(parse_version("2.2.5"), (2, 2, 5))

    def test_check_rejects_hidden_version_requirements(self):
        lib = self.user("libstripped", ["new_fn"])
        data = bytearray(lib.read_bytes())
        struct.pack_into("<Q", data, 0x28, 0)
        struct.pack_into("<HH", data, 0x3C, 0, 0)
        lib.write_bytes(data)
        with self.assertRaisesRegex(ValueError, "version requirements"):
            check(self.appdir, FLOOR, PREFIX)


if __name__ == "__main__":
    unittest.main()
