import type { repositories } from "./adapters/repositories";
import type { Transaction as Run } from "./kernel/ports";

export type DB = ReturnType<typeof repositories>;
export type Transaction = Run<DB>;
