import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";

/**
 * Reads SKILL.md from the public directory and all files from the references subdirectory,
 * then concatenates their contents into a single string.
 * Files are concatenated in alphabetical order by filename.
 *
 * @param publicDir - Path to the public directory (defaults to project root/public)
 * @returns A concatenated string of all file contents, separated by double newlines
 */
export async function readPrompts(
  publicDir: string = join(process.cwd(), "public")
): Promise<string> {
  try {
    const contents: string[] = [];

    // Read SKILL.md from public directory
    const skillPath = join(publicDir, "SKILL.md");
    try {
      const skillContent = await readFile(skillPath, "utf-8");
      contents.push(`--- FILE: SKILL.md ---\n${skillContent}`);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
        throw error;
      }
      // SKILL.md not found, skip it
    }

    // Read all files from references subdirectory
    const referencesDir = join(publicDir, "references");
    try {
      const referenceDirents = await readdir(referencesDir, {
        withFileTypes: true,
      });

      // Filter to only files (not directories) and sort alphabetically
      const referenceFiles = referenceDirents
        .filter((dirent) => dirent.isFile())
        .map((dirent) => dirent.name)
        .sort();

      // Read all reference files and add to contents
      const referenceContents = await Promise.all(
        referenceFiles.map(async (filename) => {
          const filePath = join(referencesDir, filename);
          const content = await readFile(filePath, "utf-8");
          return `--- FILE: references/${filename} ---\n${content}`;
        })
      );

      contents.push(...referenceContents);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
        throw error;
      }
      // references directory not found, skip it
    }

    return contents.join("\n\n");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      throw new Error(`Public directory not found: ${publicDir}`);
    }
    throw error;
  }
}
