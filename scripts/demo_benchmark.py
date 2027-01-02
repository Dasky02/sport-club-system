"""Read-only timing of an expanded local demo. Requires a DemoExport directory."""
from concurrent.futures import ThreadPoolExecutor
from http.cookiejar import CookieJar
from pathlib import Path
from statistics import median, quantiles
from time import perf_counter
from urllib.request import build_opener, HTTPCookieProcessor, Request
import argparse
import json
import subprocess

parser = argparse.ArgumentParser()
parser.add_argument("export", type=Path)
args = parser.parse_args()
folder = args.export.resolve()
if folder.parent != Path(__file__).resolve().parents[1] / ".verification":
    parser.error("Expected an isolated demo")
project = "club-" + folder.name
container = subprocess.check_output(["docker", "ps", "-q", "--filter", "label=com.docker.compose.project=" + project,
                                     "--filter", "label=com.docker.compose.service=backend"], text=True).strip()
if not container or "\n" in container:
    parser.error("Start the expanded demo first")
port = subprocess.check_output(["docker", "port", container, "8080/tcp"], text=True).strip()
if not port.startswith("127.0.0.1:"):
    parser.error("Expected a loopback-only demo")
url = "http://" + port + "/api"
client = build_opener(HTTPCookieProcessor(CookieJar()))


def request(path, body=None, csrf=None):
    headers = {"Content-Type": "application/json"}
    if csrf:
        headers[csrf["headerName"]] = csrf["token"]
    payload = None if body is None else json.dumps(body).encode()
    with client.open(Request(url + path, data=payload, headers=headers), timeout=60) as response:
        return json.load(response)


request("/auth/login", json.loads((folder / "accounts.json").read_text())["spravce"], request("/auth/csrf"))
token = request("/auth/csrf")
assert int(request("/fees")["assessments"]["totalElements"]) == 5000
assert int(request("/players")["totalElements"]) == 1000


def measure(number):
    started = perf_counter()
    result = request("/fees/search", {"size": 20, "page": number % 200, "sort": "dueOn",
                                      "query": "treninky", "overdue": False}, token)
    elapsed = (perf_counter() - started) * 1000
    assert len(result["assessments"]["items"]) == 20
    assert int(result["assessments"]["totalElements"]) == 4920
    return elapsed


with ThreadPoolExecutor(max_workers=20) as pool:
    elapsed = list(pool.map(measure, range(100)))
print(f"100 requests / 20 workers, p50 {median(elapsed):.0f} ms, p95 {quantiles(elapsed, n=20)[18]:.0f} ms")
