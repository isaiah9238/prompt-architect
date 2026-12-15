import "dotenv/config";
import cors from "cors";
import express, { type Request, type Response } from "express";
import { GoogleGenAI, Type, type Schema } from "@google/genai";
import { validateEngineeredPrompt, type PromptValidationResult } from "../src/validator.ts";
import { bearerAuthMiddleware } from "./authMiddleware.ts";

const app = express();
const PORT = Number(process.env.PORT ?? 3001);
const DEFAULT_MODEL = process.env.GEMINI_MODEL ?? "gemini-3.8-flash";

app.get("/api/health", (_req: Request, res: Response) => {
  res.json({
    ok: true,
    service: "prompt-architect-server",
    hasApiKey: Boolean(process.env.GEMINI_API_KEY),
  });
});

app.use(cors());
app.use(express.json({ limit: "1mb" }));
app.use("/api", bearerAuthMiddleware);

export type TargetReceiver =
  | "coding-agent"
  | "api-json-extractor"
  | "architecture-planner"
  | "chat-llm";

export type OutputContract =
  | "unified-diff"
  | "complete-files"
  | "strict-json"
  | "adr-markdown";

export interface CompilePromptInput {
  objective: string;
  targetReceiver: TargetReceiver;
  techStack: string[];
  outputContract: OutputContract;
  constraints?: string[];
  contextArtifacts?: string[];
  verificationGates?: string[];
}

export interface CompilePromptSuccess {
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

export interface CompilePromptFailure {
  success: false;
  validationErrors: string[];
  timestamp: string;
}

const VALID_RECEIVERS: readonly TargetReceiver[] = [
  "coding-agent",
  "api-json-extractor",
  "architecture-planner",
  "chat-llm",
];

const VALID_CONTRACTS: readonly OutputContract[] = [
  "unified-diff",
  "complete-files",
  "strict-json",
  "adr-markdown",
];

function isTargetReceiver(value: unknown): value is TargetReceiver {
  return typeof value === "string" && (VALID_RECEIVERS as readonly string[]).includes(value);
}

function isOutputContract(value: unknown): value is OutputContract {
  return typeof value === "string" && (VALID_CONTRACTS as readonly string[]).includes(value);
}

function toStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === "string" && item.trim().length > 0);
}

export function compilePromptSpec(raw: unknown): CompilePromptSuccess | CompilePromptFailure {
  const input = (typeof raw === "object" && raw !== null ? raw : {}) as Record<string, unknown>;

  const objective = typeof input.objective === "string" ? input.objective.trim() : "";
  const targetReceiver = input.targetReceiver;
  const techStack = toStringArray(input.techStack);
  const outputContract = input.outputContract;
  const constraints = toStringArray(input.constraints);
  const contextArtifacts = toStringArray(input.contextArtifacts);
  const verificationGates = toStringArray(input.verificationGates);

  const errors: string[] = [];
  if (objective.length < 10) {
    errors.push("objective must be a descriptive string of at least 10 characters.");
  }
  if (!isTargetReceiver(targetReceiver)) {
    errors.push(`targetReceiver must be one of: ${VALID_RECEIVERS.join(", ")}.`);
  }
  if (techStack.length === 0) {
    errors.push("techStack must be a non-empty array of stack identifiers.");
  }
  if (!isOutputContract(outputContract)) {
    errors.push(`outputContract must be one of: ${VALID_CONTRACTS.join(", ")}.`);
  }

  if (errors.length > 0 || !isTargetReceiver(targetReceiver) || !isOutputContract(outputContract)) {
    return {
      success: false,
      validationErrors: errors,
      timestamp: new Date().toISOString(),
    };
  }

  const defaultConstraints = [
    "Do not emit placeholder comments, TODO stubs, or truncated code blocks.",
    "Do not introduce unrequested external packages or modify unrelated files.",
    "If required context or interfaces are missing, halt and return a MISSING_CONTEXT block instead of guessing.",
  ];

  const defaultVerification = [
    "Verify all imports, types, and function signatures match the declared techStack and contextArtifacts.",
    `Verify the response strictly conforms to the ${outputContract} output contract with zero extraneous prose.`,
  ];

  const mergedConstraints = [...defaultConstraints, ...constraints];
  const mergedVerification = [...defaultVerification, ...verificationGates];

  const synthesizedPrompt = [
    `<role>\nYou are a principal software architect and systems engineer targeting ${targetReceiver}.\n</role>`,
    `<context>\nTech Stack: ${techStack.join(", ")}\n${
      contextArtifacts.length > 0
        ? `Artifacts:\n${contextArtifacts.join("\n")}`
        : "Artifacts: None provided (rely strictly on standard library and declared stack)."
    }\n</context>`,
    `<task>\n${objective}\n</task>`,
    `<constraints>\n${mergedConstraints.map((c) => `- ${c}`).join("\n")}\n</constraints>`,
    `<output_format>\nFormat: ${outputContract}\n</output_format>`,
    `<verification>\n${mergedVerification.map((v) => `- ${v}`).join("\n")}\n</verification>`,
  ].join("\n\n");

  const validation = validateEngineeredPrompt(synthesizedPrompt);

  return {
    success: true,
    skillId: "prompt-engineer",
    synthesizedPrompt,
    validation,
    metadata: {
      targetReceiver,
      outputContract,
      stackCount: techStack.length,
      constraintCount: mergedConstraints.length,
      verificationCount: mergedVerification.length,
    },
    validatedAt: new Date().toISOString(),
  };
}

function getGenAIClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not configured in the environment.");
  }
  return new GoogleGenAI({ apiKey });
}

const expandResponseSchema: Schema = {
  type: Type.OBJECT,
  properties: {
    objective: { type: Type.STRING },
    targetReceiver: {
      type: Type.STRING,
      enum: ["coding-agent", "api-json-extractor", "architecture-planner", "chat-llm"],
    },
    techStack: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
    outputContract: {
      type: Type.STRING,
      enum: ["unified-diff", "complete-files", "strict-json", "adr-markdown"],
    },
    constraints: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
    contextArtifacts: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
    verificationGates: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
  },
  required: ["objective", "targetReceiver", "techStack", "outputContract"],
};

app.post("/api/compile", (req: Request, res: Response) => {
  const result = compilePromptSpec(req.body);
  if (!result.success) {
    res.status(400).json(result);
    return;
  }
  res.json(result);
});

app.post("/api/validate", (req: Request, res: Response) => {
  const promptText = typeof req.body?.promptText === "string" ? req.body.promptText : "";
  const validation = validateEngineeredPrompt(promptText);
  res.json(validation);
});

app.post("/api/expand", async (req: Request, res: Response) => {
  const rawIdea = typeof req.body?.rawIdea === "string" ? req.body.rawIdea.trim() : "";
  const model =
    typeof req.body?.model === "string" && req.body.model.trim().length > 0
      ? req.body.model.trim()
      : DEFAULT_MODEL;

  if (rawIdea.length < 4) {
    res.status(400).json({ error: "rawIdea must be at least 4 characters." });
    return;
  }

  try {
    const ai = getGenAIClient();
    const response = await ai.models.generateContent({
      model,
      contents: `Convert this rough engineering request into structured prompt-engineer parameters without inventing unstated file paths or fake APIs:\n\n${rawIdea}`,
      config: {
        systemInstruction:
          "You convert rough developer intents into strict prompt-engineer specification fields. Keep objective clear and actionable, pick the best targetReceiver and outputContract, and list concrete constraints and verificationGates.",
        responseMimeType: "application/json",
        responseSchema: expandResponseSchema,
      },
    });

    if (!response.text) {
      res.status(502).json({ error: "Model returned an empty response." });
      return;
    }

    const parsedSpec = JSON.parse(response.text) as unknown;
    const compiled = compilePromptSpec(parsedSpec);

    res.json({
      expandedSpec: parsedSpec,
      compiled,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to expand prompt spec.";
    res.status(500).json({ error: message });
  }
});

app.post("/api/execute", async (req: Request, res: Response) => {
  try {
    const { compiledPrompt, inputPayload, outputContract } = req.body as {
      compiledPrompt?: string;
      inputPayload?: string;
      outputContract?: string;
    };

    if (!compiledPrompt || !compiledPrompt.trim()) {
      res.status(400).json({ error: "compiledPrompt is required." });
      return;
    }

    const ai = getGenAIClient();
    const userContent =
      inputPayload && inputPayload.trim().length > 0
        ? inputPayload.trim()
        : "Execute the instructions in your system prompt now.";

    const response = await ai.models.generateContent({
      model: process.env.GEMINI_EXEC_MODEL || DEFAULT_MODEL,
      contents: userContent,
      config: {
        systemInstruction: compiledPrompt,
        ...(outputContract === "strict-json"
          ? { responseMimeType: "application/json" }
          : {}),
      },
    });

    const outputText = response.text ?? "";
    res.json({
      success: true,
      outputText,
      executedAt: new Date().toISOString(),
    });
  } catch (err) {
    res.status(500).json({
      success: false,
      error: err instanceof Error ? err.message : "Failed to execute prompt artifact.",
    });
  }
});  

app.listen(PORT, () => {
  console.log(`prompt-architect API listening on http://localhost:${PORT}`);
});