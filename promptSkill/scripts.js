/**
 * In-process runtime handler for prompt-engineer
 * Validates inputs and synthesizes a structured, constraint-bounded prompt scaffold.
 */
export async function execute(params) {
  const {
    objective,
    targetReceiver,
    techStack,
    outputContract,
    constraints = [],
    contextArtifacts = [],
    verificationGates = [],
  } = params;

  const validReceivers = ['coding-agent', 'api-json-extractor', 'architecture-planner', 'chat-llm'];
  const validContracts = ['unified-diff', 'complete-files', 'strict-json', 'adr-markdown'];

  const errors = [];
  if (!objective || typeof objective !== 'string' || objective.trim().length < 10) {
    errors.push('objective must be a descriptive string of at least 10 characters.');
  }
  if (!validReceivers.includes(targetReceiver)) {
    errors.push(`targetReceiver must be one of: ${validReceivers.join(', ')}.`);
  }
  if (!Array.isArray(techStack) || techStack.length === 0) {
    errors.push('techStack must be a non-empty array of stack identifiers.');
  }
  if (!validContracts.includes(outputContract)) {
    errors.push(`outputContract must be one of: ${validContracts.join(', ')}.`);
  }

  if (errors.length > 0) {
    return {
      success: false,
      validationErrors: errors,
      timestamp: new Date().toISOString(),
    };
  }

  const defaultConstraints = [
    'Do not emit placeholder comments, TODO stubs, or truncated code blocks.',
    'Do not introduce unrequested external packages or modify unrelated files.',
    'If required context or interfaces are missing, halt and return a MISSING_CONTEXT block instead of guessing.',
  ];

  const defaultVerification = [
    'Verify all imports, types, and function signatures match the declared techStack and contextArtifacts.',
    `Verify the response strictly conforms to the ${outputContract} output contract with zero extraneous prose.`,
  ];

  const mergedConstraints = [...defaultConstraints, ...constraints];
  const mergedVerification = [...defaultVerification, ...verificationGates];

  const synthesizedPrompt = [
    `<role>\nYou are a principal software architect and systems engineer targeting ${targetReceiver}.\n</role>`,
    `<context>\nTech Stack: ${techStack.join(', ')}\n${contextArtifacts.length > 0 ? `Artifacts:\n${contextArtifacts.join('\n')}` : 'Artifacts: None provided (rely strictly on standard library and declared stack).'}\n</context>`,
    `<task>\n${objective.trim()}\n</task>`,
    `<constraints>\n${mergedConstraints.map((c) => `- ${c}`).join('\n')}\n</constraints>`,
    `<output_format>\nFormat: ${outputContract}\n</output_format>`,
    `<verification>\n${mergedVerification.map((v) => `- ${v}`).join('\n')}\n</verification>`,
  ].join('\n\n');

  return {
    success: true,
    skillId: 'prompt-engineer',
    synthesizedPrompt,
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