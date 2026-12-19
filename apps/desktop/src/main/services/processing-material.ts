import { promises as fs } from 'node:fs';
import path from 'node:path';
import type { BlockRequest, BlockWanted, JobStep, ProcessingTarget } from '@contracts';
import { recipeId } from '@contracts';
import { projectDir } from './projects-folder';

/**
 * A target's material as main works it out: the chain that makes it, the chain's name, and the
 * folder of its project that everything processed lives under.
 */
export type Material = {
  steps: JobStep[];
  recipe: string;
  folder: string;
};

/** Works a target out from where the projects live: the renderer never says where material goes. */
export async function materialOf(
  target: ProcessingTarget,
  projectsFolder: string,
): Promise<Material> {
  return {
    steps: target.steps,
    recipe: await recipeId(target.steps),
    folder: path.join(projectDir(projectsFolder, target.project), 'processed'),
  };
}

/** What the backend is asked for one block: the block, the chain it goes through and where its material goes. */
export function requestOf(block: BlockWanted, id: string, material: Material): BlockRequest {
  return {
    id,
    source: block.source,
    frameCount: block.frameCount,
    fpsNum: block.fpsNum,
    fpsDen: block.fpsDen,
    index: block.index,
    steps: material.steps,
    recipe: material.recipe,
    folder: folderOf(block, material),
  };
}

/** The file that says a block is made: the backend writes it last and whole, so it never lies. */
export function manifestOf(block: BlockWanted, material: Material): string {
  return path.join(folderOf(block, material), `block-${String(block.index)}.json`);
}

/** Where each medium's blocks made by the chain live, by medium and once: what an export is told so it can read them. */
export function foldersOf(
  blocks: readonly BlockWanted[],
  material: Material,
): Record<string, string> {
  const folders: Record<string, string> = {};

  for (const block of blocks) {
    folders[block.media] = folderOf(block, material);
  }

  return folders;
}

/** A target as the disk finds it: what it comes to on this machine, and which of its blocks are made. */
type Found = {
  material: Material;
  /** For each block of the target, in its order: whether it is on disk. */
  onDisk: boolean[];
};

/** Asks the disk about every block of a target; a block that was never made is not an error. */
export async function found(target: ProcessingTarget, projectsFolder: string): Promise<Found> {
  const material = await materialOf(target, projectsFolder);

  return {
    material,
    onDisk: await Promise.all(target.blocks.map((block) => isMade(block, material))),
  };
}

/** A block is made exactly when its manifest is there. */
function isMade(block: BlockWanted, material: Material): Promise<boolean> {
  return fs.access(manifestOf(block, material)).then(
    () => true,
    () => false,
  );
}

/** Where a medium's blocks made by a chain live: apart from any other medium's and any other chain's. */
function folderOf(block: BlockWanted, material: Material): string {
  return path.join(material.folder, block.media, material.recipe);
}
