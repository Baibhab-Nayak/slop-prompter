declare module 'node:fs' {
  export function existsSync(path: string): boolean;
  export function readFileSync(path: string, encoding: 'utf8'): string;
  export function writeFileSync(
    path: string,
    data: string,
    options?: { encoding?: 'utf8'; mode?: number }
  ): void;
  export function mkdirSync(
    path: string,
    options?: { recursive?: boolean; mode?: number }
  ): void;
  export function renameSync(oldPath: string, newPath: string): void;
  export function unlinkSync(path: string): void;
  export function copyFileSync(src: string, dest: string): void;
  export function rmSync(
    path: string,
    options?: { recursive?: boolean; force?: boolean }
  ): void;
  export function statSync(path: string): { isDirectory(): boolean; mtimeMs: number };
  export function readdirSync(
    path: string,
    options: { withFileTypes: true }
  ): Array<{ name: string; isDirectory(): boolean; isFile(): boolean; isSymbolicLink(): boolean }>;
  export function realpathSync(path: string): string;
}

declare module 'node:path' {
  export function join(...paths: string[]): string;
  export function resolve(...paths: string[]): string;
  export function dirname(p: string): string;
  export function basename(p: string): string;
  export function relative(from: string, to: string): string;
  export function isAbsolute(p: string): boolean;
}

declare module 'node:os' {
  export function homedir(): string;
}

declare module 'node:crypto' {
  export function randomBytes(size: number): { toString(encoding: 'hex'): string };
  export function randomUUID(): string;
  export function timingSafeEqual(a: Uint8Array, b: Uint8Array): boolean;
  export function createHash(algorithm: 'sha256'): {
    update(data: string): { digest(encoding: 'hex'): string };
  };
}

declare module 'node:http' {
  import type { AddressInfo } from 'node:net';
  export interface IncomingMessage {
    method?: string;
    url?: string;
    headers: Record<string, string | string[] | undefined>;
    socket: { remoteAddress?: string };
    on(event: 'data', listener: (chunk: Uint8Array | string) => void): this;
    on(event: 'end', listener: () => void): this;
    on(event: 'error', listener: (err: Error) => void): this;
    destroy(): void;
  }
  export interface ServerResponse {
    statusCode: number;
    setHeader(name: string, value: string): void;
    end(data?: string): void;
  }
  export interface Server {
    listen(port: number, host: string, cb?: () => void): this;
    close(cb?: (err?: Error) => void): this;
    closeAllConnections?: () => void;
    address(): AddressInfo | string | null;
    on(event: 'error', listener: (err: Error) => void): this;
  }
  export function createServer(
    listener: (req: IncomingMessage, res: ServerResponse) => void
  ): Server;
}

declare module 'node:net' {
  export interface AddressInfo {
    address: string;
    port: number;
    family: string;
  }
  export interface NetServer {
    listen(port: number, host: string, cb?: () => void): this;
    close(cb?: () => void): this;
    once(event: string, listener: (...args: unknown[]) => void): this;
  }
  export function createServer(): NetServer;
}

declare module 'node:child_process' {
  export interface ChildProcess {
    pid?: number;
    unref(): void;
  }
  export function spawn(
    command: string,
    args: string[],
    options?: {
      detached?: boolean;
      stdio?: string | Array<'ignore' | 'pipe' | 'inherit'>;
      env?: Record<string, string | undefined>;
      cwd?: string;
      windowsHide?: boolean;
    }
  ): ChildProcess;
  export function spawnSync(
    command: string,
    args?: string[],
    options?: {
      encoding?: 'utf8';
      input?: string;
      timeout?: number;
      windowsHide?: boolean;
    }
  ): { status: number | null; stdout: string; stderr: string; error?: Error };
}

declare module 'node:url' {
  export function fileURLToPath(url: string): string;
}

declare module 'node:readline' {
  export interface Interface {
    question(query: string, cb: (answer: string) => void): void;
    close(): void;
  }
  export function createInterface(opts: {
    input: unknown;
    output: unknown;
  }): Interface;
}

declare const process: {
  argv: string[];
  env: Record<string, string | undefined>;
  version: string;
  platform: string;
  pid: number;
  exit(code?: number): never;
  cwd(): string;
  kill(pid: number, signal?: string | number): boolean;
  on(event: string, listener: (...args: unknown[]) => void): void;
  stderr: { write(chunk: string): boolean };
  stdout: { write(chunk: string): boolean };
  stdin: {
    isTTY?: boolean;
    setEncoding(encoding: 'utf8'): void;
    on(event: 'data', listener: (chunk: string) => void): void;
    on(event: 'end', listener: () => void): void;
    on(event: 'error', listener: (err: Error) => void): void;
  };
};

declare const Buffer: {
  from(value: string, encoding?: 'utf8' | 'hex'): Uint8Array;
  concat(chunks: Uint8Array[]): { toString(encoding: 'utf8'): string };
};
