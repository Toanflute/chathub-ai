function prismaErrorCode(error: unknown) {
  return error && typeof error === "object" && "code" in error && typeof error.code === "string" ? error.code : null;
}

export function isPrismaNotFoundError(error: unknown) {
  return prismaErrorCode(error) === "P2025";
}

export function isPrismaTableMissingError(error: unknown) {
  return prismaErrorCode(error) === "P2021";
}

export function isPrismaConflictError(error: unknown) {
  return prismaErrorCode(error) === "P2002";
}

export function isPrismaTransactionConflictError(error: unknown) {
  return prismaErrorCode(error) === "P2034";
}

export function isDatabaseUnavailableError(error: unknown) {
  const code = prismaErrorCode(error);
  return Boolean(code && ["P1001", "P1003", "P1012", "P2021", "P2022", "P2024", "P2037"].includes(code));
}
