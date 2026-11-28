"""Exercise termios symbol redirection in a real ELF consumer."""

import subprocess
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from glibc_floor import check, fix


class TermiosCompatTest(unittest.TestCase):
    def test_reads_numeric_baud_rates_from_patched_library(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            appdir = root / "app"
            appdir.mkdir()
            (root / "fixture.c").write_text(
                "int old_fn(void) { return 0; }\n"
                "unsigned cfgetispeed(const void *t) { return 1; }\n"
                "unsigned cfgetospeed(const void *t) { return 2; }\n"
            )
            (root / "versions").write_text(
                "GLIBC_2.2.5 { global: old_fn; local: *; };\n"
                "GLIBC_2.42 { global: cfgetispeed; cfgetospeed; } GLIBC_2.2.5;\n"
            )
            subprocess.check_call([
                "cc", "-shared", "-fPIC", "-Wl,--version-script=versions",
                "-o", "libfixture.so", "fixture.c",
            ], cwd=root)
            (root / "consumer.c").write_text(
                "#include <termios.h>\n"
                "extern int old_fn(void);\n"
                "int verify(void) {\n"
                "  struct termios tty = {.c_cflag = (0010002u << 16) | 0000015u,\n"
                "                         .c_ispeed = 115200, .c_ospeed = 9600};\n"
                "  return old_fn() || cfgetispeed(&tty) != 115200 || "
                "cfgetospeed(&tty) != 9600;\n"
                "}\n"
            )
            consumer = appdir / "libconsumer.so"
            subprocess.check_call([
                "cc", "-shared", "-fPIC", "-o", consumer, "consumer.c", "-L.",
                "-lfixture",
            ], cwd=root)

            original = consumer.read_bytes()
            with patch("glibc_floor.subprocess.check_call",
                       side_effect=subprocess.CalledProcessError(1, "patchelf")):
                with self.assertRaises(subprocess.CalledProcessError):
                    fix(appdir)
            self.assertEqual(consumer.read_bytes(), original)
            self.assertEqual(fix(appdir), [consumer])
            self.assertEqual(check(appdir)[1], [])
            # Provide only the old fixture version at runtime, leaving the
            # termios lookup to the real host libc or the compatibility shim.
            (root / "fixture.c").write_text("int old_fn(void) { return 0; }\n")
            (root / "versions").write_text("GLIBC_2.2.5 { global: old_fn; };\n")
            subprocess.check_call([
                "cc", "-shared", "-fPIC", "-Wl,--version-script=versions",
                "-o", "libfixture.so", "fixture.c",
            ], cwd=root)
            compat = Path(__file__).with_name("glibc_compat.c")
            subprocess.check_call([
                "cc", "-shared", "-fPIC", "-Wl,-soname,libmacro-glibc-compat.so",
                "-o", "libmacro-glibc-compat.so", compat,
            ], cwd=root)
            (root / "main.c").write_text(
                "#include <dlfcn.h>\n#include <stdio.h>\n"
                "int main(void) {\n"
                '  void *lib = dlopen("app/libconsumer.so", RTLD_NOW);\n'
                "  if (!lib) { puts(dlerror()); return 1; }\n"
                '  int (*verify)(void) = dlsym(lib, "verify");\n'
                "  return verify ? verify() : 2;\n"
                "}\n"
            )
            subprocess.check_call(["cc", "-o", "verify", "main.c", "-ldl"], cwd=root)
            subprocess.check_call(
                ["./verify"], cwd=root, env={"LD_LIBRARY_PATH": str(root)}
            )
