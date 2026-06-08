export class AppError extends Error {
  statusCode: number;

  constructor(message: string, statusCode = 400) {
    super(message);
    this.name = "AppError";
    this.statusCode = statusCode;
  }
}

export function errorMessage(error: unknown): string {
  if (error instanceof Error) {
    return error.message;
  }
  if (typeof error === "string") {
    return error;
  }
  return "Unexpected error";
}

export function isDiskSpaceError(error: unknown): boolean {
  return error instanceof Error && "code" in error && (error as NodeJS.ErrnoException).code === "ENOSPC";
}

export function isPermissionError(error: unknown): boolean {
  return error instanceof Error && "code" in error && ["EACCES", "EPERM"].includes(String((error as NodeJS.ErrnoException).code));
}
