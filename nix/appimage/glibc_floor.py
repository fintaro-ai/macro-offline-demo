#!/usr/bin/env python3
"""Check an AppImage or extracted AppDir against its oldest host's glibc."""

import argparse
import struct
import sys
from pathlib import Path

FLOOR = (2, 39)
PREFIX = "GLIBC_"
ABI_PREFIX = "GLIBC_ABI_"

PT_DYNAMIC = 2
DT_NULL = 0
DT_VERNEED = 0x6FFFFFFE
SHT_DYNSYM = 11
SHT_GNU_VERDEF = 0x6FFFFFFD
SHT_GNU_VERNEED = 0x6FFFFFFE
SHT_GNU_VERSYM = 0x6FFFFFFF


def parse_version(text):
    return tuple(int(part) for part in text.split("."))


def is_elf(path):
    if path.is_symlink() or not path.is_file():
        return False
    with path.open("rb") as stream:
        return stream.read(4) == b"\x7fELF"


def elf_files(root):
    root = Path(root)
    if is_elf(root):
        return [root]
    return [path for path in sorted(root.rglob("*")) if is_elf(path)]


class Elf:
    """Read version requirements and definitions from little-endian ELF64."""

    def __init__(self, path):
        self.path = Path(path)
        self.data = self.path.read_bytes()
        if self.data[:6] != b"\x7fELF\x02\x01":
            raise ValueError(f"expected little-endian ELF64: {path}")
        shoff, = struct.unpack_from("<Q", self.data, 0x28)
        shentsize, shnum = struct.unpack_from("<HH", self.data, 0x3A)
        self.sections = []
        for index in range(shnum):
            offset = shoff + index * shentsize
            _, kind, _, _, start, size, link, _, _, entsize = struct.unpack_from(
                "<IIQQQQIIQQ", self.data, offset
            )
            self.sections.append((kind, start, size, link, entsize))

    def section(self, kind):
        return next((section for section in self.sections if section[0] == kind), None)

    def string(self, strtab, offset):
        start = strtab[1] + offset
        end = self.data.index(b"\0", start)
        return self.data[start:end].decode()

    def needs(self):
        """Yield the name and symbol table index of each version requirement."""
        section = self.section(SHT_GNU_VERNEED)
        if section is None:
            self.check_dynamic_version_table()
            return
        strtab = self.sections[section[3]]
        entry = section[1]
        while True:
            _, count, _, aux, next_entry = struct.unpack_from("<HHIII", self.data, entry)
            cursor = entry + aux
            for _ in range(count):
                _, _, other, name, next_aux = struct.unpack_from(
                    "<IHHII", self.data, cursor
                )
                yield self.string(strtab, name), other
                cursor += next_aux
            if not next_entry:
                break
            entry += next_entry

    def check_dynamic_version_table(self):
        # The dynamic loader uses program headers and can see requirements
        # even when a stripped ELF omits its version requirement section.
        phoff, = struct.unpack_from("<Q", self.data, 0x20)
        phentsize, phnum = struct.unpack_from("<HH", self.data, 0x36)
        for index in range(phnum):
            header = phoff + index * phentsize
            kind, _, start, _, _, size = struct.unpack_from(
                "<IIQQQQ", self.data, header
            )
            if kind != PT_DYNAMIC:
                continue
            for offset in range(start, start + size, 16):
                tag, _ = struct.unpack_from("<qQ", self.data, offset)
                if tag == DT_NULL:
                    break
                if tag == DT_VERNEED:
                    raise ValueError(f"{self.path}: cannot read dynamic version requirements")

    def definitions(self):
        """Yield the versions supplied by this library."""
        section = self.section(SHT_GNU_VERDEF)
        if section is None:
            return
        strtab = self.sections[section[3]]
        entry = section[1]
        while True:
            _, _, _, _, _, aux, next_entry = struct.unpack_from(
                "<HHHHIII", self.data, entry
            )
            name, _ = struct.unpack_from("<II", self.data, entry + aux)
            yield self.string(strtab, name)
            if not next_entry:
                break
            entry += next_entry

    def symbols_with_version(self, version):
        dynsym = self.section(SHT_DYNSYM)
        versym = self.section(SHT_GNU_VERSYM)
        strtab = self.sections[dynsym[3]]
        for index in range(versym[2] // 2):
            value, = struct.unpack_from("<H", self.data, versym[1] + index * 2)
            if value & 0x7FFF == version:
                name, = struct.unpack_from("<I", self.data, dynsym[1] + index * dynsym[4])
                yield self.string(strtab, name)


def check(root, floor=FLOOR, prefix=PREFIX, abi_versions=frozenset()):
    files = elf_files(root)
    failures = []
    for path in files:
        elf = Elf(path)
        for name, other in elf.needs():
            if name.startswith(ABI_PREFIX):
                if name not in abi_versions:
                    failures.append(f"{path}: requires unavailable ABI {name}")
                continue
            if name.startswith(prefix):
                try:
                    version = parse_version(name[len(prefix):])
                except ValueError:
                    continue  # e.g. GLIBC_PRIVATE
                if version > floor:
                    symbols = ", ".join(sorted(elf.symbols_with_version(other)))
                    failures.append(f"{path}: requires {name} ({symbols})")
    return files, failures


def main(argv):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("command", choices=("check",))
    parser.add_argument("path", help="AppImage file or extracted AppDir")
    parser.add_argument("--max", default=".".join(map(str, FLOOR)))
    parser.add_argument("--baseline-libc", required=True, type=Path)
    args = parser.parse_args(argv)
    available = frozenset(Elf(args.baseline_libc).definitions())
    floor = parse_version(args.max)
    if PREFIX + args.max not in available:
        parser.error(f"baseline libc does not define {PREFIX}{args.max}")
    files, failures = check(args.path, floor, abi_versions=available)
    if not files:
        print(f"No ELF files found in {args.path}", file=sys.stderr)
        return 1
    if failures:
        print("\n".join(failures), file=sys.stderr)
        return 1
    print(f"glibc floor ok: {len(files)} ELF files match glibc {args.max} capabilities")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
