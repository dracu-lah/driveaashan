"""Takes the Malayalam (MAL) language rules out of the Malayalam font.

Run after the font is subset again: python3 tools/fonts/drop-mal.py

In Baloo Chettan 2 they leave out the feature that makes conjuncts, so a page
marked lang="ml" showed them apart. Without them the font's default rules apply.
"""

from pathlib import Path

from fontTools.ttLib import TTFont

path = Path(__file__).parents[2] / "public/fonts/baloo-malayalam.woff2"
font = TTFont(path, recalcTimestamp=False)
for script in font["GSUB"].table.ScriptList.ScriptRecord:
    rules = script.Script
    rules.LangSysRecord = [record for record in rules.LangSysRecord if record.LangSysTag != "MAL "]
    rules.LangSysCount = len(rules.LangSysRecord)
font.save(path)
