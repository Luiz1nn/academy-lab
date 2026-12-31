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
def test_returns_each_matching_line_with_its_course() -> None:
    assert search(" HOOK ") == (
        "[Course 1: First, Summary]\nA Hook runs on every edit.\n\n"
        "[Course 2: Second, Answers]\nRegister the hook in the plugin."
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
