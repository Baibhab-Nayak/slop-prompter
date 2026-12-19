import type { LogLevel, LoggingConfig } from '../config/types';

export interface RuntimeLogRecord {
  timestamp: string;
  level: Exclude<LogLevel, 'silent'>;
  event: string;
  message: string;
  meta?: Record<string, string | number | boolean | undefined>;
}

const LEVEL_WEIGHT: Record<LogLevel, number> = {
  silent: 0,
  error: 1,
  warn: 2,
  info: 3,
  debug: 4,
};

export class RuntimeLogger {
  private records: RuntimeLogRecord[] = [];
  private config: LoggingConfig;
  private readonly writeStderr: boolean;

  constructor(
    config: LoggingConfig,
    options: { writeStderr?: boolean } = {}
  ) {
    this.config = { ...config };
    this.writeStderr = options.writeStderr ?? false;
  }

  public updateConfig(config: LoggingConfig): void {
    this.config = { ...config };
    if (this.records.length > this.config.maxEntries) {
      this.records = this.records.slice(
        this.records.length - this.config.maxEntries
      );
    }
  }

  public log(
    level: Exclude<LogLevel, 'silent'>,
    event: string,
    message: string,
    meta?: Record<string, string | number | boolean | undefined>
  ): void {
    if (!this.config.enabled || this.config.level === 'silent') return;
    if (LEVEL_WEIGHT[level] > LEVEL_WEIGHT[this.config.level]) return;

    const record: RuntimeLogRecord = {
      timestamp: new Date().toISOString(),
      level,
      event,
      message,
      meta,
    };

    this.records.push(record);
    if (this.records.length > this.config.maxEntries) {
      this.records.shift();
    }

    if (this.writeStderr && (level === 'error' || level === 'warn')) {
      try {
        process.stderr.write(
          `[slop-prompter-runtime:${level}] ${event}: ${message}\n`
        );
      } catch {
        // Ignore stderr write errors
      }
    }
  }

  public getRecords(): RuntimeLogRecord[] {
    return [...this.records];
  }

  public clear(): void {
    this.records = [];
  }
}
