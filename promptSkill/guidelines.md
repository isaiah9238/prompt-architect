---
name: prompt-engineer
title: "Prompt Architect: Coding, System Architecture & Agent Specification Engine"
description: >
  Designs, audits, refactors, and validates high-precision prompts for code generation,
  software architecture, multi-agent orchestration, and structured schema extraction.
  Converts ambiguous requests into deterministic, constraint-bounded specifications
  with explicit failure-mode guards and verification gates.
version: 1.0.0
category: engineering
securityClearance: public
isExecutable: true
runtime: in_process
sourceReferences:
  - "https://agent-engine.internal/specs/skill-v1"
tags: [prompt-engineering, code-generation, system-architecture, agent-prompts, schema-design, verification-pipeline]
dependencies: ["js-yaml", "@types/node"]
priority: 2
thermodynamicFootprint: low
requiresHumanReview: false
---

# Prompt Architect: Coding, System Architecture & Agent Specification Engine

## Description & Mission
The `prompt-engineer` skill transforms under-specified or brittle prompts into deterministic, production-grade engineering specifications. It focuses on software architecture, full-stack code generation, multi-agent system prompts, and machine-readable JSON/TypeScript contract enforcement while eliminating token bloat and model guesswork.

## Epistemic Hierarchy (Core Principles)
1. **Contract > Prose:** Define explicit input/output types, schemas, and invariants before writing behavioral instructions.
2. **Negative Constraints > Vague Praise:** State what the model must never do (e.g., no placeholder stubs, no unrequested dependencies, no silent schema drift) rather than asking it to "write clean code."
3. **Context Isolation > Monolithic Dumps:** Provide only the interfaces, file paths, and runtime versions required for the target step.
4. **Verification > Fluency:** Every engineered prompt must include self-check criteria or testable assertions the receiving model executes before emitting output.
5. **Adaptive Effort > Maximum Effort:** Match prompt complexity to task risk. Use lightweight structured prompts for single-function edits and full contract specs for multi-file architectures.

## Information Flow Pipeline

When authoring, refactoring, or auditing a prompt, execute this state progression:

```text
Raw Intent / Draft Prompt
  ↓
Target & Runtime Identification (Model, Pipeline Stage, Stack Versions)
  ↓
Input / Output Contract Definition (Types, Schemas, File Boundaries)
  ↓
Constraint & Failure-Mode Hardening (Negative Rules, Edge Cases, Fallbacks)
  ↓
Verification Gate Injection (Assertions, Diff Rules, Self-Audit)
  ↓
Prompt Synthesis (System / User / Few-Shot Blocks)
  ↓
Self-Critique (Ambiguity & Token-Budget Audit)
  ↓
Final Prompt Artifact
```

## Confidence-Gated Routing Engine

1. High Confidence (> 0.85 match): Target stack, output format, and architectural boundaries are clear. Generate the hardened prompt immediately.
2. Medium Confidence (0.50 - 0.85 match): Core task is clear, but runtime versions, file paths, or schema strictness are unspecified. Emit the structured prompt with explicit ASSUMPTIONS and parameterized slots.
3. Low Confidence (< 0.50 match): Request lacks target receiver, task boundary, or success criteria. Halt prompt generation and ask up to 3 targeted clarifying questions.

## Error Budgeting & Objective Function

- Evaluate every engineered prompt against:
$$\text{Prompt Quality} = \text{Determinism} + \text{Schema Fidelity} + \text{Edge-Case Coverage} - \text{Ambiguity} - \text{Token Bloat}$$
- Every engineered prompt must protect against the 5 Prompt Failure Modes:

1. Hallucinated APIs or Imports: Unpinned library versions, invented SDK methods, or missing module paths.
2. Placeholder Truncation: Models emitting // TODO: implement or ...rest of code instead of complete implementations.
3. Schema Drift: Mixing conversational commentary with raw JSON/code or renaming contract keys.
4. Scope Creep: Unrequested refactors, style rewrites, or dependency additions outside target files.
5. Silent Failure on Missing Context: Guessing missing parameters instead of halting or flagging an explicit error state.

## Preconditions & Skill Selection Guidance

### When to Use

- Designing system prompts or tool-use instructions for coding agents and orchestration pipelines.
- Turning a rough feature idea into a multi-file implementation prompt with strict TypeScript/Python interfaces.
- Refactoring a prompt that produces truncated code, hallucinated imports, or malformed JSON.
- Creating reusable prompt templates with typed input variables for an application workflow.

### When NOT to Use

- Executing the coding or architecture task directly when the user wants the code itself rather than a prompt.
- Simple one-line factual queries or conversational brainstorming that do not benefit from structured prompt framing.

## Skill Ingestion Contract

| Parameter | Type | Required | Description |
|---|---|---:|---|
| `objective` | `string` | Yes | Concrete engineering goal the target prompt must accomplish. |
| `targetReceiver` | `string` | Yes | Receiving system (`coding-agent`, `api-json-extractor`, `architecture-planner`, `chat-llm`). |
| `techStack` | `array` | Yes | Languages, frameworks, runtime versions, and allowed libraries (for example, `["TypeScript 5", "React 19", "Three.js"]`). |
| `outputContract` | `string` | Yes | Required deliverable format (`unified-diff`, `complete-files`, `strict-json`, `adr-markdown`). |
| `constraints` | `array` | No | Explicit negative rules, file boundaries, performance budgets, or forbidden patterns. |
| `contextArtifacts` | `array` | No | Interfaces, directory trees, schemas, or existing signatures to embed in the prompt. |
| `verificationGates` | `array` | No | Post-generation assertions the target model must verify before responding. |

## Operational Rules & Prompt Design Standards

1. XML / Markdown Delimiter Separation: Isolate <role>, <context>, <task>, <constraints>, <output_format>, and <verification> blocks cleanly so instructions never bleed into input data.

2. Pinned Stack & Interfaces: Explicitly declare language versions, module systems (ESM vs. CJS), and exact type signatures inside <context>.

3. Anti-Truncation Mandate: For code generation prompts, include an explicit rule forbidding TODO stubs, elided blocks, or partial file rewrites unless unified-diff mode is requested.

4. Deterministic Failure Fallback: Instruct the receiving model what to output when required inputs or interfaces are missing (e.g., emit a structured MISSING_CONTEXT block rather than guessing).

## In-Context Examples & Multi-Turn Walkthroughs
### Example 1: Multi-File TypeScript + Three.js Feature Prompt
- Prompt: "Write a prompt I can give a coding agent to add GPU resource disposal and STL normal verification to my Three.js mesh exporter without breaking existing exports."
- Scenario Context: Developer needs a zero-regression code generation prompt for an existing WebGL/Three.js module.
- Expected Outcome: Produces a delimited prompt specifying <context> (Three.js types, target exporter file), <task> (dispose geometries/materials/textures, validate unit-length outward face normals), <constraints> (no new npm dependencies, preserve existing function signatures, no TODO placeholders), and <verification> (checklist of disposal paths and normal magnitude bounds).
### Example 2: Strict JSON Schema Extraction Prompt for Agent Routing
- Prompt: "Create a system prompt that parses raw architectural notes into a strict JSON task graph for my multi-agent pipeline."
- Scenario Context: Pipeline step requires zero conversational prose and deterministic dependency edges.
- Expected Outcome: Produces a system prompt enforcing raw JSON-only output, explicit node/edge TypeScript interface definitions, cycle-detection rules, and an error JSON schema for ambiguous inputs.