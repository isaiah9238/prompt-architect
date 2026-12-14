import { useState, type SubmitEvent } from "react";
import { validateEngineeredPrompt, type PromptValidationResult } from "./validator";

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

function splitLines(raw: string): string[] {
  return raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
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
        headers: { "Content-Type": "application/json" },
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
        headers: { "Content-Type": "application/json" },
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
    <main className="mx-auto max-w-6xl space-y-6 p-6 text-slate-100">
      <header className="space-y-1">
        <h1 className="text-2xl font-bold tracking-tight">Prompt Architect</h1>
        <p className="text-sm text-slate-400">
          Turn rough requests into structured, verification-gated specifications[cite: 1, 2].
        </p>
      </header>

      <section className="space-y-2 rounded-lg border border-slate-800 bg-slate-900/70 p-4">
        <label htmlFor="raw-idea" className="block text-sm font-medium">
          Quick Idea Expansion (via /api/expand)
        </label>
        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            id="raw-idea"
            type="text"
            value={rawIdea}
            onChange={(e) => setRawIdea(e.target.value)}
            placeholder="e.g., Add a CSV parser with strict error handling and unit tests"
            className="flex-1 rounded border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
          />
          <button
            type="button"
            onClick={handleExpandIdea}
            disabled={isExpanding}
            className="rounded bg-cyan-600 px-4 py-2 text-sm font-medium text-white hover:bg-cyan-500 disabled:opacity-50"
          >
            {isExpanding ? "Expanding..." : "Expand Spec"}
          </button>
        </div>
      </section>

      {errors.length > 0 && (
        <div className="rounded-lg border border-red-700 bg-red-950/60 p-4 text-sm text-red-200">
          <p className="font-semibold">Validation / Request Errors:</p>
          <ul className="mt-1 list-disc pl-5">
            {errors.map((err) => (
              <li key={err}>{err}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <form
          onSubmit={handleCompile}
          className="space-y-4 rounded-lg border border-slate-800 bg-slate-900/70 p-4"
        >
          <div>
            <label htmlFor="objective" className="block text-sm font-medium">
              Objective (required, min 10 chars)
            </label>
            <textarea
              id="objective"
              rows={3}
              value={objective}
              onChange={(e) => setObjective(e.target.value)}
              placeholder="Describe the exact engineering outcome required..."
              className="mt-1 w-full rounded border border-slate-700 bg-slate-950 p-2.5 text-sm"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="target-receiver" className="block text-sm font-medium">
                Target Receiver
              </label>
              <select
                id="target-receiver"
                value={targetReceiver}
                onChange={(e) => setTargetReceiver(e.target.value as TargetReceiver)}
                className="mt-1 w-full rounded border border-slate-700 bg-slate-950 p-2 text-sm"
              >
                <option value="coding-agent">coding-agent</option>
                <option value="api-json-extractor">api-json-extractor</option>
                <option value="architecture-planner">architecture-planner</option>
                <option value="chat-llm">chat-llm</option>
              </select>
            </div>

            <div>
              <label htmlFor="output-contract" className="block text-sm font-medium">
                Output Contract
              </label>
              <select
                id="output-contract"
                value={outputContract}
                onChange={(e) => setOutputContract(e.target.value as OutputContract)}
                className="mt-1 w-full rounded border border-slate-700 bg-slate-950 p-2 text-sm"
              >
                <option value="complete-files">complete-files</option>
                <option value="unified-diff">unified-diff</option>
                <option value="strict-json">strict-json</option>
                <option value="adr-markdown">adr-markdown</option>
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="tech-stack" className="block text-sm font-medium">
              Tech Stack (comma-separated, required)
            </label>
            <input
              id="tech-stack"
              type="text"
              value={techStackText}
              onChange={(e) => setTechStackText(e.target.value)}
              className="mt-1 w-full rounded border border-slate-700 bg-slate-950 p-2 text-sm"
            />
          </div>

          <div>
            <label htmlFor="constraints" className="block text-sm font-medium">
              Extra Constraints (one per line)
            </label>
            <textarea
              id="constraints"
              rows={2}
              value={constraintsText}
              onChange={(e) => setConstraintsText(e.target.value)}
              className="mt-1 w-full rounded border border-slate-700 bg-slate-950 p-2 text-sm"
            />
          </div>

          <div>
            <label htmlFor="context-artifacts" className="block text-sm font-medium">
              Context Artifacts / Types / Paths (one per line)
            </label>
            <textarea
              id="context-artifacts"
              rows={2}
              value={contextArtifactsText}
              onChange={(e) => setContextArtifactsText(e.target.value)}
              className="mt-1 w-full rounded border border-slate-700 bg-slate-950 p-2 text-sm"
            />
          </div>

          <div>
            <label htmlFor="verification-gates" className="block text-sm font-medium">
              Verification Gates (one per line)
            </label>
            <textarea
              id="verification-gates"
              rows={2}
              value={verificationGatesText}
              onChange={(e) => setVerificationGatesText(e.target.value)}
              className="mt-1 w-full rounded border border-slate-700 bg-slate-950 p-2 text-sm"
            />
          </div>

          <button
            type="submit"
            disabled={isCompiling}
            className="w-full rounded bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-500 disabled:opacity-50"
          >
            {isCompiling ? "Compiling..." : "Compile Prompt"}
          </button>
        </form>

        <section className="space-y-3 rounded-lg border border-slate-800 bg-slate-900/70 p-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold">Synthesized Prompt Artifact</h2>
            <button
              type="button"
              onClick={handleCopy}
              disabled={!synthesizedPrompt}
              className="rounded border border-slate-700 px-3 py-1 text-xs hover:bg-slate-800 disabled:opacity-40"
            >
              {copied ? "Copied" : "Copy"}
            </button>
          </div>

          <textarea
            rows={16}
            value={synthesizedPrompt}
            onChange={(e) => handleManualPromptChange(e.target.value)}
            placeholder="Compiled <role>, <context>, <task>, <constraints>, <output_format>, and <verification> blocks will appear here..."
            className="w-full rounded border border-slate-700 bg-slate-950 p-3 font-mono text-xs leading-relaxed"
          />

          {validation && (
            <div className="space-y-2 rounded border border-slate-800 bg-slate-950 p-3 text-xs">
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
    </main>
  );
}

export default App;