export class ToolValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ToolValidationError";
  }
}

export function requireString(input: Record<string, unknown>, key: string): string {
  const val = input[key];
  if (typeof val !== "string" || val.length === 0) {
    throw new ToolValidationError(`"${key}" must be a non-empty string`);
  }
  return val;
}

export function requireOptionalString(
  input: Record<string, unknown>,
  key: string
): string | undefined {
  const val = input[key];
  if (val === undefined || val === null) return undefined;
  if (typeof val !== "string") {
    throw new ToolValidationError(`"${key}" must be a string`);
  }
  return val;
}

export function requireNumber(input: Record<string, unknown>, key: string): number {
  const val = input[key];
  if (typeof val !== "number") {
    throw new ToolValidationError(`"${key}" must be a number`);
  }
  return val;
}
