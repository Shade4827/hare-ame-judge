#!/usr/bin/env python3
"""Fetch 2026 daily weather and warnings for the judgment app.

Sources:
  - JMA daily_s1 pages for Sapporo, Tokyo, Nagoya, and Fukuoka
  - NII Digital Typhoon warning lists for the matching municipalities

The script writes src/data/app-data.json. It exits without writing if a
source page cannot be fetched or parsed. Observation strings are stored as
published, including quality marks such as "]" and missing marks "×".
"""

from __future__ import annotations

import html
import json
import re
import sys
import time
import urllib.error
import urllib.request
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

JST = timezone(timedelta(hours=9))
YEAR = 2026
TARGET_END = date(2026, 12, 26)
USER_AGENT = "hare-ame-judge-data-fetch/1.0"
ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / "src" / "data" / "app-data.json"

CITIES = [
    {
        "id": "sapporo",
        "name": "札幌",
        "prec_no": "14",
        "block_no": "47412",
        "station_label": "札幌47412",
        "warning_areas": [("0110000", "札幌市")],
    },
    {
        "id": "tokyo",
        "name": "東京",
        "prec_no": "44",
        "block_no": "47662",
        "station_label": "東京47662",
        "warning_areas": [("130011", "23区西部"), ("130012", "23区東部")],
    },
    {
        "id": "nagoya",
        "name": "名古屋",
        "prec_no": "51",
        "block_no": "47636",
        "station_label": "名古屋47636",
        "warning_areas": [("2310000", "名古屋市")],
    },
    {
        "id": "osaka",
        "name": "大阪",
        "prec_no": "62",
        "block_no": "47772",
        "station_label": "大阪47772",
        "warning_areas": [("2710000", "大阪市")],
    },
    {
        "id": "fukuoka",
        "name": "福岡",
        "prec_no": "82",
        "block_no": "47807",
        "station_label": "福岡47807",
        "warning_areas": [("4013000", "福岡市")],
    },
]


class FetchError(RuntimeError):
    pass


def fetch(url: str, retries: int = 4) -> str:
    last_error: Exception | None = None
    for attempt in range(retries):
        request = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
        try:
            with urllib.request.urlopen(request, timeout=40) as response:
                if response.status != 200:
                    raise FetchError(f"{url} returned HTTP {response.status}")
                raw = response.read()
            return raw.decode("utf-8")
        except (urllib.error.URLError, TimeoutError, UnicodeDecodeError, FetchError) as error:
            last_error = error
            time.sleep(2**attempt)
    raise FetchError(f"failed to fetch {url}: {last_error}")


def cell_text(raw: str) -> str:
    text = html.unescape(re.sub(r"<[^>]+>", "", raw))
    return text.replace("\xa0", " ").strip()


def parse_jma_month(page: str, city_name: str, year: int, month: int) -> dict[str, dict[str, str]]:
    if city_name not in page or "tablefix1" not in page:
        raise FetchError(f"JMA page for {city_name} {year}-{month:02d} did not contain the daily table")

    rows = re.findall(r'<tr class="mtx".*?</tr>', page, re.S)
    parsed: dict[str, dict[str, str]] = {}
    for row in rows:
        cells = re.findall(r"<td[^>]*>(.*?)</td>", row, re.S)
        if not cells:
            continue
        values = [cell_text(cell) for cell in cells]
        if not values[0].isdigit():
            continue
        if len(values) != 21:
            raise FetchError(
                f"JMA row for {city_name} {year}-{month:02d}-{int(values[0]):02d} has {len(values)} columns"
            )
        day = int(values[0])
        iso = date(year, month, day).isoformat()
        parsed[iso] = {
            "day": values[19],
            "night": values[20],
            "prec": values[3],
            "snow": values[17],
        }

    expected_days = (date(year + (month == 12), 1 if month == 12 else month + 1, 1) - timedelta(days=1)).day
    if len(parsed) != expected_days:
        raise FetchError(
            f"JMA page for {city_name} {year}-{month:02d} had {len(parsed)} day rows, expected {expected_days}"
        )
    return parsed


def jma_url(prec_no: str, block_no: str, year: int, month: int) -> str:
    return (
        "https://www.data.jma.go.jp/stats/etrn/view/daily_s1.php"
        f"?prec_no={prec_no}&block_no={block_no}&year={year}&month={month}&day=&view="
    )


def published(record: dict[str, str]) -> bool:
    return any(record[key] for key in ("day", "night", "prec", "snow"))


def load_city_weather(city: dict) -> tuple[dict[str, dict[str, str]], str]:
    records: dict[str, dict[str, str]] = {}
    for month in range(1, 13):
        url = jma_url(city["prec_no"], city["block_no"], YEAR, month)
        print(f"JMA {city['id']} {YEAR}-{month:02d}", flush=True)
        page = fetch(url)
        records.update(parse_jma_month(page, city["name"], YEAR, month))
        time.sleep(0.2)

    cutoff = None
    for day_offset in range((TARGET_END - date(YEAR, 1, 1)).days + 1):
        current = date(YEAR, 1, 1) + timedelta(days=day_offset)
        record = records.get(current.isoformat())
        if record and published(record):
            cutoff = current
    if cutoff is None:
        raise FetchError(f"no published JMA days for {city['id']} through {TARGET_END.isoformat()}")

    selected: dict[str, dict[str, str]] = {}
    current = date(YEAR, 1, 1)
    while current <= cutoff:
        iso = current.isoformat()
        record = records.get(iso)
        if record is None:
            raise FetchError(f"missing JMA row for {city['id']} {iso}")
        selected[iso] = record
        current += timedelta(days=1)
    return selected, cutoff.isoformat()


def parse_warning_rows(page: str) -> list[list[str]]:
    rows: list[list[str]] = []
    for row in re.findall(r"<tr[^>]*>.*?</tr>", page, re.S):
        cells = [cell_text(cell) for cell in re.findall(r"<td[^>]*>(.*?)</td>", row, re.S)]
        if len(cells) >= 6 and cells[0].isdigit():
            rows.append(cells)
    return rows


def warning_total(page: str) -> int | None:
    match = re.search(r"全\s*([0-9,]+)\s*件", page)
    if not match:
        return None
    return int(match.group(1).replace(",", ""))


def fetch_warning_area(acode: str, expected_label: str, year: int) -> list[list[str]]:
    rows: list[list[str]] = []
    page_number = 1
    total: int | None = None
    while True:
        url = (
            "https://agora.ex.nii.ac.jp/cgi-bin/cps/warning_list.pl"
            f"?acode={acode}&year={year}&page={page_number}"
        )
        print(f"NII {acode} {year} page {page_number}", flush=True)
        page = fetch(url)
        if expected_label not in page and expected_label.replace("23", "２３") not in page:
            raise FetchError(f"NII page for {acode} {year} did not mention {expected_label}")
        if total is None:
            total = warning_total(page)
            if total is None and page_number == 1 and "0 件" not in page and "全" not in page:
                # An empty year can omit the count; keep going only if the page loaded.
                total = 0 if not parse_warning_rows(page) else None
        batch = parse_warning_rows(page)
        rows.extend(batch)
        if not batch:
            break
        if total is not None and len(rows) >= total:
            break
        if len(batch) < 100:
            break
        page_number += 1
        if page_number > 40:
            raise FetchError(f"NII pagination for {acode} {year} exceeded 40 pages")
        time.sleep(0.2)

    if total is not None and total > 0 and len(rows) < total:
        raise FetchError(f"NII {acode} {year} returned {len(rows)} rows, expected {total}")
    return rows


def parse_warning_time(value: str) -> datetime | None:
    text = value.strip()
    if not text or text in {"発表中", "未確定"}:
        return None
    if text.endswith("+09"):
        text = text + ":00"
    try:
        parsed = datetime.fromisoformat(text)
    except ValueError as error:
        raise FetchError(f"unrecognized warning time {value!r}") from error
    if parsed.tzinfo is None:
        parsed = parsed.replace(tzinfo=JST)
    return parsed.astimezone(JST)


def is_warning_name(name: str) -> bool:
    return "警報" in name and "注意報" not in name


def covered_days(start: datetime, end: datetime | None, cutoff: str) -> list[str]:
    end_effective = end or datetime.now(JST)
    first = start.astimezone(JST).date()
    last = (end_effective - timedelta(seconds=1)).astimezone(JST).date()
    days: list[str] = []
    current = first
    while current <= last:
        iso = current.isoformat()
        if iso.startswith(f"{YEAR}-") and iso <= cutoff:
            days.append(iso)
        current += timedelta(days=1)
    return days


def collect_warning_events(city: dict) -> list[tuple[str, str, datetime, datetime | None]]:
    events: list[tuple[str, str, datetime, datetime | None]] = []
    seen: set[str] = set()
    for acode, label in city["warning_areas"]:
        for year in (YEAR - 1, YEAR):
            for cells in fetch_warning_area(acode, label, year):
                event_id = cells[1]
                if event_id in seen:
                    continue
                seen.add(event_id)
                name = cells[2]
                if not is_warning_name(name):
                    continue
                start = parse_warning_time(cells[4])
                if start is None:
                    raise FetchError(f"warning {event_id} has no start time")
                events.append((event_id, name, start, parse_warning_time(cells[5])))
    events.sort(key=lambda item: (item[2], item[1], item[0]))
    return events


def warnings_by_day(
    events: list[tuple[str, str, datetime, datetime | None]], cutoff: str
) -> dict[str, list[str]]:
    assigned: dict[str, list[str]] = {}
    for _event_id, name, start, end in events:
        for day in covered_days(start, end, cutoff):
            names = assigned.setdefault(day, [])
            if name not in names:
                names.append(name)
    return assigned


def build_dataset() -> dict:
    cities: dict[str, dict] = {}
    cutoffs: dict[str, str] = {}
    for city in CITIES:
        weather, cutoff = load_city_weather(city)
        cutoffs[city["id"]] = cutoff
        warning_map = warnings_by_day(collect_warning_events(city), cutoff)
        days = {}
        for iso, record in weather.items():
            days[iso] = {
                "day": record["day"],
                "night": record["night"],
                "prec": record["prec"],
                "snow": record["snow"],
                "warnings": warning_map.get(iso, []),
            }
        cities[city["id"]] = {"name": city["name"], "days": days}

    unique_cutoffs = sorted(set(cutoffs.values()))
    if len(unique_cutoffs) == 1:
        coverage = f"2026-01-01〜{unique_cutoffs[0]}"
    else:
        parts = [f"{city['name']} {cutoffs[city['id']]}" for city in CITIES]
        coverage = "2026-01-01〜都市ごとの最終掲載日（" + "、".join(parts) + "）"

    station_text = " / ".join(city["station_label"] for city in CITIES)
    warning_areas = "、".join(
        f"{city['name']}は{'・'.join(label for _acode, label in city['warning_areas'])}"
        for city in CITIES
    )
    fetched_at = datetime.now(JST).strftime("%Y-%m-%d %H:%M JST")
    return {
        "meta": {
            "year": YEAR,
            "weatherSource": (
                f"気象庁 過去の気象データ検索 日別値（{station_text}）。"
                "day=昼06-18時、night=夜18-翌06時の天気概況、prec=降水量合計mm、snow=降雪量合計cm"
            ),
            "warningSource": (
                "国立情報学研究所 特別警報・警報・注意報データベース（気象庁防災情報XML）。"
                f"{warning_areas}を対象。注意報は含まない"
            ),
            "weatherCoverage": coverage,
            "warningCoverage": f"{coverage}（取得 {fetched_at}）",
            "dataCutoff": unique_cutoffs[-1] if len(unique_cutoffs) == 1 else max(unique_cutoffs),
            "cityCutoffs": cutoffs,
        },
        "cities": cities,
    }


def summarize(dataset: dict) -> None:
    print("cutoff", dataset["meta"]["dataCutoff"])
    for city_id, city in dataset["cities"].items():
        days = city["days"]
        selectable = sum(1 for record in days.values() if record["day"] not in ("", "×"))
        missing = len(days) - selectable
        warning_days = sum(1 for record in days.values() if record["warnings"])
        print(
            f"{city_id} days={len(days)} selectable={selectable} missing={missing} "
            f"warningDays={warning_days} first={min(days)} last={max(days)}"
        )


def main() -> int:
    try:
        dataset = build_dataset()
    except FetchError as error:
        print(f"fetch failed: {error}", file=sys.stderr)
        return 1

    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    temporary = OUTPUT.with_suffix(".json.tmp")
    temporary.write_text(json.dumps(dataset, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    temporary.replace(OUTPUT)
    summarize(dataset)
    print(f"wrote {OUTPUT}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
