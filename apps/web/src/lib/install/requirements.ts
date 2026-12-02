import { existsSync } from 'node:fs';
import { access, constants, mkdir } from 'node:fs/promises';
import { resolveFromRoot } from '../paths';
import { dataDirectory } from './state';

export interface RequirementCheck {
  key: string;
  passed: boolean;
  detail: string;
}

const MINIMUM_NODE_MAJOR = 22;

function checkNode(): RequirementCheck {
  const version = process.versions.node;
  const major = Number.parseInt(version.split('.')[0] ?? '0', 10);
  return {
    key: 'node',
    passed: major >= MINIMUM_NODE_MAJOR,
    detail: version,
  };
}

async function checkDataDirectory(): Promise<RequirementCheck> {
  const dir = dataDirectory();
  try {
    if (!existsSync(dir)) {
      await mkdir(dir, { recursive: true });
    }
    await access(dir, constants.W_OK | constants.R_OK);
    return { key: 'dataDirectory', passed: true, detail: dir };
  } catch {
    return { key: 'dataDirectory', passed: false, detail: dir };
  }
}

async function checkStorageDirectory(): Promise<RequirementCheck> {
  const dir = resolveFromRoot(process.env.STORAGE_DIR ?? 'storage');
  try {
    if (!existsSync(dir)) {
      await mkdir(dir, { recursive: true });
    }
    await access(dir, constants.W_OK | constants.R_OK);
    return { key: 'storageDirectory', passed: true, detail: dir };
  } catch {
    return { key: 'storageDirectory', passed: false, detail: dir };
  }
}

export async function checkRequirements(): Promise<RequirementCheck[]> {
  return Promise.all([checkNode(), checkDataDirectory(), checkStorageDirectory()]);
}

export function allPassed(checks: RequirementCheck[]): boolean {
  return checks.every((check) => check.passed);
}
