import { useState } from "react";
import { Play, Copy, Check, Braces } from "lucide-react";

export interface ArtifactExecutePanelProps {
  compiledPrompt: string;
  outputContract: string;
}

export function ArtifactExecutePanel({
  compiledPrompt,
  outputContract,
}: ArtifactExecutePanelProps) {
  const [inputPayload, setInputPayload] = useState("");
  const [executionOutput, setExecutionOutput] = useState("");
  const [execError, setExecError] = useState<string | null>(null);
  const [isRunning, setIsRunning] = useState(false);
  const [copiedOutput, setCopiedOutput] = useState(false);
  const [jsonCheck, setJsonCheck] = useState<string | null>(null);

  async function handleRunArtifact() {
    if (!compiledPrompt.trim()) return;
    setIsRunning(true);
    setExecError(null);
    setJsonCheck(null);
    setCopiedOutput(false);

    try {
      const response = await fetch("/api/execute", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${import.meta.env.VITE_AUTH_BEARER_TOKEN}`,
        },
        body: JSON.stringify({
          compiledPrompt,
          inputPayload,
          outputContract,
        }),
      });

      const data = (await response.json()) as {
        success?: boolean;
        outputText?: string;
        error?: string;
      };

      if (!response.ok || !data.success || typeof data.outputText !== "string") {
        setExecError(data.error ?? "Execution failed.");
        return;
      }

      setExecutionOutput(data.outputText);

      if (outputContract === "strict-json") {
        try {
          JSON.parse(data.outputText);
          setJsonCheck("PASS: Output parsed cleanly with JSON.parse().");
        } catch (parseErr) {
          setJsonCheck(
            `FAIL: JSON.parse() threw — ${
              parseErr instanceof Error ? parseErr.message : "invalid JSON"
            }`
          );
        }
      }
    } catch (err) {
      setExecError(err instanceof Error ? err.message : "Network error calling /api/execute.");
    } finally {
      setIsRunning(false);
    }
  }

  async function handleCopyOutput() {
    if (!executionOutput) return;
    await navigator.clipboard.writeText(executionOutput);
    setCopiedOutput(true);
    window.setTimeout(() => setCopiedOutput(false), 1800);
  }

  return (
    <section aria-label="Execute compiled prompt artifact" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-slate-100">
          Run Artifact ({outputContract})
        </h3>
        <button
          type="button"
          onClick={handleRunArtifact}
          disabled={isRunning || !compiledPrompt.trim()}
          className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-cyan-500 disabled:opacity-50"
        >
          <Play className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{isRunning ? "Running..." : "Run Artifact"}</span>
        </button>
      </div>

      <div>
        <label htmlFor="artifact-input-payload" className="pa-label">
          Input Payload / Notes (sent as user message)
        </label>
        <textarea
          id="artifact-input-payload"
          rows={3}
          value={inputPayload}
          onChange={(e) => setInputPayload(e.target.value)}
          placeholder="Paste raw architectural notes, sample data, or extra context for the model to process..."
          className="pa-textarea"
        />
      </div>

      {execError && (
        <div className="rounded-lg border border-red-700 bg-red-950/60 p-3 text-xs text-red-200">
          {execError}
        </div>
      )}

      {jsonCheck && (
        <div className="flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-950 p-2.5 text-xs text-slate-200">
          <Braces className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{jsonCheck}</span>
        </div>
      )}

      {executionOutput && (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-400">Generated Result</span>
            <button
              type="button"
              onClick={handleCopyOutput}
              className="inline-flex items-center gap-1 rounded border border-slate-700 px-2.5 py-1 text-xs text-slate-200 hover:bg-slate-800"
            >
              {copiedOutput ? (
                <>
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Copy Result</span>
                </>
              )}
            </button>
          </div>
          <pre className="max-h-96 overflow-auto rounded-lg border border-slate-800 bg-slate-950 p-3 font-mono text-xs text-slate-100 whitespace-pre-wrap">
            {executionOutput}
          </pre>
        </div>
      )}
    </section>
  );
}