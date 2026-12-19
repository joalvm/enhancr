import { promises as fs } from 'node:fs';
import path from 'node:path';
import {
  bringForwardProject,
  DEFAULT_CANVAS,
  type Project,
  type ProjectSummary,
  projectSchema,
  timelineFrames,
} from '@contracts';
import { projectDir, projectFile } from './projects-folder';

type ProjectStoreOptions = {
  /** Where the projects live right now: asked each time, so a change of settings counts at once. */
  folder: () => string;
  /** The time a project was made or last kept. */
  now: () => number;
};

/**
 * The projects on disk, each in a folder named after its id. Interface: `create`, `open`,
 * `save`, `list`, `remove`. Deep module: validation, the atomic write and the damaged files
 * stay here — the renderer only ever sees a whole project or an error.
 */
export class ProjectStore {
  private readonly options: ProjectStoreOptions;

  constructor(options: ProjectStoreOptions) {
    this.options = options;
  }

  async create(): Promise<Project> {
    const now = this.options.now();
    const project = projectSchema.parse({
      id: crypto.randomUUID(),
      media: [],
      canvas: DEFAULT_CANVAS,
      tracks: [{ kind: 'video', clips: [] }],
      steps: [],
      output: {
        directory: null,
        container: 'mkv',
        videoCodec: 'auto',
        quality: 18,
        hardwareEncoder: true,
      },
      createdAt: now,
      updatedAt: now,
    });

    await this.write(project);

    return project;
  }

  async open(id: string): Promise<Project> {
    const file = projectFile(this.options.folder(), id);
    let raw: unknown;

    try {
      raw = JSON.parse(await fs.readFile(file, 'utf-8')) as unknown;
    } catch (error) {
      throw new Error(`The project could not be read: ${reason(error)}`);
    }

    return parseProject(raw);
  }

  /** Keeps the project as given, stamped with the time it was kept. */
  async save(given: Project): Promise<Project> {
    const project = projectSchema.parse({ ...given, updatedAt: this.options.now() });

    await this.write(project);

    return project;
  }

  /** Every project that can still be opened, the one kept last first. */
  async list(): Promise<ProjectSummary[]> {
    const root = this.options.folder();
    const summaries: ProjectSummary[] = [];

    for (const id of await foldersIn(root)) {
      const summary = await this.summaryOf(path.join(root, id), id);

      if (summary !== null) {
        summaries.push(summary);
      }
    }

    return summaries.sort((first, second) => second.updatedAt - first.updatedAt);
  }

  /** Takes the project away with everything its folder holds. */
  async remove(id: string): Promise<void> {
    await fs.rm(projectDir(this.options.folder(), id), { recursive: true, force: true });
  }

  /** What the list shows of one folder's project; null — and said in the log — when it is none. */
  private async summaryOf(dir: string, id: string): Promise<ProjectSummary | null> {
    let raw: unknown;

    try {
      raw = JSON.parse(await fs.readFile(path.join(dir, 'project.json'), 'utf-8')) as unknown;
    } catch (error) {
      console.error(`[projects] ${id} holds no readable project: ${reason(error)}`);
      return null;
    }

    const parsed = readProject(raw);

    if (!parsed.success) {
      console.error(`[projects] ${id} holds a damaged project: ${parsed.error.message}`);
      return null;
    }

    const project = parsed.data;

    if (project.id !== id) {
      console.error(`[projects] ${id} holds the project ${project.id} — ignored`);
      return null;
    }

    return {
      id: project.id,
      canvas: project.canvas,
      frames: timelineFrames(project.tracks[0].clips),
      createdAt: project.createdAt,
      updatedAt: project.updatedAt,
    };
  }

  /** The temporary sibling goes first and is moved into place: a crash leaves the old file or the new. */
  private async write(project: Project): Promise<void> {
    const file = projectFile(this.options.folder(), project.id);

    await fs.mkdir(path.dirname(file), { recursive: true });
    await fs.writeFile(`${file}.tmp`, JSON.stringify(project, null, 2), 'utf-8');
    await fs.rename(`${file}.tmp`, file);
  }
}

/** A project's file judged as projects are today: the chain an older version saved comes forward first. */
function readProject(raw: unknown) {
  return projectSchema.safeParse(bringForwardProject(raw));
}

function parseProject(raw: unknown): Project {
  const parsed = readProject(raw);

  if (!parsed.success) {
    throw new Error(`The project file is damaged: ${parsed.error.message}`);
  }

  return parsed.data;
}

/** The folders under `root`; none when no project was ever made there. */
async function foldersIn(root: string): Promise<string[]> {
  try {
    const entries = await fs.readdir(root, { withFileTypes: true });

    return entries.filter((entry) => entry.isDirectory()).map((entry) => entry.name);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      return [];
    }

    throw error;
  }
}

function reason(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
