#!/usr/bin/env python3
import argparse
import contextlib
import hashlib
import importlib.util
import io
import json
from pathlib import Path, PurePosixPath
import shutil
import zipfile


def outside_source(source: Path, work: Path) -> None:
    try:
        work.relative_to(source)
    except ValueError:
        return
    raise SystemExit("BLAD: katalog roboczy musi byc poza repozytorium")


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--source", required=True)
    parser.add_argument("--work-dir", required=True)
    args = parser.parse_args()
    source = Path(args.source).resolve()
    work = Path(args.work_dir).resolve()
    outside_source(source, work)
    work.mkdir(parents=True, exist_ok=True)
    manifest_path = source / "src" / "arkadia_arkszept" / "manifest.json"
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    version = manifest["version"]
    builder_path = source / "scripts" / "make_release_zip.py"
    spec = importlib.util.spec_from_file_location("arkszept_release_builder", builder_path)
    builder = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(builder)
    archive = work / "arkszept-chromium.zip"
    unpacked = work / "unpacked"
    if archive.exists():
        archive.unlink()
    if unpacked.exists():
        shutil.rmtree(unpacked)
    with contextlib.redirect_stdout(io.StringIO()):
        builder.build(str(source / "src"), version, str(archive))
    with zipfile.ZipFile(archive, "r") as zf:
        for info in zf.infolist():
            name = PurePosixPath(info.filename)
            if name.is_absolute() or ".." in name.parts or not name.parts:
                raise SystemExit("BLAD: niebezpieczny wpis paczki")
            if ((info.external_attr >> 16) & 0o170000) == 0o120000:
                raise SystemExit("BLAD: dowiazanie w paczce")
            target = unpacked.joinpath(*name.parts)
            if info.is_dir():
                target.mkdir(parents=True, exist_ok=True)
            else:
                target.parent.mkdir(parents=True, exist_ok=True)
                target.write_bytes(zf.read(info))
    extension = unpacked / "arkadia_arkszept"
    packed_manifest = json.loads((extension / "manifest.json").read_text(encoding="utf-8"))
    if packed_manifest != manifest:
        raise SystemExit("BLAD: manifest paczki rozni sie od zrodla")
    result = {
        "version": version,
        "manifestVersion": packed_manifest["manifest_version"],
        "zipSha256": hashlib.sha256(archive.read_bytes()).hexdigest(),
        "zipBytes": archive.stat().st_size,
        "sourceArchive": str(archive),
        "extensionDir": str(extension),
    }
    print(json.dumps(result, sort_keys=True))


if __name__ == "__main__":
    main()
