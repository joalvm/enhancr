import path from 'node:path';
import type { AppSettings } from '@contracts';

// One harmless path segment: no separators, no dot, so no `..` can climb out of the projects folder.
const SEGMENT = /^[0-9A-Za-z_-]+$/;

/** Where projects live unless the user chooses another folder — next to the outputs, in Documents. */
export function defaultProjectsDir(documents: string): string {
  return path.join(documents, 'enhancr', 'projects');
}

/** The projects folder in use: the user's choice, or the app's own. */
export function projectsFolder(paths: AppSettings['paths'], documents: string): string {
  return paths.projectsDir ?? defaultProjectsDir(documents);
}

/** A project's own folder, named after its id. */
export function projectDir(root: string, id: string): string {
  if (!SEGMENT.test(id)) {
    throw new Error(`Not a project id: "${id}"`);
  }

  return path.join(root, id);
}

/** The file a project is kept in; its folder holds nothing else but its processed material. */
export function projectFile(root: string, id: string): string {
  return path.join(projectDir(root, id), 'project.json');
}
