# SPIKE: campaign-fill measurement (throwaway)

Brief: `docs/pm/campaign-fill-spike/BRIEF.md`. Report: `docs/pm/reports/campaign-fill-spike-REPORT.md`.
Nothing in the game imports this folder and `npm test` does not run it. Delete `spike/` at any time.
Needs Ollama with gemma4:12b. Run from the repo root, in order:

    node spike/campaign-fill/probe.mjs         # schema enforcement, context behaviour, pre-send token counts
    node spike/campaign-fill/run.mjs C B A     # the three arms (resumable)
    node spike/campaign-fill/repair.mjs        # the brief's repair probe
    node spike/campaign-fill/repair-extra.mjs  # supplementary repeats
    node spike/campaign-fill/aggregate.mjs     # summary.json and fixtures/
    node spike/campaign-fill/sense.cjs         # signals the validators do not judge

Delete the results-*.jsonl files first to re-measure; `run.mjs` skips finished keys.
