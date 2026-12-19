import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { atomicWriteJson } from '../config/configManager';
import type { BenchmarkRunRecord } from '../shared/benchmarkProtocol';

export class BenchmarkStorage {
  private readonly storePath: string;

  constructor(storePath: string) {
    this.storePath = storePath;
  }

  public static fromGlobalConfigPath(globalConfigPath: string): BenchmarkStorage {
    return new BenchmarkStorage(
      join(dirname(globalConfigPath), 'benchmark-runs.json')
    );
  }

  public getStorePath(): string {
    return this.storePath;
  }

  public loadAll(): BenchmarkRunRecord[] {
    if (!existsSync(this.storePath)) {
      return [];
    }
    try {
      const raw = readFileSync(this.storePath, 'utf8');
      if (!raw.trim()) return [];
      const parsed = JSON.parse(raw) as unknown;
      if (
        parsed &&
        typeof parsed === 'object' &&
        !Array.isArray(parsed) &&
        Array.isArray((parsed as { runs?: unknown }).runs)
      ) {
        return (parsed as { runs: BenchmarkRunRecord[] }).runs;
      }
      return Array.isArray(parsed) ? (parsed as BenchmarkRunRecord[]) : [];
    } catch {
      return [];
    }
  }

  public saveRun(run: BenchmarkRunRecord): BenchmarkRunRecord[] {
    const existing = this.loadAll();
    const updated = [run, ...existing.filter((r) => r.runId !== run.runId)];
    atomicWriteJson(
      this.storePath,
      { schemaVersion: 1, runs: updated },
      0o600
    );
    return updated;
  }

  public deleteRun(runId: string): boolean {
    const existing = this.loadAll();
    const filtered = existing.filter((r) => r.runId !== runId);
    if (filtered.length === existing.length) return false;
    atomicWriteJson(
      this.storePath,
      { schemaVersion: 1, runs: filtered },
      0o600
    );
    return true;
  }

  public clearAll(): void {
    atomicWriteJson(this.storePath, { schemaVersion: 1, runs: [] }, 0o600);
  }
}
