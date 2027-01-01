#!/usr/bin/env python3
"""Rebuild the data files that the day view, search and My Progress use.

Run from the repository root after any weekly plan page changes:

    python3 tools/build_site_data.py
    python3 tools/build_site_data.py --unit4 path/to/short-plans.json

Writes:
  assets/js/search.js   one search entry per week + day + subject
  assets/js/units.js    new unit lessons (slides, books, videos) per week and day
                        (only when --unit4 is given)
  assets/js/data.js     refreshes the My Progress titles for Math, which came
                        from the July pacing and no longer match the plans
"""
import argparse
import html
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu"]
UNIT4_FIRST_WEEK = 16


def text(fragment):
    return " ".join(html.unescape(re.sub(r"<[^>]+>", " ", fragment)).split())


def rows(page):
    for tr in re.findall(r"<tr>(.*?)</tr>", page, re.S):
        cells = re.findall(r"<td([^>]*)>(.*?)</td>", tr, re.S)
        if len(cells) > 1:
            yield text(cells[0][1]), cells[1:]


def subject_of(label):
    """Same rules as subjectOf() in app.js. Keep the two in step."""
    up = label.upper()
    if up.startswith("LITERACY: VOCABULARY"):
        return "Vocabulary & Spelling"
    if up.startswith("LITERACY: READING"):
        return "Reading"
    if up.startswith("LITERACY: WRITING"):
        return "Writing / Grammar"
    if up.startswith("MATH"):
        return "Math"
    if up.startswith(("SCIENCE", "ACTIVITIES/TASKS", "ASSESSMENT")):
        return "Explore"
    if up.startswith("MORNING MEETING"):
        return "Morning Meeting"
    if up.startswith("THIS WEEK"):
        return "Notes"
    return None


def read_js_list(source, name):
    start = source.index("window.%s=" % name) + len("window.%s=" % name)
    value, length = json.JSONDecoder().raw_decode(source[start:])
    return value, start, start + length


def dump(value):
    # "</" would end a script tag if this data were ever inlined.
    return json.dumps(value, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")


def build_unit4(path):
    plans = json.loads(Path(path).read_text(encoding="utf-8"))
    out = {}
    for n in range(1, 7):
        week = {}
        for strand in ("explore", "writing"):
            for item in plans["W%d" % n][strand]:
                links = []
                if item.get("slides"):
                    links.append(["Slides", item["slides"]])
                if item.get("pdf"):
                    links.append(["Book pages", item["pdf"]])
                if item.get("pdf_low"):
                    links.append(["Book pages: Low", item["pdf_low"]])
                if item.get("pdf_high"):
                    links.append(["Book pages: High", item["pdf_high"]])
                videos = [v.strip() for v in (item.get("video") or "").split("|") if v.strip()]
                for i, url in enumerate(videos, 1):
                    links.append(["Video" if len(videos) == 1 else "Video %d" % i, url])
                if item.get("padlet"):
                    links.append(["Padlet", item["padlet"]])
                week.setdefault(item["day"][:3], {}).setdefault(strand, []).append({
                    "title": item["title"],
                    "goal": item.get("objective") or "",
                    "plan": item["paragraph"],
                    "pages": item.get("book_pages") or "",
                    "links": links,
                })
        out[UNIT4_FIRST_WEEK + n - 1] = week
    return out


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--unit4", help="short-plans.json from the Unit 4 build")
    args = parser.parse_args()

    units_path = ROOT / "assets/js/units.js"
    if args.unit4:
        units = build_unit4(args.unit4)
        units_path.write_text("window.UNIT_LESSONS=" + dump(units) + ";\n", encoding="utf-8")
    units, _, _ = read_js_list(units_path.read_text(encoding="utf-8"), "UNIT_LESSONS")

    data_path = ROOT / "assets/js/data.js"
    data = data_path.read_text(encoding="utf-8")
    old_index, _, _ = read_js_list(data, "SEARCH_INDEX")
    search, math_titles = [], {}

    for page_path in sorted((ROOT / "weeks").glob("week-*.html")):
        week = int(page_path.stem[-2:])
        found = {}
        for label, cells in rows(page_path.read_text(encoding="utf-8")):
            subject = subject_of(label)
            if not subject:
                continue
            by_day = len(cells) == 5
            for i, (_, cell) in enumerate(cells):
                day = DAYS[i] if by_day else ""
                body = text(cell)
                if body and body != "No notes for this day.":
                    found.setdefault((day, subject), []).append(body)
            if label.upper().startswith("MATH ACTIVITIES") and not by_day:
                names = re.findall(r"\d\. (.*?)(?= \d+\.[A-Z]| ▶|$)", text(cells[0][1]))
                math_titles[week] = ", ".join(names)
        for day, strands in units.get(str(week), {}).items():
            for strand, lessons in strands.items():
                subject = "Explore" if strand == "explore" else "Writing / Grammar"
                new = [" ".join([x["title"], x["goal"], x["plan"]]) for x in lessons]
                found[(day, subject)] = new + found.get((day, subject), [])
        for (day, subject), parts in found.items():
            search.append({"w": week, "d": day, "s": subject, "x": " ".join(parts)})

    for entry in old_index:
        if not entry["url"].startswith("weeks/"):
            search.append({"t": entry["title"], "u": entry["url"], "x": entry["text"]})
    (ROOT / "assets/js/search.js").write_text(
        "window.SEARCH=" + dump(search) + ";\n", encoding="utf-8")

    lessons, start, end = read_js_list(data, "LESSONS")
    for lesson in lessons:
        if lesson["s"] == "Math":
            names = math_titles.get(lesson["w"])
            lesson["t"] = "Math (%s)%s" % (lesson["d"], " — this week: " + names if names else "")
    data = data[:start] + json.dumps(lessons) + data[end:]
    # Week pages are searched through search.js, so data.js keeps only the other pages.
    others = [e for e in old_index if not e["url"].startswith("weeks/")]
    _, start, end = read_js_list(data, "SEARCH_INDEX")
    data_path.write_text(data[:start] + json.dumps(others) + data[end:], encoding="utf-8")
    print("%d search entries, %d weeks with math titles" % (len(search), len(math_titles)))


if __name__ == "__main__":
    main()
