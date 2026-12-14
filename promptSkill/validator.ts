export interface PromptValidationResult {
  valid: boolean;
  issues: string[];
  warnings: string[];
}

export function validateEngineeredPrompt(promptText: string): PromptValidationResult {
  const issues: string[] = [];
  const warnings: string[] = [];

  if (!promptText || promptText.trim().length < 80) {
    issues.push('Engineered prompt is too short to contain complete context, constraints, and output format.');
  }

  const requiredBlocks = ['<task>', '<constraints>', '<output_format>'];
  for (const block of requiredBlocks) {
    if (!promptText.includes(block)) {
      issues.push(`Missing required structural delimiter block: ${block}`);
    }
  }

  if (!promptText.includes('<verification>')) {
    warnings.push('Prompt lacks a <verification> gate. Adding self-check assertions improves output determinism.');
  }

  if (/TODO|fill in|insert here/i.test(promptText)) {
    warnings.push('Prompt contains placeholder phrasing that may trigger incomplete model outputs.');
  }

  return {
    valid: issues.length === 0,
    issues,
    warnings,
  };
}