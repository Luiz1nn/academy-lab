import asyncio
import json
import shutil
import sys
from pathlib import Path

import pytest
from mcp import Client, MCPError, StdioServerParameters
from mcp.server.mcpserver import MCPServer
from mcp.types import (
    CallToolResult,
    ListResourcesResult,
    ListResourceTemplatesResult,
    ListToolsResult,
    ReadResourceResult,
    TextContent,
    TextResourceContents,
)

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


def read(uri: str) -> TextResourceContents:
    """Read a resource through a client."""

    async def call() -> ReadResourceResult | MCPError:
        # Raised inside the block, the error would leave it wrapped in a group.
        async with Client(server.mcp) as client:
            try:
                return await client.read_resource(uri)
            except MCPError as error:
                return error

    result = asyncio.run(call())
    if isinstance(result, MCPError):
        raise result
    [content] = result.contents
    assert isinstance(content, TextResourceContents)
    return content


def test_resources_are_listed_with_type_and_description() -> None:
    async def list_both() -> tuple[ListResourcesResult, ListResourceTemplatesResult]:
        async with Client(server.mcp) as client:
            return (
                await client.list_resources(),
                await client.list_resource_templates(),
            )

    resources, templates = asyncio.run(list_both())
    # One resource per course follows the index.
    index = resources.resources[0]
    [course] = templates.resource_templates

    assert (str(index.uri), index.mime_type) == ("notes://index", "application/json")
    assert (course.uri_template, course.mime_type) == (
        "notes://{course}",
        "text/markdown",
    )
    assert index.description
    assert course.description


@pytest.mark.usefixtures("notes_file")
def test_index_lists_the_number_and_title_of_each_course() -> None:
    content = read("notes://index")

    assert content.mime_type == "application/json"
    assert json.loads(content.text) == [
        {"course": 1, "title": "First"},
        {"course": 2, "title": "Second"},
    ]


@pytest.mark.usefixtures("notes_file")
def test_course_resource_returns_only_its_section() -> None:
    content = read("notes://2")

    assert content.mime_type == "text/markdown"
    assert content.text == (
        "## Course 2: Second\n\n### Answers\n\nRegister the hook in the plugin."
    )


# "01" is not a second name for course 1.
@pytest.mark.usefixtures("notes_file")
@pytest.mark.parametrize("course", ["9", "abc", "01"])
def test_missing_course_names_the_ones_that_exist(course: str) -> None:
    with pytest.raises(MCPError) as caught:
        read(f"notes://{course}")

    assert caught.value.code == -32602
    assert caught.value.message == f"no course {course!r}; existing courses: 1, 2"


@pytest.mark.parametrize("uri", ["notes://index", "notes://1", "notes://9"])
@pytest.mark.parametrize(
    ("text", "message"),
    [
        (None, "cannot read NOTES.md at the repository root"),
        ("## Course 1: a\n\n## Course 1: b\n", "course 1 has two sections"),
    ],
)
def test_unreadable_notes_reach_the_client(
    notes_file: Path, uri: str, text: str | None, message: str
) -> None:
    if text is None:
        notes_file.unlink()
    else:
        notes_file.write_text(text, encoding="utf-8")

    with pytest.raises(MCPError) as caught:
        read(uri)

    assert (caught.value.code, caught.value.message) == (-32603, message)


def test_a_course_added_after_the_start_is_served_by_the_template(
    notes_file: Path,
) -> None:
    notes_file.write_text("## Course 7: Seventh\n\nNew.\n", encoding="utf-8")

    content = read("notes://7")

    assert (content.mime_type, content.text) == (
        "text/markdown",
        "## Course 7: Seventh\n\nNew.",
    )


def server_with_notes(tmp_path: Path, notes: bytes | None) -> StdioServerParameters:
    """Copy the server next to its own NOTES.md, so that its start reads that file."""
    app = tmp_path / "app"
    app.mkdir()
    for name in ("server.py", "notes.py"):
        shutil.copy(Path(server.__file__).with_name(name), app)
    if notes is not None:
        (tmp_path / "NOTES.md").write_bytes(notes)
    return StdioServerParameters(command=sys.executable, args=[str(app / "server.py")])


def test_each_course_is_listed_as_a_resource(tmp_path: Path, notes_file: Path) -> None:
    started = server_with_notes(tmp_path, NOTES.encode())

    async def call() -> tuple[ListResourcesResult, ReadResourceResult]:
        async with Client(started) as client:
            return await client.list_resources(), await client.read_resource(
                "notes://2"
            )

    listed, result = asyncio.run(call())
    _, *courses = listed.resources
    [content] = result.contents

    assert [str(r.uri) for r in listed.resources] == [
        "notes://index",
        "notes://1",
        "notes://2",
    ]
    assert [(r.title, r.description, r.mime_type) for r in courses] == [
        ("First", "Course 1: First", "text/markdown"),
        ("Second", "Course 2: Second", "text/markdown"),
    ]
    assert isinstance(content, TextResourceContents)
    # The same text the template's function returns.
    assert content.text == server.course_notes("2")


@pytest.mark.parametrize(
    ("notes", "message"),
    [
        (None, "cannot read NOTES.md at the repository root"),
        (b"\xff", "cannot read NOTES.md at the repository root"),
        (b"## Course 1: a\n\n## Course 1: b\n", "course 1 has two sections"),
    ],
)
def test_server_starts_without_course_resources_when_notes_are_unusable(
    tmp_path: Path, notes: bytes | None, message: str
) -> None:
    started = server_with_notes(tmp_path, notes)

    async def call() -> tuple[list[str], list[str], str]:
        async with Client(started) as client:
            resources = (await client.list_resources()).resources
            templates = (await client.list_resource_templates()).resource_templates
            try:
                await client.read_resource("notes://index")
                error = ""
            except MCPError as caught:
                error = caught.message
            return (
                [str(r.uri) for r in resources],
                [t.uri_template for t in templates],
                error,
            )

    assert asyncio.run(call()) == (["notes://index"], ["notes://{course}"], message)
