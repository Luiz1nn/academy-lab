"""MCP server for the course notes."""

from functools import partial
from pathlib import Path
from typing import Annotated

from mcp.server.mcpserver import MCPServer
from mcp.server.mcpserver.exceptions import (
    ResourceError,
    ResourceNotFoundError,
    ToolError,
)
from mcp.server.mcpserver.resources import FunctionResource
from mcp.types import ToolAnnotations
from pydantic import Field

from notes import load_sections

# Anchored to this file: the client decides which folder the server starts in.
NOTES = Path(__file__).resolve().parent.parent / "NOTES.md"

mcp = MCPServer("mcp-notas")


class NotesError(Exception):
    """NOTES.md cannot be read or parsed. The message is safe to show the model."""


def read_sections() -> dict[int, str]:
    try:
        text = NOTES.read_text(encoding="utf-8")
    except (OSError, UnicodeDecodeError) as error:
        # No path in the message: it would show the user's folders to the model.
        raise NotesError("cannot read NOTES.md at the repository root") from error
    try:
        return load_sections(text)
    except ValueError as error:
        raise NotesError(str(error)) from error


@mcp.tool(annotations=ToolAnnotations(read_only_hint=True))
def search_notes(
    term: Annotated[
        str,
        Field(description="One English keyword or short name, e.g. hook or subagent"),
    ],
) -> str:
    """Search the user's notes from the Anthropic Academy courses, ignoring case.
    Use when the user asks what they learned or noted about a topic.
    The notes are in English and the match is literal, so pass a single keyword,
    not a question or a sentence.
    """
    wanted = term.strip().casefold()
    if not wanted:
        raise ToolError("term is empty; pass one keyword, e.g. hook")
    # Drop a plural ending. The result is a prefix of the term, so no line is lost.
    # shortcut: "-ies" and three-letter plurals (PRs) stay; stem them if that bites.
    if len(wanted) > 3 and wanted.endswith("s") and not wanted.endswith("ss"):
        es = wanted.endswith(("ches", "shes", "sses", "xes"))
        wanted = wanted[:-2] if es else wanted[:-1]

    try:
        sections = read_sections()
    except NotesError as error:
        # The SDK hides the message of other exceptions from the model.
        raise ToolError(str(error)) from error

    # shortcut: every match is returned; cap them when the notes outgrow a context.
    matches: list[str] = []
    for section in sections.values():
        lines = section.splitlines()
        course = lines[0].removeprefix("## ")
        part = ""
        for line in lines:
            if line.startswith("### "):
                part = f", {line.removeprefix('### ')}"
            if wanted in line.casefold():
                matches.append(f"[{course}{part}]\n{line}")

    if not matches:
        return f"No course notes mention {term.strip()!r}."
    return "\n\n".join(matches)


def course_title(section: str) -> str:
    return section.splitlines()[0].partition(":")[2].strip()


def resource_sections() -> dict[int, str]:
    try:
        return read_sections()
    except NotesError as error:
        raise ResourceError(str(error)) from error


@mcp.resource(
    "notes://index",
    description="The number and title of each course in the user's notes.",
    mime_type="application/json",
)
def course_index() -> list[dict[str, int | str]]:
    return [
        {"course": number, "title": course_title(section)}
        for number, section in resource_sections().items()
    ]


@mcp.resource(
    "notes://{course}",
    description="The user's notes on one course, by its number, e.g. notes://1.",
    mime_type="text/markdown",
)
def course_notes(course: str) -> str:
    # str, not int: the SDK turns a failed int conversion into a generic error.
    sections = {str(number): text for number, text in resource_sections().items()}
    if course not in sections:
        known = ", ".join(sections) or "none"
        raise ResourceNotFoundError(f"no course {course!r}; existing courses: {known}")
    return sections[course]


def register_courses() -> None:
    """List one resource per course: a client cannot list what a template matches."""
    try:
        sections = read_sections()
    except NotesError:
        # The server still starts; the tool and the other resources say what is wrong.
        return
    # shortcut: listed once at startup, so a new course is listed after a restart.
    for number, section in sections.items():
        title = course_title(section)
        mcp.add_resource(
            FunctionResource.from_function(
                partial(course_notes, str(number)),
                uri=f"notes://{number}",
                name=f"course_{number}",
                title=title,
                description=f"Course {number}: {title}",
                mime_type="text/markdown",
            )
        )


register_courses()

if __name__ == "__main__":
    mcp.run()
