import "server-only";
import { signToken } from "./auth";
import { toAccount, type AccountRow } from "./http";
import type { Session } from "@/lib/kw/types";

export const session = (r: AccountRow): Session => ({
  token: signToken(r.id, r.token_version),
  account: toAccount(r),
  wrappedVaultKey: r.wrapped_vault_key,
  salt: r.salt,
  iterations: r.iterations,
});

export const MIN_ITER = 100_000;
export const MAX_ITER = 2_000_000;
export const MAX_FAILS = 10;
export const LOCK_MINUTES = 15;
