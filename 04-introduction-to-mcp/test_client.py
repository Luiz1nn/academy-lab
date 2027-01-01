import asyncio
import os
import subprocess
import sys
from pathlib import Path

import pytest
from mcp import Client, StdioServerParameters
from mcp.types import BlobResourceContents, ReadResourceResult

import client

CLIENT = Path(client.__file__)


def run(*args: str, cwd: Path = CLIENT.parent) -> subprocess.CompletedProcess[str]:
    return subprocess.run(
        [sys.executable, CLIENT, *args],
        cwd=cwd,
        check=False,
        capture_output=True,
        text=True,
        timeout=60,
    )


def test_list_shows_name_and_description() -> None:
    done = run("list")

    assert done.returncode == 0
    assert done.stdout.startswith("search_notes\n  Search the user's notes")


def test_call_prints_the_result() -> None:
    done = run("call", "search_notes", "term=hook")

    assert done.returncode == 0
    assert done.stdout.startswith("[Course ")


@pytest.mark.parametrize("term", ["no-such-word", "no=such=word"])
def test_absent_term_exits_zero(term: str) -> None:
    done = run("call", "search_notes", f"term={term}")

    assert done.returncode == 0
    assert done.stdout == f"No course notes mention {term!r}.\n"


@pytest.mark.parametrize(
    ("args", "message"),
    [
        (["search_notes", "term="], "term is empty"),
        (["no_such_tool"], "Unknown tool: no_such_tool"),
    ],
)
def test_tool_error_goes_to_stderr(args: list[str], message: str) -> None:
    done = run("call", *args)

    assert done.returncode == 1
    assert done.stdout == ""
    assert message in done.stderr
    assert "Traceback" not in done.stderr


@pytest.mark.parametrize("argument", ["hook", "=hook"])
def test_malformed_argument_is_a_usage_error(argument: str) -> None:
    done = run("call", "search_notes", argument)

    assert done.returncode == 2
    assert f"expected key=value, got {argument!r}" in done.stderr
    assert "Traceback" not in done.stderr


def test_resources_shows_resources_and_templates() -> None:
    done = run("resources")

    assert done.returncode == 0
    assert done.stdout.startswith("notes://index\n  The number and title")
    assert "\nnotes://{course}\n  The user's notes on one course" in done.stdout


@pytest.mark.parametrize(
    ("uri", "start"), [("notes://index", "["), ("notes://2", "## Course 2")]
)
def test_read_prints_the_text(uri: str, start: str) -> None:
    done = run("read", uri)

    assert done.returncode == 0
    assert done.stdout.startswith(start)


def test_read_unknown_course_goes_to_stderr() -> None:
    done = run("read", "notes://99")

    assert done.returncode == 1
    assert done.stdout == ""
    assert "no course '99'" in done.stderr
    assert "Traceback" not in done.stderr


def test_read_binary_resource_is_an_error(
    monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    pdf = BlobResourceContents(
        uri="notes://pdf", mime_type="application/pdf", blob="JVBERg=="
    )

    async def read(uri: str) -> ReadResourceResult:
        return ReadResourceResult(contents=[pdf])

    monkeypatch.setattr(client, "read_resource", read)
    monkeypatch.setattr(sys, "argv", ["client.py", "read", "notes://pdf"])

    assert client.main() == 1
    assert capsys.readouterr() == (
        "",
        "error: notes://pdf is binary (application/pdf)\n",
    )


def test_works_from_another_folder(tmp_path: Path) -> None:
    done = run("call", "search_notes", "term=hook", cwd=tmp_path)

    assert done.returncode == 0
    assert done.stdout.startswith("[Course ")


def test_dead_server_is_one_line_without_traceback(
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture[str],
    tmp_path: Path,
) -> None:
    missing = StdioServerParameters(
        command=sys.executable, args=[str(tmp_path / "missing.py")]
    )
    monkeypatch.setattr(client, "SERVER", missing)
    monkeypatch.setattr(sys, "argv", ["client.py", "list"])

    assert client.main() == 1
    assert capsys.readouterr().err == "error: Connection closed\n"


def test_server_is_stopped_when_the_call_fails(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    async def fail(*args: object) -> None:
        raise RuntimeError("boom")

    monkeypatch.setattr(Client, "call_tool", fail)

    with pytest.RaisesGroup(RuntimeError, flatten_subgroups=True):
        asyncio.run(client.call_tool("search_notes", {"term": "hook"}))

    # No child left to wait for: the server exited and was reaped.
    with pytest.raises(ChildProcessError):
        os.waitpid(-1, os.WNOHANG)
