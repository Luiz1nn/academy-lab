"""MCP server for the course notes."""

from pathlib import Path
from typing import Annotated

from mcp.server.mcpserver import MCPServer
from mcp.server.mcpserver.exceptions import ToolError
from mcp.types import ToolAnnotations
from pydantic import Field

from notes import load_sections

# Anchored to this file: the client decides which folder the server starts in.
NOTES = Path(__file__).resolve().parent.parent / "NOTES.md"

mcp = MCPServer("mcp-notas")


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
        text = NOTES.read_text(encoding="utf-8")
    except OSError as error:
        # No path in the message: it would show the user's folders to the model.
        raise ToolError("cannot read NOTES.md at the repository root") from error
    try:
        sections = load_sections(text)
    except ValueError as error:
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


if __name__ == "__main__":
    mcp.run()
