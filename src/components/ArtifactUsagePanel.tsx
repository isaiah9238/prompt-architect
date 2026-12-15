import { useMemo, useState } from 'react';
import { Check, Copy, FileCode2, Braces, ShieldCheck, AlertTriangle } from 'lucide-react';

export interface ArtifactUsagePanelProps {
  compiledPrompt: string;
}

type TargetMode = 'coding-agent' | 'api-json-extractor' | 'general';
type OutputContract = 'strict-json' | 'complete-files' | 'unspecified';

interface ParsedArtifactMeta {
  target: TargetMode;
  outputFormat: OutputContract;
  hasMissingContextRule: boolean;
}

function parseCompiledPrompt(prompt: string): ParsedArtifactMeta {
  const roleMatch = prompt.match(/<role>([\s\S]*?)<\/role>/i);
  const roleText = (roleMatch?.[1] ?? prompt).toLowerCase();

  const formatMatch = prompt.match(/<output_format>([\s\S]*?)<\/output_format>/i);
  const formatText = (formatMatch?.[1] ?? '').toLowerCase();

  let target: TargetMode = 'general';
  if (roleText.includes('coding-agent') || roleText.includes('coding agent')) {
    target = 'coding-agent';
  } else if (
    roleText.includes('api-json-extractor') ||
    roleText.includes('json extractor') ||
    formatText.includes('strict-json')
  ) {
    target = 'api-json-extractor';
  }

  let outputFormat: OutputContract = 'unspecified';
  if (formatText.includes('strict-json')) {
    outputFormat = 'strict-json';
  } else if (formatText.includes('complete-files')) {
    outputFormat = 'complete-files';
  }

  const hasMissingContextRule = /missing_context/i.test(prompt);

  return {
    target,
    outputFormat,
    hasMissingContextRule,
  };
}

export function ArtifactUsagePanel({ compiledPrompt }: ArtifactUsagePanelProps) {
  const [copied, setCopied] = useState(false);
  const [sampleJsonInput, setSampleJsonInput] = useState('');
  const [parseResult, setParseResult] = useState<{
    status: 'idle' | 'valid' | 'invalid';
    detail: string;
  }>({ status: 'idle', detail: '' });

  const meta = useMemo(() => parseCompiledPrompt(compiledPrompt), [compiledPrompt]);

  const handleCopy = async () => {
    if (!compiledPrompt.trim()) return;
    try {
      await navigator.clipboard.writeText(compiledPrompt);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const handleTestJsonParse = () => {
    const trimmed = sampleJsonInput.trim();
    if (!trimmed) {
      setParseResult({
        status: 'invalid',
        detail: 'Paste a raw model response first to verify JSON.parse() without fence stripping.',
      });
      return;
    }

    if (trimmed.startsWith('```')) {
      setParseResult({
        status: 'invalid',
        detail: 'Response starts with markdown code fences (```). strict-json requires raw JSON only.',
      });
      return;
    }

    try {
      const parsed: unknown = JSON.parse(trimmed);
      if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
        setParseResult({
          status: 'invalid',
          detail: 'Parsed JSON is not a top-level object.',
        });
        return;
      }

      const record = parsed as Record<string, unknown>;
      const nodes = record.nodes;
      const edges = record.edges;
      const errorObj = record.error;

      const isGraph = Array.isArray(nodes) && Array.isArray(edges);
      const isError =
        typeof errorObj === 'object' &&
        errorObj !== null &&
        typeof (errorObj as Record<string, unknown>).code === 'string';

      if (!isGraph && !isError) {
        setParseResult({
          status: 'invalid',
          detail:
            'Valid JSON syntax, but root object matches neither a graph ({ nodes, edges }) nor an error ({ error: { code, ... } }).',
        });
        return;
      }

      setParseResult({
        status: 'valid',
        detail:
          Array.isArray(nodes) && Array.isArray(edges)
            ? `Valid JSON object: ${nodes.length} node(s), ${edges.length} edge(s).`
            : `Valid JSON error payload with code "${(errorObj as Record<string, unknown>).code}".`,
      });
    } catch (err) {
      setParseResult({
        status: 'invalid',
        detail: `JSON.parse() failed: ${(err as Error).message}`,
      });
    } 
  };

  const usageSteps =
    meta.target === 'coding-agent'
      ? [
          'Copy the compiled XML artifact and pass it as the system/task prompt to your coding agent.',
          'Supply real target file paths, types, and existing exports alongside the prompt if not already in workspace context.',
          'Run your typecheck and build (for example, pnpm run build) and test edge cases before accepting changes.',
        ]
      : meta.target === 'api-json-extractor'
        ? [
            'Attach the compiled XML artifact as systemInstruction (or system prompt) in your API call.',
            'Send raw input notes or payloads as the user message with zero extra wrapper instructions.',
            'Pass raw model output directly to JSON.parse() and validate schema keys, IDs, cycles, and error codes.',
          ]
        : [
            'Copy the compiled XML artifact into your target model or agent system prompt.',
            'Provide the concrete input payload or repository files expected by <context>.',
            'Check the resulting output against every rule in <verification> before integrating.',
          ];

  return (
    <section aria-label="Artifact usage and validation guide" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          {meta.outputFormat === 'strict-json' ? (
            <Braces className="h-4 w-4" aria-hidden="true" />
          ) : (
            <FileCode2 className="h-4 w-4" aria-hidden="true" />
          )}
          <h3 className="text-sm font-semibold">
            Use &amp; Validate Artifact ({meta.target} · {meta.outputFormat})
          </h3>
        </div>

        <button
          type="button"
          onClick={handleCopy}
          disabled={!compiledPrompt.trim()}
          className="inline-flex items-center gap-1.5 rounded border px-3 py-1.5 text-xs font-medium disabled:opacity-50"
        >
          {copied ? (
            <>
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Copied</span>
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Copy Artifact</span>
            </>
          )}
        </button>
      </div>

      {meta.outputFormat === 'strict-json' && meta.hasMissingContextRule && (
        <div role="alert" className="flex items-start gap-2 rounded border p-3 text-xs">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>
            Prompt contains a <code>MISSING_CONTEXT</code> rule alongside <code>strict-json</code>.
            Route missing or invalid inputs through your JSON error schema so <code>JSON.parse()</code> never fails.
          </span>
        </div>
      )}

      <div className="rounded border p-3 space-y-2">
        <h4 className="text-xs font-semibold uppercase tracking-wide">Target Handoff Steps</h4>
        <ol className="list-decimal space-y-1 pl-5 text-sm">
          {usageSteps.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
      </div>

      <div className="rounded border p-3 space-y-2">
        <div className="flex items-center gap-1.5">
          <ShieldCheck className="h-4 w-4" aria-hidden="true" />
          <h4 className="text-xs font-semibold uppercase tracking-wide">
            JSON &amp; Schema Validation Checklist
          </h4>
        </div>
        <ul className="list-disc space-y-1 pl-5 text-sm">
          <li>Parse raw text with <code>JSON.parse()</code> directly—reject markdown fences or leading/trailing text.</li>
          <li>Verify top-level keys match the success graph or error schema with no unexpected extra properties.</li>
          <li>Confirm edge IDs exist in <code>nodes</code>, no self-loops or cycles exist, and tie-breaking order is deterministic.</li>
        </ul>

        {meta.outputFormat === 'strict-json' && (
          <div className="space-y-2 pt-2">
            <label htmlFor="strict-json-probe" className="block text-xs font-medium">
              Quick Raw JSON Smoke Check
            </label>
            <textarea
              id="strict-json-probe"
              rows={3}
              value={sampleJsonInput}
              onChange={(e) => setSampleJsonInput(e.target.value)}
              placeholder='{"nodes":[],"edges":[]}'
              className="w-full rounded border p-2 font-mono text-xs"
            />
            <button
              type="button"
              onClick={handleTestJsonParse}
              className="rounded border px-3 py-1 text-xs font-medium"
            >
              Test JSON.parse()
            </button>
            {parseResult.status !== 'idle' && (
              <p
                role="status"
                className="text-xs font-medium"
              >
                {parseResult.status === 'valid' ? 'PASS: ' : 'FAIL: '}
                {parseResult.detail}
              </p>
            )}
          </div>
        )}
      </div>
    </section>
  );
}