"""Prepare a dedicated Titans player without rewriting the WebGL project."""
import argparse
import hashlib
import shutil
from pathlib import Path

root = Path(__file__).resolve().parents[2]
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("target", type=Path, help="new, empty directory outside the repository")
parser.add_argument("--asset-source", type=Path, action="append", default=[],
                    help="other local checkout to resolve missing LFS content, verified by SHA-256")
args = parser.parse_args()
dest = args.target.resolve()
if dest == root or root in dest.parents or (dest.exists() and any(dest.iterdir())):
    parser.error("Use a new staging directory outside the checkout")


def select(path):
    name = path.name.removesuffix(".meta")
    if path.suffix == ".meta" and path.with_suffix("").is_dir():
        return True
    if name.startswith("Titan") and Path(name).suffix not in {".cs", ".shader", ".cginc"}:
        return False
    return name.endswith((".cs", ".cginc")) or name.startswith(
        ("Titan", "Steel35", "BorealSteel", "LiberationSans.ttf", "WardenMobile"))


def source(path, rel):
    if path.stat().st_size >= 200 or not path.read_bytes().startswith(b"version https://git-lfs"):
        return path
    sha = path.read_text().split("sha256:")[1].split()[0]
    for base in args.asset_source:
        file = base / rel
        if file.is_file() and hashlib.sha256(file.read_bytes()).hexdigest() == sha:
            return file
    raise SystemExit("Missing Git LFS content. Run git lfs pull --include=" + rel.as_posix())


plan = {}
for path in (root / "Assets").rglob("*"):
    if path.is_file() and select(path):
        rel = path.relative_to(root)
        plan[rel] = source(path, rel)
for folder in ("ProjectSettings", "Packages"):
    shutil.copytree(root / folder, dest / folder)
for rel, src in plan.items():
    (dest / rel).parent.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(src, dest / rel)
print("Titans player staged", len(plan), "files in Assets")
