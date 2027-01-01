"""Command-line MCP client for the mcp-notas server."""

import argparse
import asyncio
import inspect
import sys
import textwrap
from collections.abc import Iterator
from pathlib import Path
from typing import Any, cast

from mcp import Client, MCPError, StdioServerParameters
from mcp.types import CallToolResult, TextContent, Tool

# This interpreter already has the server's dependencies, and a path anchored to this
# file works from any folder.
SERVER = StdioServerParameters(
    command=sys.executable, args=[str(Path(__file__).resolve().with_name("server.py"))]
)


async def list_tools() -> list[Tool]:
    """Start the server, return its tools and stop it."""
    async with Client(SERVER) as client:
        # shortcut: first page only; follow next_cursor if a server ever paginates.
        return (await client.list_tools()).tools


async def call_tool(name: str, arguments: dict[str, Any]) -> CallToolResult:
    """Start the server, call one tool and stop it."""
    async with Client(SERVER) as client:
        return await client.call_tool(name, arguments)


def key_value(text: str) -> tuple[str, str]:
    key, separator, value = text.partition("=")
    if not key or not separator:
        raise argparse.ArgumentTypeError(f"expected key=value, got {text!r}")
    return key, value


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="command", required=True)
    commands.add_parser("list", help="show each tool and its description")
    call = commands.add_parser("call", help="call a tool and print its text")
    call.add_argument("tool")
    call.add_argument("arguments", nargs="*", type=key_value, metavar="key=value")
    return parser.parse_args()


async def run(args: argparse.Namespace) -> int:
    if args.command == "list":
        for tool in await list_tools():
            description = inspect.cleandoc(tool.description or "")
            print(f"{tool.name}\n{textwrap.indent(description, '  ')}")
        return 0

    result = await call_tool(args.tool, dict(args.arguments))
    text = "\n".join(c.text for c in result.content if isinstance(c, TextContent))
    print(text, file=sys.stderr if result.is_error else sys.stdout)
    return 1 if result.is_error else 0


def leaves(error: Exception) -> Iterator[Exception]:
    """Yield the real errors inside nested exception groups."""
    if isinstance(error, ExceptionGroup):
        for inner in cast("ExceptionGroup[Exception]", error).exceptions:
            yield from leaves(inner)
    else:
        yield error


def main() -> int:
    args = parse_args()
    try:
        return asyncio.run(run(args))
    # A dead or missing server. The client's task groups nest the real error.
    except* (MCPError, OSError) as group:
        for error in leaves(group):
            print(f"error: {error}", file=sys.stderr)
    return 1


if __name__ == "__main__":
    sys.exit(main())
