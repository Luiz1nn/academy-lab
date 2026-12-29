import pytest

from notes import load_sections

TWO_COURSES = """# Notes

Intro that belongs to no course.

## Course 1: First

### Summary

One.

## Course 2: Second

Two.
"""


def test_maps_each_course_to_its_section() -> None:
    assert load_sections(TWO_COURSES) == {
        1: "## Course 1: First\n\n### Summary\n\nOne.",
        2: "## Course 2: Second\n\nTwo.",
    }


def test_course_number_can_have_two_digits() -> None:
    assert load_sections("## Course 10: Tenth") == {10: "## Course 10: Tenth"}


def test_missing_course_is_not_in_the_result() -> None:
    assert load_sections(TWO_COURSES).get(9) is None


@pytest.mark.parametrize(
    "text", ["", "# Notes\n\nNothing yet.\n", "## Glossary\n\nx\n"]
)
def test_text_without_course_sections_gives_nothing(text: str) -> None:
    assert load_sections(text) == {}


@pytest.mark.parametrize("heading", ["## Glossary", "# Appendix"])
def test_another_heading_ends_the_section(heading: str) -> None:
    text = f"## Course 1: First\n\nOne.\n\n{heading}\n\nNot course 1.\n"

    assert load_sections(text) == {1: "## Course 1: First\n\nOne."}


@pytest.mark.parametrize(
    "block",
    [
        "```md\n## Course 9: x\n```",
        "~~~\n## Course 9: x\n~~~",
        # A shorter or different marker inside the block does not close it.
        "````\n```\n## Course 9: x\n````",
        "```\n~~~\n## Course 9: x\n```",
        "```\n```md\n## Course 9: x\n```",
        # A fence may be indented up to three spaces, as inside a list.
        "   ```\n## Course 9: x\n   ```",
    ],
)
def test_heading_inside_a_code_block_is_text(block: str) -> None:
    text = f"## Course 1: First\n\n{block}\n\nAfter."

    assert load_sections(text) == {1: text}


def test_inline_triple_backticks_do_not_open_a_block() -> None:
    text = "## Course 1: First\n\n```pnpm test``` runs.\n\n## Course 2: Second"

    assert list(load_sections(text)) == [1, 2]


def test_repeated_course_is_an_error() -> None:
    with pytest.raises(ValueError, match="course 1"):
        load_sections("## Course 1: a\n\n## Course 1: b\n")
