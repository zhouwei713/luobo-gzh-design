"""Regenerate the card catalog from wechat-crayon-interactions at 25a15451."""
import argparse
import json
from pathlib import Path
import sys


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("checkout", type=Path, help="Path to the upstream checkout")
    args = parser.parse_args()
    sys.path.insert(0, str(args.checkout.resolve() / "skills" / "wechat-crayon-interactions" / "scripts"))
    import press
    from catalog import EFFECTS, group, kind

    # Use plain text controls. The workbench supplies its own UI and icons.
    press.ICONS.update(ChevronLeft="‹", ChevronRight="›")
    groups = ["揭晓与展开", "画面切换", "滚动与图层", "长按手势", "动态展示", "流程与图表", "问答与选择", "彩蛋与组合"]
    author = "互动样张"
    metadata, art = [], {}
    for number, item in EFFECTS.items():
        metadata.append({
            "id": number, "name": item.name, "cue": item.cue,
            "summary": item.still.replace("梦飞AI的", ""),
            "group": groups[group(number)], "kind": kind(number),
        })
        if number in (1, 11):
            continue  # These two editable cards already have workbench implementations.
        live, printed, _ = press.core(number, "GZHCARD", None, author)
        art[number] = {"live": press.work(number, live, author), "print": printed}

    destination = Path(__file__).resolve().parents[1] / "src" / "features" / "interactions"
    destination.mkdir(parents=True, exist_ok=True)
    for name, data in (("catalog.json", metadata), ("artwork.json", art)):
        lines = ("[\n" + ",\n".join("  " + json.dumps(row, ensure_ascii=False) for row in data) + "\n]\n"
                 if isinstance(data, list) else
                 "{\n" + ",\n".join(f'  "{key}": {json.dumps(row, ensure_ascii=False)}' for key, row in data.items()) + "\n}\n")
        (destination / name).write_text(lines, encoding="utf-8", newline="\n")


if __name__ == "__main__":
    main()
