import csv
import gzip
import html
import json
import re
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

from download_json import save_json
from download_submissions import make_latest_ac_submissions

ATCODER_BASE = "https://atcoder.jp/contests/"

TMP_DIR = Path("tmp")
HTML_DIR = Path("html")
SUBMISSIONS_DIR = Path("submissions")

SUBMISSIONS_JSON = TMP_DIR / "latest_ac_submissions.json"
CONTESTS_JSON = TMP_DIR / "contests.json"
PROBLEMS_JSON = TMP_DIR / "problems.json"
CONTEST_PROBLEM_JSON = TMP_DIR / "contest-problem.json"

EXTENSIONS_CSV = Path("extensions.csv")
KUIN_SUBMISSIONS_JSON = SUBMISSIONS_DIR / "kuinSubmissions.json"

WAIT_SECONDS = 3.0
NO_SOURCE_RETRY_HOURS = 24

HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
        "AppleWebKit/537.36 (KHTML, like Gecko) "
        "Chrome/120.0.0.0 Safari/537.36"
    ),
    "Accept-Encoding": "gzip",
}

SOURCE_CODE_PATTERN = re.compile(
    r'<pre\b(?=[^>]*\bid=["\']submission-code["\'])[^>]*>([\s\S]*?)</pre>',
    re.IGNORECASE,
)


def load_json(path: Path) -> Any:
    with path.open("r", encoding="utf-8") as file:
        return json.load(file)


def load_json_list(path: Path) -> List[Dict[str, Any]]:
    data = load_json(path)

    if not isinstance(data, list):
        raise ValueError(f"{path} の形式が想定外です。list ではありません。")

    result: List[Dict[str, Any]] = []

    for item in data:
        if not isinstance(item, dict):
            raise ValueError(f"{path} の要素が想定外です。dict ではありません。")

        result.append(item)

    return result


def load_extension_pairs() -> List[Tuple[str, str]]:
    if not EXTENSIONS_CSV.exists():
        raise FileNotFoundError(f"{EXTENSIONS_CSV} がありません。")

    pairs: List[Tuple[str, str]] = []

    with EXTENSIONS_CSV.open("r", encoding="utf-8", newline="") as file:
        reader = csv.reader(file)

        for row in reader:
            if len(row) < 2:
                continue

            language = row[0].strip()
            extension = row[1].strip()

            if language != "" and extension != "":
                pairs.append((language, extension))

    return pairs


def find_extension(language: str, extension_pairs: List[Tuple[str, str]]) -> str:
    for language_part, extension in reversed(extension_pairs):
        if language_part in language:
            return extension

    return "unknown"


def make_submission_url(contest_id: str, submission_id: int) -> str:
    return f"{ATCODER_BASE}{contest_id}/submissions/{submission_id}"


def make_html_path(contest_id: str, submission_id: int) -> Path:
    return HTML_DIR / f"{contest_id}#{submission_id}.html"


def make_source_path(contest_id: str, problem_id: str, extension: str) -> Path:
    return SUBMISSIONS_DIR / contest_id / f"{problem_id}.{extension}"


def make_url_path(contest_id: str, problem_id: str) -> Path:
    return SUBMISSIONS_DIR / contest_id / f"{problem_id}.url"


def read_text_if_exists(path: Path) -> Optional[str]:
    if not path.exists():
        return None

    with path.open("r", encoding="utf-8", errors="replace") as file:
        return file.read()


def write_text(path: Path, text: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)

    with path.open("w", encoding="utf-8") as file:
        file.write(text)


def is_url_file_current(path: Path, url: str) -> bool:
    text = read_text_if_exists(path)

    if text is None:
        return False

    return f"URL={url}" in text.splitlines()


def needs_update(source_path: Path, url_path: Path, url: str) -> bool:
    return not source_path.exists() or not is_url_file_current(url_path, url)


def fetch_html(url: str) -> str:
    print(f"Fetching data: {url}")

    request = urllib.request.Request(url, headers=HEADERS)

    try:
        with urllib.request.urlopen(request) as response:
            body = response.read()

            if response.headers.get("Content-Encoding") == "gzip":
                body = gzip.decompress(body)

            return body.decode("utf-8", errors="replace").replace("\r", "")

    except urllib.error.HTTPError as error:
        print(f"HTTP Error: {error.code} {error.reason}")
        print(error.read().decode("utf-8", errors="replace"))
        raise


def load_or_fetch_source(contest_id: str, submission_id: int, url: str) -> Optional[str]:
    html_path = make_html_path(contest_id, submission_id)
    cached_html = read_text_if_exists(html_path)
    if cached_html is not None:
        code = extract_source_code(cached_html)
        if code is not None:
            return code

    # コードが一時的に非公開の可能性もあるため、提出IDごとに再取得を待つ。
    marker = html_path.with_suffix(".no-source")
    if marker.exists() and time.time() - marker.stat().st_mtime < NO_SOURCE_RETRY_HOURS * 3600:
        print(f"再取得を保留中です。すぐに再試行するには {marker} を削除してください。")
        return None

    page_html = fetch_html(url)
    code = extract_source_code(page_html)
    if code is None:
        write_text(marker, "")
        print(f"Warning: コードが見つからないため、{NO_SOURCE_RETRY_HOURS}時間は再取得を保留します。[{url}]")
    else:
        write_text(html_path, page_html)
        if marker.exists():
            marker.unlink()
    time.sleep(WAIT_SECONDS)
    return code


def extract_source_code(page_html: str) -> Optional[str]:
    match = SOURCE_CODE_PATTERN.search(page_html)

    if match is None:
        return None

    code = html.unescape(match.group(1))
    return code if code.strip() else None


def write_submission_url_file(path: Path, url: str) -> None:
    write_text(path, f"[InternetShortcut]\nURL={url}\n")


def make_contest_title_map(contests: List[Dict[str, Any]]) -> Dict[str, str]:
    contest_title_map: Dict[str, str] = {}

    for contest in contests:
        contest_id = contest.get("id")
        title = contest.get("title")

        if isinstance(contest_id, str) and isinstance(title, str):
            contest_title_map[contest_id] = title

    return contest_title_map


def make_problem_name_map(problems: List[Dict[str, Any]]) -> Dict[str, str]:
    problem_name_map: Dict[str, str] = {}

    for problem in problems:
        problem_id = problem.get("id")
        name = problem.get("name")

        if isinstance(problem_id, str) and isinstance(name, str):
            problem_name_map[problem_id] = name

    return problem_name_map


def make_cp_problem_index_map(
    contest_problems: List[Dict[str, Any]],
) -> Dict[Tuple[str, str], str]:
    cp_problem_index_map: Dict[Tuple[str, str], str] = {}

    for item in contest_problems:
        contest_id = item.get("contest_id")
        problem_id = item.get("problem_id")
        problem_index = item.get("problem_index")

        if (
            isinstance(contest_id, str)
            and isinstance(problem_id, str)
            and isinstance(problem_index, str)
        ):
            cp_problem_index_map[(contest_id, problem_id)] = problem_index

    return cp_problem_index_map


def collect_kuin_cp_ids() -> List[Tuple[str, str]]:
    cp_ids: List[Tuple[str, str]] = []

    if not SUBMISSIONS_DIR.exists():
        return cp_ids

    for path in SUBMISSIONS_DIR.rglob("*.kn"):
        if not path.is_file():
            continue

        contest_id = path.parent.name
        problem_id = path.stem

        if contest_id == "" or problem_id == "":
            continue

        cp_ids.append((contest_id, problem_id))

    return sorted(set(cp_ids))


def sort_by_problem_index(records: List[Dict[str, str]]) -> None:
    custom = {
        row["contest_id"]
        for row in records
        if not re.fullmatch(r"[A-Z](?:[0-9]+)?|[0-9]+", row["problem_index"])
    }

    def key(row):
        contest_id = row["contest_id"]
        index = row["problem_index"]
        if contest_id in custom:
            return (contest_id, "", 0)
        letter = index[:1] if index[:1].isalpha() else ""
        return (contest_id, letter, int(index[len(letter):] or 0))

    records.sort(key=key)


def update_kuin_submissions_json(
    contest_title_map: Dict[str, str],
    problem_name_map: Dict[str, str],
    cp_problem_index_map: Dict[Tuple[str, str], str],
) -> None:
    records: List[Dict[str, str]] = []
    unique_problem_ids = set()

    cp_ids = collect_kuin_cp_ids()
    for contest_id, problem_id in cp_ids:
        problem_index = cp_problem_index_map.get((contest_id, problem_id))
        problem_name = problem_name_map.get(problem_id)
        contest_title = contest_title_map.get(contest_id)

        if not problem_index:
            print(f"Error: {contest_id}/{problem_id} の problem_index が見つかりません。")
            continue

        if not problem_name:
            print(f"Error: {contest_id}/{problem_id} の問題名が見つかりません。")
            continue

        if not contest_title:
            print(f"Error: {contest_id}/{problem_id} のコンテスト名が見つかりません。")
            continue

        records.append(
            {
                "problem_id": problem_id,
                "contest_id": contest_id,
                "contest_title": contest_title,
                "problem_index": problem_index,
                "name": problem_name,
            }
        )
        unique_problem_ids.add(problem_id)

    missing = len(cp_ids) - len(records)
    if missing:
        raise RuntimeError(f"{missing}件の問題情報が不足しています。公開索引の更新を中止します。")

    # 再利用問題のIDと出題順は一致しない。ABS等の独自記号の順序は維持する。
    sort_by_problem_index(records)
    save_json(records, KUIN_SUBMISSIONS_JSON, newline=True)

    print(f"{KUIN_SUBMISSIONS_JSON}: {len(records)}問（問題IDの重複分を除くと{len(unique_problem_ids)}問）")


def update_submission_files(
    submissions: List[Dict[str, Any]],
    extension_pairs: List[Tuple[str, str]],
) -> None:
    latest_ac_submissions = make_latest_ac_submissions(submissions)

    targets: List[Tuple[Dict[str, Any], str, str, Path, Path]] = []

    kuin_pairs = {
        (row["contest_id"], row["problem_id"])
        for row in latest_ac_submissions
        if find_extension(row.get("language") or "", extension_pairs) == "kn"
    }
    for submission in latest_ac_submissions:
        contest_id = submission.get("contest_id")
        problem_id = submission.get("problem_id")
        submission_id = submission.get("id")
        language = submission.get("language")

        if (
            not isinstance(contest_id, str)
            or not isinstance(problem_id, str)
            or not isinstance(submission_id, int)
            or not isinstance(language, str)
        ):
            continue

        # AWC0100 の H〜O は非掲載の案内を提出コードで上書きしない。
        if contest_id == "awc0100" and re.fullmatch(r"awc0100_[h-o]", problem_id):
            continue

        extension = find_extension(language, extension_pairs)
        url = make_submission_url(contest_id, submission_id)
        source_path = make_source_path(contest_id, problem_id, extension)
        url_path = make_url_path(contest_id, problem_id)
        # 公開ページが参照する <問題ID>.url は、.kn があれば必ずKuin用に残す。
        if extension != "kn" and (
            (contest_id, problem_id) in kuin_pairs
            or make_source_path(contest_id, problem_id, "kn").exists()
        ):
            other_url_path = source_path.with_suffix(f".{extension}.url")
            if source_path.exists() and is_url_file_current(url_path, url):
                # 旧形式で他言語のURLが記録されていた場合は再取得せず移行する。
                write_submission_url_file(other_url_path, url)
            url_path = other_url_path

        if needs_update(source_path, url_path, url):
            targets.append((submission, url, extension, source_path, url_path))

    if len(targets) == 0:
        print("更新対象の提出ファイルはありません。")
        return

    print(f"{len(targets)}件の提出ファイルを取得・更新します。")

    failed_count = 0

    for index, (submission, url, extension, source_path, url_path) in enumerate(targets, 1):
        contest_id = submission["contest_id"]
        problem_id = submission["problem_id"]
        submission_id = submission["id"]

        print(f"[{index}/{len(targets)}] {contest_id}/{problem_id} {submission_id}")

        try:
            source_code = load_or_fetch_source(contest_id, submission_id, url)
            if source_code is None:
                continue

            write_text(source_path, source_code)
            write_submission_url_file(url_path, url)

        except Exception as error:
            print(f"Error: {contest_id}/{problem_id} {submission_id}: {error}")
            failed_count += 1

    if failed_count > 0:
        raise RuntimeError(f"{failed_count}件の提出ファイル更新に失敗しました。")


def main() -> None:
    if not SUBMISSIONS_JSON.exists():
        print(f"{SUBMISSIONS_JSON} がありません。先に download_submissions.py を実行してください。")
        sys.exit(1)

    for path in [CONTESTS_JSON, PROBLEMS_JSON, CONTEST_PROBLEM_JSON, EXTENSIONS_CSV]:
        if not path.exists():
            print(f"{path} がありません。先に update_resources_if_needed.py 等を実行してください。")
            sys.exit(1)

    submissions = load_json_list(SUBMISSIONS_JSON)
    contests = load_json_list(CONTESTS_JSON)
    problems = load_json_list(PROBLEMS_JSON)
    contest_problems = load_json_list(CONTEST_PROBLEM_JSON)
    extension_pairs = load_extension_pairs()

    update_submission_files(submissions, extension_pairs)

    contest_title_map = make_contest_title_map(contests)
    problem_name_map = make_problem_name_map(problems)
    cp_problem_index_map = make_cp_problem_index_map(contest_problems)

    update_kuin_submissions_json(
        contest_title_map,
        problem_name_map,
        cp_problem_index_map,
    )


if __name__ == "__main__":
    main()
