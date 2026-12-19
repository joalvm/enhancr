import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  defaultProjectsDir,
  projectDir,
  projectFile,
  projectsFolder,
} from '../../../src/main/services/projects-folder';
import { defaultOutputDir } from '../../../src/main/services/settings';

const DOCUMENTS = path.join('D:', 'someone', 'Documents');
const ID = '11111111-2222-4333-8444-555555555555';

describe('projects folder', () => {
  it('sits next to the finished videos, in the app’s folder under Documents', () => {
    expect(defaultProjectsDir(DOCUMENTS)).toBe(path.join(DOCUMENTS, 'enhancr', 'projects'));
    expect(path.dirname(defaultProjectsDir(DOCUMENTS))).toBe(
      path.dirname(defaultOutputDir(DOCUMENTS)),
    );
  });

  it('is the one the user chose, when they chose one', () => {
    expect(projectsFolder({ projectsDir: 'E:/video/projects' }, DOCUMENTS)).toBe(
      'E:/video/projects',
    );
  });

  it('is the app’s own while nothing is chosen, whether that is null or not set yet', () => {
    expect(projectsFolder({ projectsDir: null }, DOCUMENTS)).toBe(defaultProjectsDir(DOCUMENTS));
    expect(projectsFolder({}, DOCUMENTS)).toBe(defaultProjectsDir(DOCUMENTS));
  });

  it('keeps each project in a folder named after it, and its file inside', () => {
    expect(projectDir('E:/projects', ID)).toBe(path.join('E:/projects', ID));
    expect(projectFile('E:/projects', ID)).toBe(path.join('E:/projects', ID, 'project.json'));
  });

  it('refuses any id that is not one plain name, before there is a path', () => {
    for (const id of ['..', '.', '', 'a/b', 'a\\b', '.hidden', 'two words', `${ID}\n`]) {
      expect(() => projectDir('E:/projects', id)).toThrow(`Not a project id: "${id}"`);
    }
  });
});
