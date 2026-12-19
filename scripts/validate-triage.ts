// Reads the `claude -p --output-format json` result on stdin and checks it against the issues file.
// Usage: node scripts/validate-triage.ts <issues.json>
// Prints the validated triage array on stdout; any problem exits 1 with a message on stderr.
import { readFileSync } from "node:fs";

const LABELS = ["bug", "feature", "question", "docs"];
const PRIORITIES = ["low", "medium", "high"];

function fail(message: string): never {
	console.error(`triage: ${message}`);
	process.exit(1);
}

const issuesPath = process.argv[2] ?? fail("missing issues file argument");
let issues: { number: number }[];
try {
	issues = JSON.parse(readFileSync(issuesPath, "utf8"));
} catch (error) {
	fail(`cannot read issues file ${issuesPath}: ${(error as Error).message}`);
}

let result: {
	is_error?: boolean;
	result?: string;
	total_cost_usd?: number;
	structured_output?: { triage?: Record<string, unknown>[] };
};
try {
	result = JSON.parse(readFileSync(0, "utf8"));
} catch {
	fail("claude did not return valid JSON");
}

// The validated JSON lives in structured_output, not in result. It is absent when Claude refuses.
if (result.is_error)
	fail(`claude reported an error: ${result.result ?? "no message"}`);
const items = result.structured_output?.triage;
if (!Array.isArray(items)) fail("structured_output.triage is missing");

if (items.length !== issues.length) {
	fail(`expected ${issues.length} items, got ${items.length}`);
}
const expected = issues.map((issue) => issue.number).sort((a, b) => a - b);
const received = items.map((item) => Number(item.number)).sort((a, b) => a - b);
if (expected.join() !== received.join()) {
	fail(
		`issue numbers do not match: expected ${expected.join()}, got ${received.join()}`,
	);
}
for (const item of items) {
	if (!LABELS.includes(String(item.label)))
		fail(`issue ${item.number}: invalid label`);
	if (!PRIORITIES.includes(String(item.priority)))
		fail(`issue ${item.number}: invalid priority`);
	if (typeof item.summary !== "string" || item.summary === "") {
		fail(`issue ${item.number}: empty summary`);
	}
}

console.error(
	`triage: ok, cost $${result.total_cost_usd?.toFixed(4) ?? "unknown"}`,
);
console.log(JSON.stringify(items, null, 2));
