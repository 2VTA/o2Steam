"""Builds the o2steam Store list: catalog.json plus one zip per plugin in catalog/.

The Store page (src/typescript/frontend/settings/store) reads catalog.json from the main branch, so a
plugin shows up as soon as these files are pushed. Run it after building the plugins, whenever a
plugin's version changes.

Each zip holds <plugin name>/plugin.json and <plugin name>/.millennium/Dist/*, because the installer
unpacks it straight into millennium/plugins.
"""

import json
import pathlib
import zipfile

ROOT = pathlib.Path(__file__).resolve().parent.parent
PLUGINS = ROOT / "o2-extras" / "plugins"
# themes: o2-retro ships with o2steam, the ones in store-themes are only offered here (nobody gets them unless they install them)
THEME_DIRS = [ROOT / "o2-extras" / "themes", ROOT / "o2-extras" / "store-themes"]
OUT = ROOT / "catalog"
BASE_URL = "https://raw.githubusercontent.com/2VTA/o2Steam/main/catalog/"
# shown instead of plugin.json's text where that one is out of date
DESCRIPTIONS = {
    "o2-achievement-plus": "A big sparkling award on games you finished at 100%, ribbons for friends who "
    "finished them, friends chart and challenges. Reads Steam's own data, nothing is sent anywhere.",
}


def main() -> None:
    OUT.mkdir(exist_ok=True)
    for old in OUT.glob("*.zip"):
        old.unlink()

    plugins = []
    for folder in sorted(p for p in PLUGINS.iterdir() if p.is_dir()):
        meta = json.loads((folder / "plugin.json").read_text(encoding="utf-8"))
        name, version = meta["name"], meta["version"]
        dist = folder / ".millennium" / "Dist"
        if not (dist / "index.js").is_file():
            raise SystemExit(f"{name} is not built (.millennium/Dist/index.js is missing)")

        target = OUT / f"{name}-{version}.zip"
        with zipfile.ZipFile(target, "w", zipfile.ZIP_DEFLATED) as archive:
            for file in [folder / "plugin.json", *sorted(f for f in dist.iterdir() if f.is_file())]:
                archive.write(file, f"{name}/{file.relative_to(folder).as_posix()}")

        plugins.append(
            {
                "pluginName": name,
                "name": meta["common_name"],
                "description": DESCRIPTIONS.get(name, meta["description"]),
                "author": "o2steam",
                "version": version,
                "downloadUrl": BASE_URL + target.name,
                "size": target.stat().st_size,
            }
        )
        print(target.name, target.stat().st_size)

    themes = []
    for base in THEME_DIRS:
        for folder in sorted(p for p in base.iterdir() if p.is_dir()):
            skin = json.loads((folder / "skin.json").read_text(encoding="utf-8"))
            version = skin["version"]
            target = OUT / f"{folder.name}-{version}.zip"
            with zipfile.ZipFile(target, "w", zipfile.ZIP_DEFLATED) as archive:
                for file in sorted(f for f in folder.rglob("*") if f.is_file()):
                    archive.write(file, f"{folder.name}/{file.relative_to(folder).as_posix()}")
            themes.append(
                {
                    "name": skin["name"],
                    "description": skin["description"],
                    "author": "MapleAtMorning, with o2steam changes" if folder.name == "OldSteam-Theme" else "o2steam",
                    "owner": skin["github"]["owner"],
                    "repo": skin["github"]["repo_name"],
                    "version": version,
                    "downloadUrl": BASE_URL + target.name,
                    "size": target.stat().st_size,
                }
            )
            print(target.name, target.stat().st_size)

    text = json.dumps({"plugins": plugins, "themes": themes}, indent=2) + "\n"
    (ROOT / "catalog.json").write_text(text, encoding="utf-8", newline="\n")
    print(f"catalog.json: {len(plugins)} plugins, {len(themes)} themes")


if __name__ == "__main__":
    main()
