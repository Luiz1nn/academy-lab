import asyncio
import json
import os
import subprocess
import sys
from pathlib import Path

import pytest
from mcp import Client, StdioServerParameters

import client

CLIENT = Path(client.__file__)

# What the notes server does not have: binary, broken JSON and MIME parameters.
TEST_SERVER = """\
from mcp.server.mcpserver import MCPServer

mcp = MCPServer("test-server")


@mcp.resource("test://pdf", mime_type="application/pdf")
def pdf() -> bytes:
    return b"%PDF-1.4"


@mcp.resource("test://json", mime_type="application/json")
def accents() -> dict[str, str]:
    return {"title": "ação"}


@mcp.resource("test://charset", mime_type="Application/JSON; charset=utf-8")
def with_charset() -> dict[str, str]:
    return {"title": "ação"}


@mcp.resource("test://broken", mime_type="application/json")
def broken() -> str:
    return "{"


mcp.run()
"""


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


def test_resources_are_listed_apart_from_templates() -> None:
    done = run("resources")

    assert done.returncode == 0
    resources, templates = done.stdout.split("\n\nTemplates:\n")
    assert resources.startswith("Resources:\nnotes://index\n  The number and title")
    assert "notes://{course}" not in resources
    assert templates.startswith("notes://{course}\n  The user's notes on one course")


def test_index_is_read_as_an_object() -> None:
    index = asyncio.run(client.read_resource("notes://index"))

    assert index[0] == {"course": 1, "title": "Claude Code in Action"}


def test_course_is_read_as_text() -> None:
    text = asyncio.run(client.read_resource("notes://3"))

    assert text.startswith("## Course 3")


def test_read_prints_json_indented() -> None:
    done = run("read", "notes://index")

    assert done.returncode == 0
    assert done.stdout.startswith('[\n  {\n    "course": 1,')
    assert json.loads(done.stdout)[0]["title"] == "Claude Code in Action"


def test_read_prints_text_as_it_is() -> None:
    done = run("read", "notes://3")

    assert done.returncode == 0
    assert done.stdout.startswith("## Course 3")


def test_read_unknown_course_goes_to_stderr() -> None:
    done = run("read", "notes://99")

    assert done.returncode == 1
    assert done.stdout == ""
    assert "no course '99'" in done.stderr
    assert "Traceback" not in done.stderr


def run_against_test_server(
    monkeypatch: pytest.MonkeyPatch, tmp_path: Path, uri: str
) -> int:
    script = tmp_path / "server.py"
    script.write_text(TEST_SERVER, encoding="utf-8")
    server = StdioServerParameters(command=sys.executable, args=[str(script)])
    monkeypatch.setattr(client, "SERVER", server)
    monkeypatch.setattr(sys, "argv", ["client.py", "read", uri])
    return client.main()


def test_read_binary_resource_is_an_error(
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture[str],
    tmp_path: Path,
) -> None:
    assert run_against_test_server(monkeypatch, tmp_path, "test://pdf") == 1
    assert capsys.readouterr() == (
        "",
        "error: test://pdf is binary (application/pdf)\n",
    )


@pytest.mark.parametrize("uri", ["test://json", "test://charset"])
def test_read_keeps_non_ascii_json(
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture[str],
    tmp_path: Path,
    uri: str,
) -> None:
    assert run_against_test_server(monkeypatch, tmp_path, uri) == 0
    assert capsys.readouterr().out == '{\n  "title": "ação"\n}\n'


def test_read_broken_json_is_an_error(
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture[str],
    tmp_path: Path,
) -> None:
    assert run_against_test_server(monkeypatch, tmp_path, "test://broken") == 1
    assert capsys.readouterr().err.startswith("error: Expecting property name")


def test_a_bug_in_the_client_is_not_hidden(monkeypatch: pytest.MonkeyPatch) -> None:
    async def bug(uri: str) -> str:
        raise ValueError("bug")

    monkeypatch.setattr(client, "read_resource", bug)
    monkeypatch.setattr(sys, "argv", ["client.py", "read", "notes://1"])

    with pytest.raises(ValueError, match="bug"):
        client.main()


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
