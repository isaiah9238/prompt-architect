import { useState, type SubmitEvent } from "react";
import { validateEngineeredPrompt, type PromptValidationResult } from "./validator";
import { ArtifactUsagePanel } from "./components/ArtifactUsagePanel";
import "./App.css";
import { ArtifactExecutePanel } from "./components/ArtifactExecutePanel";

type TargetReceiver =
  | "coding-agent"
  | "api-json-extractor"
  | "architecture-planner"
  | "chat-llm";

type OutputContract =
  | "unified-diff"
  | "complete-files"
  | "strict-json"
  | "adr-markdown";

interface CompileSuccessResponse {
  success: true;
  skillId: "prompt-engineer";
  synthesizedPrompt: string;
  validation: PromptValidationResult;
  metadata: {
    targetReceiver: TargetReceiver;
    outputContract: OutputContract;
    stackCount: number;
    constraintCount: number;
    verificationCount: number;
  };
  validatedAt: string;
}

interface CompileErrorResponse {
  success: false;
  validationErrors: string[];
  timestamp: string;
}

const RECEIVER_HELP: Record<TargetReceiver, string> = {
  "coding-agent": "Autonomous IDE/CLI agent editing repo files and running checks.",
  "api-json-extractor": "Deterministic backend call returning structured data only.",
  "architecture-planner": "System designer producing specs, boundaries, and trade-offs.",
  "chat-llm": "Interactive assistant explaining steps or reviewing decisions.",
};

const CONTRACT_HELP: Record<OutputContract, string> = {
  "complete-files": "Outputs full, ready-to-save files with zero omitted blocks.",
  "unified-diff": "Outputs git-compatible patch hunks for targeted edits.",
  "strict-json": "Outputs raw valid JSON matching your schema, no prose.",
  "adr-markdown": "Outputs a structured Architecture Decision Record in Markdown.",
};

function splitLines(raw: string): string[] {
  return raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
}

function FieldLabel({
  htmlFor,
  title,
  tag,
  tip,
}: {
  htmlFor: string;
  title: string;
  tag?: string;
  tip: string;
}) {
  return (
    <div className="mb-1.5 flex items-center justify-between gap-2">
      <label htmlFor={htmlFor} className="pa-label !mb-0 flex items-center gap-1.5">
        <span>{title}</span>
        {tag && <span className="text-xs font-normal text-slate-400">({tag})</span>}
      </label>
      <span
        title={tip}
        className="cursor-help rounded border border-slate-700/80 bg-slate-900 px-1.5 py-0.5 text-[11px] leading-none text-slate-400 hover:border-cyan-500/60 hover:text-cyan-300"
      >
        ?
      </span>
    </div>
  );
}

export function App() {
  const [rawIdea, setRawIdea] = useState("");
  const [objective, setObjective] = useState("");
  const [targetReceiver, setTargetReceiver] = useState<TargetReceiver>("coding-agent");
  const [techStackText, setTechStackText] = useState("TypeScript, React, Vite, Express");
  const [outputContract, setOutputContract] = useState<OutputContract>("complete-files");
  const [constraintsText, setConstraintsText] = useState("");
  const [contextArtifactsText, setContextArtifactsText] = useState("");
  const [verificationGatesText, setVerificationGatesText] = useState("");

  const [synthesizedPrompt, setSynthesizedPrompt] = useState("");
  const [validation, setValidation] = useState<PromptValidationResult | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [isExpanding, setIsExpanding] = useState(false);
  const [isCompiling, setIsCompiling] = useState(false);
  const [copied, setCopied] = useState(false);

  async function handleExpandIdea() {
    if (rawIdea.trim().length < 4) {
      setErrors(["Enter a rough idea of at least 4 characters before expanding."]);
      return;
    }

    setIsExpanding(true);
    setErrors([]);

    try {
      const response = await fetch("/api/expand", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${import.meta.env.VITE_AUTH_BEARER_TOKEN}`,
        },
        body: JSON.stringify({ rawIdea: rawIdea.trim() }),
      });

      const data = (await response.json()) as {
        error?: string;
        expandedSpec?: Partial<{
          objective: string;
          targetReceiver: TargetReceiver;
          techStack: string[];
          outputContract: OutputContract;
          constraints: string[];
          contextArtifacts: string[];
          verificationGates: string[];
        }>;
        compiled?: CompileSuccessResponse | CompileErrorResponse;
      };

      if (!response.ok || data.error) {
        setErrors([data.error ?? "Failed to expand idea via /api/expand."]);
        return;
      }

      if (data.expandedSpec) {
        if (data.expandedSpec.objective) setObjective(data.expandedSpec.objective);
        if (data.expandedSpec.targetReceiver) setTargetReceiver(data.expandedSpec.targetReceiver);
        if (Array.isArray(data.expandedSpec.techStack) && data.expandedSpec.techStack.length > 0) {
          setTechStackText(data.expandedSpec.techStack.join(", "));
        }
        if (data.expandedSpec.outputContract) setOutputContract(data.expandedSpec.outputContract);
        if (Array.isArray(data.expandedSpec.constraints)) {
          setConstraintsText(data.expandedSpec.constraints.join("\n"));
        }
        if (Array.isArray(data.expandedSpec.contextArtifacts)) {
          setContextArtifactsText(data.expandedSpec.contextArtifacts.join("\n"));
        }
        if (Array.isArray(data.expandedSpec.verificationGates)) {
          setVerificationGatesText(data.expandedSpec.verificationGates.join("\n"));
        }
      }

      if (data.compiled?.success) {
        setSynthesizedPrompt(data.compiled.synthesizedPrompt);
        setValidation(data.compiled.validation);
      }
    } catch (err) {
      setErrors([err instanceof Error ? err.message : "Network error calling /api/expand."]);
    } finally {
      setIsExpanding(false);
    }
  }

  async function handleCompile(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    setIsCompiling(true);
    setErrors([]);
    setCopied(false);

    const payload = {
      objective: objective.trim(),
      targetReceiver,
      techStack: techStackText
        .split(",")
        .map((item) => item.trim())
        .filter((item) => item.length > 0),
      outputContract,
      constraints: splitLines(constraintsText),
      contextArtifacts: splitLines(contextArtifactsText),
      verificationGates: splitLines(verificationGatesText),
    };

    try {
      const response = await fetch("/api/compile", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${import.meta.env.VITE_AUTH_BEARER_TOKEN}`,
        },
        body: JSON.stringify(payload),
      });

      const data = (await response.json()) as CompileSuccessResponse | CompileErrorResponse;
      if (!data.success) {
        setErrors(data.validationErrors);
        return;
      }

      setSynthesizedPrompt(data.synthesizedPrompt);
      setValidation(data.validation);
    } catch (err) {
      setErrors([err instanceof Error ? err.message : "Network error calling /api/compile."]);
    } finally {
      setIsCompiling(false);
    }
  }

  function handleManualPromptChange(nextValue: string) {
    setSynthesizedPrompt(nextValue);
    setCopied(false);
    setValidation(validateEngineeredPrompt(nextValue));
  }

  async function handleCopy() {
    if (!synthesizedPrompt) return;
    await navigator.clipboard.writeText(synthesizedPrompt);
    setCopied(true);
  }

  return (
    <main className="pa-shell space-y-4">
      <header className="space-y-0.5">
        <h1 className="text-2xl font-bold tracking-tight text-slate-100">Prompt Architect</h1>
        <p className="text-sm text-slate-400">
          Turn rough requests into structured, verification-gated specifications.
        </p>
      </header>

      <section className="pa-panel">
        <FieldLabel
          htmlFor="raw-idea"
          title="Quick Idea Expansion"
          tag="optional · /api/expand"
          tip="Type a plain-English goal and click Expand Spec to auto-populate all fields via Gemini."
        />
        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            id="raw-idea"
            type="text"
            value={rawIdea}
            onChange={(e) => setRawIdea(e.target.value)}
            placeholder="e.g., Add a CSV parser with strict error handling and unit tests"
            className="pa-input flex-1"
          />
          <button
            type="button"
            onClick={handleExpandIdea}
            disabled={isExpanding}
            className="rounded-lg bg-cyan-600 px-4 py-2 text-sm font-medium text-white hover:bg-cyan-500 disabled:opacity-50"
          >
            {isExpanding ? "Expanding..." : "Expand Spec"}
          </button>
        </div>
      </section>

      {errors.length > 0 && (
        <div className="rounded-lg border border-red-700 bg-red-950/60 p-3 text-sm text-red-200">
          <p className="font-semibold">Validation / Request Errors:</p>
          <ul className="mt-1 list-disc pl-5">
            {errors.map((err) => (
              <li key={err}>{err}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <form onSubmit={handleCompile} className="pa-panel space-y-3">
          <div>
            <FieldLabel
              htmlFor="objective"
              title="Objective"
              tag="required"
              tip="Populates <task>. State the exact deliverable, inputs, and behavior (min 10 chars)."
            />
            <input
              id="objective"
              type="text"
              value={objective}
              onChange={(e) => setObjective(e.target.value)}
              placeholder="Build a typed Express middleware that validates JWT bearer tokens..."
              className="pa-input"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <FieldLabel
                htmlFor="target-receiver"
                title="Target Receiver"
                tip={RECEIVER_HELP[targetReceiver]}
              />
              <select
                id="target-receiver"
                value={targetReceiver}
                onChange={(e) => setTargetReceiver(e.target.value as TargetReceiver)}
                title={RECEIVER_HELP[targetReceiver]}
                className="pa-select"
              >
                <option value="coding-agent">coding-agent</option>
                <option value="api-json-extractor">api-json-extractor</option>
                <option value="architecture-planner">architecture-planner</option>
                <option value="chat-llm">chat-llm</option>
              </select>
            </div>

            <div>
              <FieldLabel
                htmlFor="output-contract"
                title="Output Contract"
                tip={CONTRACT_HELP[outputContract]}
              />
              <select
                id="output-contract"
                value={outputContract}
                onChange={(e) => setOutputContract(e.target.value as OutputContract)}
                title={CONTRACT_HELP[outputContract]}
                className="pa-select"
              >
                <option value="complete-files">complete-files</option>
                <option value="unified-diff">unified-diff</option>
                <option value="strict-json">strict-json</option>
                <option value="adr-markdown">adr-markdown</option>
              </select>
            </div>
          </div>

          <div>
            <FieldLabel
              htmlFor="tech-stack"
              title="Tech Stack"
              tag="required · comma-separated"
              tip="Languages, frameworks, and libraries used to lock APIs and imports in <context>."
            />
            <input
              id="tech-stack"
              type="text"
              value={techStackText}
              onChange={(e) => setTechStackText(e.target.value)}
              className="pa-input"
            />
          </div>

          <div>
            <FieldLabel
              htmlFor="constraints"
              title="Extra Constraints"
              tag="optional · one per line"
              tip="Hard guardrails appended to <constraints> alongside default anti-stub rules."
            />
            <textarea
              id="constraints"
              rows={1}
              value={constraintsText}
              onChange={(e) => setConstraintsText(e.target.value)}
              placeholder="Do not add third-party dependencies"
              className="pa-textarea"
            />
          </div>

          <div>
            <FieldLabel
              htmlFor="context-artifacts"
              title="Context Artifacts / Types / Paths"
              tag="optional · one per line"
              tip="Existing file paths, interfaces, or schemas the receiver must match without inventing names."
            />
            <textarea
              id="context-artifacts"
              rows={1}
              value={contextArtifactsText}
              onChange={(e) => setContextArtifactsText(e.target.value)}
              placeholder="src/validator.ts (exports validateEngineeredPrompt)"
              className="pa-textarea"
            />
          </div>

          <div>
            <FieldLabel
              htmlFor="verification-gates"
              title="Verification Gates"
              tag="optional · one per line"
              tip="Self-check assertions the model must verify inside <verification> before finishing."
            />
            <textarea
              id="verification-gates"
              rows={1}
              value={verificationGatesText}
              onChange={(e) => setVerificationGatesText(e.target.value)}
              placeholder="All functions have explicit return types and pass tsc --noEmit"
              className="pa-textarea"
            />
          </div>

          <button
            type="submit"
            disabled={isCompiling}
            className="w-full rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-emerald-500 disabled:opacity-50"
          >
            {isCompiling ? "Compiling..." : "Compile Prompt"}
          </button>
        </form>

        <section className="pa-panel flex flex-col space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-semibold text-slate-100">Synthesized Prompt Artifact</h2>
              <span
                title="Editable XML output—manual edits re-run structural validation live."
                className="cursor-help rounded border border-slate-700/80 bg-slate-900 px-1.5 py-0.5 text-[11px] leading-none text-slate-400 hover:border-cyan-500/60 hover:text-cyan-300"
              >
                ?
              </span>
            </div>
            <button
              type="button"
              onClick={handleCopy}
              disabled={!synthesizedPrompt}
              className="rounded-lg border border-slate-700 px-3 py-1 text-xs text-slate-200 hover:bg-slate-800 disabled:opacity-40"
            >
              {copied ? "Copied" : "Copy"}
            </button>
          </div>

          <textarea
            rows={16}
            value={synthesizedPrompt}
            onChange={(e) => handleManualPromptChange(e.target.value)}
            placeholder="Compiled <role>, <context>, <task>, <constraints>, <output_format>, and <verification> blocks will appear here..."
            className="pa-textarea pa-code-output flex-1"
          />

          {validation && (
            <div className="space-y-1.5 rounded-lg border border-slate-800 bg-slate-950 p-3 text-xs">
              <div className="font-semibold">
                Structural Status:{" "}
                <span className={validation.valid ? "text-emerald-400" : "text-amber-400"}>
                  {validation.valid ? "Valid" : "Needs Attention"}
                </span>
              </div>

              {validation.issues.length > 0 && (
                <ul className="list-disc pl-4 text-red-300">
                  {validation.issues.map((issue) => (
                    <li key={issue}>{issue}</li>
                  ))}
                </ul>
              )}

              {validation.warnings.length > 0 && (
                <ul className="list-disc pl-4 text-amber-300">
                  {validation.warnings.map((warning) => (
                    <li key={warning}>{warning}</li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </section>
      </div>

      {synthesizedPrompt && (
        <section className="pa-panel space-y-6">
          <ArtifactUsagePanel compiledPrompt={synthesizedPrompt} />
          <ArtifactExecutePanel
            compiledPrompt={synthesizedPrompt}
            outputContract={outputContract}
          />
        </section>
      )}
    </main>
  );
}

export default App;