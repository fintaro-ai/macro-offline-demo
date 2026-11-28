#!/usr/bin/env python3
"""Keep the AppImage runnable on hosts with an older glibc than the build's.

The bundle ships every library except libc, so each ELF file asks the host
libc for the symbol versions it was linked against. Nixpkgs links against a
brand-new glibc, which makes the loader refuse to start on older hosts
("version `GLIBC_2.43' not found").

  check  fail if any ELF file requires a GLIBC_x.y version above the floor.
  fix    drop the version requirement of the few symbols above the floor:
         the reference becomes unversioned, so the loader binds it to the
         host's default version, or to the bundled shim when the host libc
         lacks the function altogether. Only symbols listed in KNOWN_SYMBOLS
         are rewritten; anything else is an error to review by hand.
"""

import argparse
import stat
import struct
import subprocess
import sys
import tempfile
from collections import Counter
from pathlib import Path

FLOOR = (2, 39)
PREFIX = "GLIBC_"
SHIM_SONAME = "libmacro-glibc-compat.so"

# Functions that exist in every glibc >= 2.2.5 under an older default version.
# Binding them unversioned only changes errno/exception details on old hosts.
OLD_VERSION_EXISTS = {
    "acosf", "acoshf", "asinf", "atan2f", "atanhf", "coshf", "log10f",
    "remainder", "sinhf", "sqrtf",
}
# Functions that older glibc lacks; libmacro-glibc-compat.so (glibc_compat.c)
# provides them. A host libc that has them wins, the shim is only a fallback.
SHIMMED = {
    "free_sized", "free_aligned_sized", "__memset_explicit_chk",
    "__inet_pton_chk",
}
# These have older versions with different return values. Rename the imports
# so the loader cannot bind them to the legacy libc functions.
TERMIOS_REDIRECTS = {
    "cfgetispeed": "macro_cfgetispeed",
    "cfgetospeed": "macro_cfgetospeed",
}
KNOWN_SYMBOLS = OLD_VERSION_EXISTS | SHIMMED | TERMIOS_REDIRECTS.keys()

SHT_DYNSYM = 11
SHT_GNU_VERNEED = 0x6FFFFFFE
SHT_GNU_VERSYM = 0x6FFFFFFF
VER_NDX_GLOBAL = 1


def parse_version(text):
    return tuple(int(part) for part in text.split("."))


def is_elf(path):
    if path.is_symlink() or not path.is_file():
        return False
    with path.open("rb") as stream:
        return stream.read(5) == b"\x7fELF\x02"


def elf_files(root):
    return [path for path in sorted(Path(root).rglob("*")) if is_elf(path)]


class Elf:
    """Just enough of ELF64 little endian to read and edit symbol versions."""

    def __init__(self, path):
        self.path = Path(path)
        self.data = bytearray(self.path.read_bytes())
        if self.data[5] != 1:
            raise ValueError(f"big endian ELF is not supported: {path}")
        shoff, = struct.unpack_from("<Q", self.data, 0x28)
        shentsize, shnum = struct.unpack_from("<HH", self.data, 0x3A)
        self.sections = []
        for index in range(shnum):
            (_, kind, _, _, offset, size, link, _, _, entsize) = struct.unpack_from(
                "<IIQQQQIIQQ", self.data, shoff + index * shentsize
            )
            self.sections.append((kind, offset, size, link, entsize))

    def section(self, kind):
        for entry in self.sections:
            if entry[0] == kind:
                return entry
        return None

    def string(self, strtab, offset):
        start = strtab[1] + offset
        end = self.data.index(b"\0", start)
        return self.data[start:end].decode()

    def needs(self):
        """Yield (aux file offset, version name, version index) per requirement."""
        verneed = self.section(SHT_GNU_VERNEED)
        if verneed is None:
            return
        strtab = self.sections[verneed[3]]
        entry = verneed[1]
        while True:
            _, count, _, aux, next_entry = struct.unpack_from("<HHIII", self.data, entry)
            cursor = entry + aux
            for _ in range(count):
                _, flags, other, name, next_aux = struct.unpack_from(
                    "<IHHII", self.data, cursor
                )
                yield cursor, self.string(strtab, name), other
                cursor += next_aux
            if not next_entry:
                break
            entry += next_entry

    def too_new(self, floor, prefix=PREFIX):
        found = []
        for cursor, name, other in self.needs():
            if name.startswith(prefix):
                try:
                    version = parse_version(name[len(prefix):])
                except ValueError:
                    continue  # e.g. GLIBC_PRIVATE
                if version > floor:
                    found.append((cursor, name, other))
        return found

    def symbols_with_version(self, other=None):
        dynsym = self.section(SHT_DYNSYM)
        versym = self.section(SHT_GNU_VERSYM)
        strtab = self.sections[dynsym[3]]
        result = []
        for index in range(versym[2] // 2):
            at = versym[1] + index * 2
            value, = struct.unpack_from("<H", self.data, at)
            if other is None or value & 0x7FFF == other:
                name_offset, = struct.unpack_from(
                    "<I", self.data, dynsym[1] + index * dynsym[4]
                )
                result.append((at, self.string(strtab, name_offset)))
        return result

    def safe_version_name(self, floor, prefix=PREFIX):
        """The oldest version this file already requires, if any is allowed."""
        candidates = []
        for _, name, _ in self.needs():
            if name.startswith(prefix):
                try:
                    version = parse_version(name[len(prefix):])
                except ValueError:
                    continue
                if version <= floor:
                    candidates.append((version, name))
        return min(candidates)[1] if candidates else None


def elf_hash(name):
    value = 0
    for char in name.encode():
        value = ((value << 4) + char) & 0xFFFFFFFF
        high = value & 0xF0000000
        if high:
            value ^= high >> 24
        value &= ~high & 0xFFFFFFFF
    return value


def check(root, floor=FLOOR, prefix=PREFIX):
    failures = []
    files = elf_files(root)
    for path in files:
        for _, name, other in Elf(path).too_new(floor, prefix):
            elf = Elf(path)
            symbols = ", ".join(sorted(s for _, s in elf.symbols_with_version(other)))
            failures.append(f"{path}: requires {name} ({symbols})")
    return files, failures


def fix(root, floor=FLOOR, prefix=PREFIX, known=KNOWN_SYMBOLS):
    """Return the patched files. Raises on any symbol that is not understood."""
    patched = []
    for path in elf_files(root):
        elf = Elf(path)
        bad = elf.too_new(floor, prefix)
        if not bad:
            continue
        redirects = Counter()
        # Every unknown symbol must be reviewed before it ships.
        for _, name, other in bad:
            symbols = [symbol for _, symbol in elf.symbols_with_version(other)]
            unknown = sorted(set(symbols) - known)
            if unknown:
                raise RuntimeError(
                    f"{path}: {name} requires {', '.join(unknown)}; add them to "
                    "glibc_floor.py (and the shim if the old glibc lacks them)"
                )
            for symbol in symbols:
                if symbol not in TERMIOS_REDIRECTS:
                    continue
                if name != "GLIBC_2.42":
                    raise RuntimeError(f"{path}: unsupported termios ABI {symbol}@{name}")
                redirects[symbol] += 1
        if redirects:
            counts = Counter(name for _, name in elf.symbols_with_version())
            for symbol, count in redirects.items():
                if counts[symbol] != count:
                    raise RuntimeError(
                        f"{path}: {symbol} also has imports outside the new glibc ABI"
                    )
        for cursor, name, other in bad:
            for at, _ in elf.symbols_with_version(other):
                struct.pack_into("<H", elf.data, at, VER_NDX_GLOBAL)
            # The loader checks every listed version; point the entry at one
            # the old glibc has. Unused version indexes are harmless.
            replacement = elf.safe_version_name(floor, prefix)
            if replacement is None:
                raise RuntimeError(f"{path}: no old {prefix}* version to reuse")
            verneed = elf.section(SHT_GNU_VERNEED)
            strtab = elf.sections[verneed[3]]
            offset = bytes(elf.data).find(
                b"\0" + replacement.encode() + b"\0", strtab[1], strtab[1] + strtab[2]
            )
            if offset < 0:
                raise RuntimeError(f"{path}: {replacement} not in the string table")
            struct.pack_into("<I", elf.data, cursor, elf_hash(replacement))
            struct.pack_into("<I", elf.data, cursor + 8, offset + 1 - strtab[1])
        if redirects:
            # Keep the ELF valid for a retry if either patchelf operation fails.
            with tempfile.TemporaryDirectory(dir=path.parent) as directory:
                staged = Path(directory) / "patched.elf"
                staged.write_bytes(elf.data)
                staged.chmod(stat.S_IMODE(path.stat().st_mode))
                names = staged.with_name("symbol-map")
                names.write_text("".join(
                    f"{symbol} {TERMIOS_REDIRECTS[symbol]}\n"
                    for symbol in sorted(redirects)
                ))
                subprocess.check_call(
                    ["patchelf", "--rename-dynamic-symbols", str(names), str(staged)]
                )
                add_shim_dependency(staged)
                staged.replace(path)
        else:
            path.write_bytes(elf.data)
        patched.append(path)
    return patched


def add_shim_dependency(path, soname=SHIM_SONAME):
    needed = subprocess.check_output(
        ["patchelf", "--print-needed", str(path)], text=True
    ).split()
    if soname not in needed:
        subprocess.check_call(["patchelf", "--add-needed", soname, str(path)])


def main(argv):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("command", choices=("check", "fix"))
    parser.add_argument("appdir")
    parser.add_argument("--max", default=".".join(map(str, FLOOR)))
    args = parser.parse_args(argv)
    floor = parse_version(args.max)
    if args.command == "fix":
        patched = fix(args.appdir, floor)
        for path in patched:
            add_shim_dependency(path)
            print(f"lowered glibc requirement: {path}")
        return 0
    files, failures = check(args.appdir, floor)
    if failures:
        print(f"ELF files requiring glibc newer than {args.max}:", file=sys.stderr)
        print("\n".join(failures), file=sys.stderr)
        return 1
    print(f"glibc floor ok: {len(files)} ELF files require at most glibc {args.max}")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
