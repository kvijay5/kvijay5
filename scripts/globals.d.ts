// Minimal Node 20+ ambient types so `tsc --noEmit` works without @types/node.

declare namespace NodeJS {
  interface ProcessEnv {
    [key: string]: string | undefined;
  }
}

declare const process: {
  argv: string[];
  env: NodeJS.ProcessEnv;
  exitCode?: number;
};

declare module "node:fs/promises" {
  export function mkdir(
    path: string,
    options?: { recursive?: boolean }
  ): Promise<string | undefined>;
  export function writeFile(
    path: string,
    data: string,
    encoding: "utf8"
  ): Promise<void>;
}

declare module "node:path" {
  export function dirname(p: string): string;
  export function join(...paths: string[]): string;
  export function resolve(...paths: string[]): string;
}

declare module "node:url" {
  export function fileURLToPath(url: string | URL): string;
}
