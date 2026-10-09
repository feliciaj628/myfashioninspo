// Upstash Redis over its REST API. One small client shared by daily limits, accounts and image
// credits; it works from Cloudflare Workers since it's plain fetch.

import { setting, type Env } from './env.js';

export type RedisArg = string | number;

export interface Redis {
  /** Runs commands in order in one round trip (not atomic; use an EVAL script for that). */
  pipeline(commands: RedisArg[][]): Promise<unknown[]>;
  /** A single command. */
  command(...args: RedisArg[]): Promise<unknown>;
}

/** The client, or null when Redis isn't configured. */
export function redis(env: Env): Redis | null {
  const url = setting(env, 'UPSTASH_REDIS_REST_URL')?.replace(/\/$/, '');
  const token = setting(env, 'UPSTASH_REDIS_REST_TOKEN');
  if (!url || !token) return null;
  const pipeline = async (commands: RedisArg[][]): Promise<unknown[]> => {
    const res = await fetch(`${url}/pipeline`, {
      method: 'POST',
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      body: JSON.stringify(commands),
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) throw new Error(`Upstash ${res.status}`);
    const body = (await res.json()) as { result?: unknown; error?: string }[];
    const failed = body.find((r) => r.error);
    if (failed) throw new Error(`Upstash: ${failed.error}`);
    return body.map((r) => r.result);
  };
  return { pipeline, command: async (...args) => (await pipeline([args]))[0] };
}
