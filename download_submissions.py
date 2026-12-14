import json
import sys
import time
import urllib.parse
from pathlib import Path
from typing import Any, Dict, List, Optional

from download_json import download_json, save_json

USER = "tatt61880"
OUTPUT_PATH = "tmp/submissions.json"
LATEST_AC_OUTPUT_PATH = "tmp/latest_ac_submissions.json"
WAIT_SECONDS = 1.5
LOOKBACK_SECONDS = 7 * 24 * 60 * 60


def get_days_ago_from_args() -> int:
    if len(sys.argv) == 1:
        return 10

    if len(sys.argv) != 2:
        print("使い方: python download_submissions.py [days_ago]")
        sys.exit(1)

    try:
        days_ago = int(sys.argv[1])
    except ValueError:
        print("days_ago には整数を指定してください。")
        sys.exit(1)

    if days_ago < 0:
        print("days_ago には0以上の整数を指定してください。")
        sys.exit(1)

    return days_ago


def load_existing_submissions(output_path: str) -> List[Dict[str, Any]]:
    path = Path(output_path)

    if not path.exists():
        return []

    with path.open("r", encoding="utf-8") as file:
        data = json.load(file)

    if not isinstance(data, list):
        raise ValueError(f"{output_path} の形式が想定外です。list ではありません。")

    return data


def get_latest_epoch_second(submissions: List[Dict[str, Any]]) -> Optional[int]:
    epoch_seconds = [
        submission["epoch_second"]
        for submission in submissions
        if isinstance(submission.get("epoch_second"), int)
    ]

    if len(epoch_seconds) == 0:
        return None

    return max(epoch_seconds)


def make_url(from_second: int) -> str:
    base_url = "https://kenkoooo.com/atcoder/atcoder-api/v3/user/submissions"
    query = urllib.parse.urlencode({
        "user": USER,
        "from_second": from_second,
    })
    return f"{base_url}?{query}"


def download_submissions(from_second: int) -> List[Dict[str, Any]]:
    fetched_submissions: List[Dict[str, Any]] = []

    while True:
        data = download_json(make_url(from_second))

        if not isinstance(data, list):
            raise ValueError("APIの返却値が想定外です。list ではありません。")

        if len(data) == 0:
            break

        fetched_submissions.extend(data)

        latest_epoch_second = get_latest_epoch_second(data)
        if latest_epoch_second is None:
            raise ValueError("epoch_second を持つ提出がありません。")

        from_second = latest_epoch_second + 1
        time.sleep(WAIT_SECONDS)

    return fetched_submissions


def merge_submissions(
    existing_submissions: List[Dict[str, Any]],
    fetched_submissions: List[Dict[str, Any]],
) -> List[Dict[str, Any]]:
    submissions_by_id: Dict[int, Dict[str, Any]] = {}

    for submission in existing_submissions:
        submission_id = submission.get("id")
        if isinstance(submission_id, int):
            submissions_by_id[submission_id] = submission

    for submission in fetched_submissions:
        submission_id = submission.get("id")
        if isinstance(submission_id, int):
            submissions_by_id[submission_id] = submission

    return sorted(
        submissions_by_id.values(),
        key=lambda submission: (
            submission.get("epoch_second", 0),
            submission.get("id", 0),
        ),
    )


def make_latest_ac_submissions(
    submissions: List[Dict[str, Any]],
) -> List[Dict[str, Any]]:
    latest = {}
    latest_kuin = {}
    for submission in submissions:
        if submission.get("result") != "AC":
            continue

        contest_id = submission.get("contest_id")
        problem_id = submission.get("problem_id")
        epoch_second = submission.get("epoch_second")
        submission_id = submission.get("id")

        if (
            not isinstance(contest_id, str)
            or not isinstance(problem_id, str)
            or not isinstance(epoch_second, int)
            or not isinstance(submission_id, int)
        ):
            continue

        key = (contest_id, problem_id)
        # 別言語で再ACした後も、公開するKuinコードにはKuinの提出IDが必要。
        groups = [latest]
        if "Kuin" in (submission.get("language") or ""):
            groups.append(latest_kuin)
        for group in groups:
            previous = group.get(key)
            if previous is None or (epoch_second, submission_id) > (
                previous["epoch_second"], previous["id"]
            ):
                group[key] = submission

    by_id = {row["id"]: row for row in latest.values()}
    by_id.update({row["id"]: row for row in latest_kuin.values()})
    return sorted(
        by_id.values(),
        key=lambda submission: (
            submission.get("contest_id", ""),
            submission.get("problem_id", ""),
            submission.get("epoch_second", 0),
            submission.get("id", 0),
        ),
    )


def save_latest_ac_submissions(submissions: List[Dict[str, Any]]) -> None:
    latest_ac_submissions = make_latest_ac_submissions(submissions)
    save_json(latest_ac_submissions, LATEST_AC_OUTPUT_PATH)
    print(f"最新AC: {len(latest_ac_submissions)}件")


def main() -> None:
    existing_submissions = load_existing_submissions(OUTPUT_PATH)
    latest_epoch_second = get_latest_epoch_second(existing_submissions)

    if latest_epoch_second is None:
        days_ago = get_days_ago_from_args()
        print(f"新規取得: {days_ago}日前から")
        from_second = int(time.time()) - days_ago * 24 * 60 * 60
    else:
        from_second = max(0, latest_epoch_second - LOOKBACK_SECONDS)

    fetched_submissions = download_submissions(from_second)

    if len(fetched_submissions) == 0:
        if not Path(OUTPUT_PATH).exists():
            save_json([], OUTPUT_PATH)
        save_latest_ac_submissions(existing_submissions)
        print("取得できる提出はありません。")
        return

    old_count = len(existing_submissions)
    merged_submissions = merge_submissions(existing_submissions, fetched_submissions)
    new_count = len(merged_submissions) - old_count

    save_json(merged_submissions, OUTPUT_PATH)
    save_latest_ac_submissions(merged_submissions)

    print(f"提出取得: {len(fetched_submissions)}件（うち新規 {new_count}件）")
    print(f"保存後合計: {len(merged_submissions)}件")


if __name__ == "__main__":
    main()
