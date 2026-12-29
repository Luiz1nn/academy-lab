"""Read NOTES.md, split by course."""

import re

_FENCE = re.compile(r" {0,3}(`{3,}|~{3,})(.*)")
_COURSE = re.compile(r"## Course (\d+):")


def load_sections(text: str) -> dict[int, str]:
    """Map each course number to its section of NOTES.md."""
    sections: dict[int, list[str]] = {}
    current: list[str] | None = None
    fence = ""  # the marker that opened the current code block
    for line in text.splitlines():
        marker = _FENCE.match(line)
        if fence:
            # Only a bare marker of the same character, at least as long, closes the block.
            if marker and marker[1].startswith(fence) and not marker[2].strip():
                fence = ""
        elif marker and not (marker[1][0] == "`" and "`" in marker[2]):
            # A backtick after three backticks means inline code, not a block.
            fence = marker[1]
        elif line.startswith(("# ", "## ")):
            current = None
            if course := _COURSE.match(line):
                number = int(course[1])
                if number in sections:
                    # Overwriting would silently drop the first section's notes.
                    raise ValueError(f"course {number} has two sections")
                current = sections[number] = []
        if current is not None:
            current.append(line)
    return {number: "\n".join(lines).strip() for number, lines in sections.items()}
