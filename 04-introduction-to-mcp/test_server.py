import asyncio
import sys
from pathlib import Path

import pytest
from mcp import Client, StdioServerParameters
from mcp.server.mcpserver import MCPServer
from mcp.types import CallToolResult, ListToolsResult, TextContent

import server

NOTES = """# Notes

Intro about hooks, outside any course.

## Course 1: First

### Summary

A Hook runs on every edit.

Unrelated line.

## Course 2: Second

### Answers

Register the hook in the plugin.
"""


@pytest.fixture
def notes_file(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Path:
    path = tmp_path / "NOTES.md"
    path.write_text(NOTES, encoding="utf-8")
    monkeypatch.setattr(server, "NOTES", path)
    return path


def search(term: str, target: MCPServer | StdioServerParameters = server.mcp) -> str:
    """Call search_notes through a client and return the text the model reads."""

    async def call() -> CallToolResult:
        async with Client(target) as client:
            return await client.call_tool("search_notes", {"term": term})

    result = asyncio.run(call())
    [content] = result.content
    assert isinstance(content, TextContent)
    return f"ERROR {content.text}" if result.is_error else content.text


@pytest.mark.usefixtures("notes_file")
@pytest.mark.parametrize("term", [" HOOK ", "hooks"])
def test_returns_each_matching_line_with_its_course(term: str) -> None:
    assert search(term) == (
        "[Course 1: First, Summary]\nA Hook runs on every edit.\n\n"
        "[Course 2: Second, Answers]\nRegister the hook in the plugin."
    )


@pytest.mark.parametrize(
    ("term", "found"),
    [
        ("matches", ["One match.", "Two matches."]),
        ("caches", ["A cache."]),
        # Too short or ending in "ss": cutting these would match unrelated words.
        ("aws", ["On AWS."]),
        ("miss", ["A miss."]),
    ],
)
def test_plural_ending_is_dropped_only_when_safe(
    notes_file: Path, term: str, found: list[str]
) -> None:
    lines = "One match. Two matches. A cache. On AWS. A law. A miss. A mistake."
    body = "\n".join(f"{line}." for line in lines.rstrip(".").split(". "))
    notes_file.write_text(f"## Course 1: a\n\n{body}\n", encoding="utf-8")

    assert search(term) == "\n\n".join(f"[Course 1: a]\n{line}" for line in found)


@pytest.mark.usefixtures("notes_file")
def test_subsection_does_not_carry_over_to_the_next_course() -> None:
    assert search("Second") == "[Course 2: Second]\n## Course 2: Second"


def test_missing_notes_file_reaches_the_model(notes_file: Path) -> None:
    notes_file.unlink()

    assert search("hook") == (
        "ERROR Error executing tool search_notes: "
        "cannot read NOTES.md at the repository root"
    )


@pytest.mark.usefixtures("notes_file")
def test_absent_term_is_a_normal_answer() -> None:
    assert search("terraform") == "No course notes mention 'terraform'."


@pytest.mark.parametrize("term", ["", "   "])
def test_empty_term_is_an_error_the_model_can_fix(term: str) -> None:
    assert search(term) == (
        "ERROR Error executing tool search_notes: "
        "term is empty; pass one keyword, e.g. hook"
    )


def test_repeated_course_reaches_the_model(notes_file: Path) -> None:
    notes_file.write_text("## Course 1: a\n\n## Course 1: b\n", encoding="utf-8")

    assert search("a") == (
        "ERROR Error executing tool search_notes: course 1 has two sections"
    )


def test_tool_is_listed_as_read_only() -> None:
    async def list_tools() -> ListToolsResult:
        async with Client(server.mcp) as client:
            return await client.list_tools()

    [tool] = asyncio.run(list_tools()).tools

    assert tool.name == "search_notes"
    assert tool.annotations is not None
    assert tool.annotations.read_only_hint


def test_finds_the_notes_when_started_from_another_folder(tmp_path: Path) -> None:
    started_elsewhere = StdioServerParameters(
        command=sys.executable, args=[str(server.__file__)], cwd=tmp_path
    )

    found = search("Claude Code in Action", started_elsewhere)

    assert found.startswith("[Course 1: Claude Code in Action]")
