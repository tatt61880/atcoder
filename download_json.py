import gzip
import json
import tempfile
import time
import urllib.error
import urllib.request
from pathlib import Path
from typing import Any, Union


HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
        "AppleWebKit/537.36 (KHTML, like Gecko) "
        "Chrome/120.0.0.0 Safari/537.36"
    ),
    "Accept": "application/json",
    "Accept-Encoding": "gzip",
}


def download_json(url: str) -> Any:
    print(url)

    request = urllib.request.Request(url, headers=HEADERS)

    try:
        with urllib.request.urlopen(request) as response:
            body = response.read()

            if response.headers.get("Content-Encoding") == "gzip":
                body = gzip.decompress(body)

            return json.loads(body.decode("utf-8"))
    except urllib.error.HTTPError as error:
        print(f"HTTP Error: {error.code} {error.reason}")
        print(error.read().decode("utf-8", errors="replace"))
        raise


def save_json(data: Any, output_path: Union[str, Path], *, newline: bool = False) -> None:
    path = Path(output_path)
    path.parent.mkdir(parents=True, exist_ok=True)

    # 同じディレクトリで書き終えてから置換する。Windows では先にファイルを閉じる。
    file = tempfile.NamedTemporaryFile(
        mode="w", encoding="utf-8", dir=path.parent, delete=False
    )
    temp_path = Path(file.name)
    try:
        with file:
            json.dump(data, file, ensure_ascii=False, indent=2)
            if newline:
                file.write("\n")
        temp_path.replace(path)
    finally:
        if temp_path.exists():
            temp_path.unlink()


def download_and_save_json(url: str, output_path: str, wait_seconds: float = 1.0) -> None:
    data = download_json(url)
    save_json(data, output_path)

    if wait_seconds > 0:
        time.sleep(wait_seconds)
