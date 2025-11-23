import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

export interface XWindow {
  id: string;
  desktop: number;
  host: string;
  title: string;
}

export async function listWindows(): Promise<XWindow[]> {
  const { stdout } = await execFileAsync('wmctrl', ['-l'], {
    encoding: 'utf8',
  });

  const lines = stdout.split('\n').filter(Boolean);

  return lines.map((line) => {
    const parts = line.split(/\s+/, 4);
    const [id, desktopStr, host, title] = parts;
    return {
      id: id ?? '',
      desktop: Number(desktopStr),
      host: host ?? '',
      title: title ?? '',
    };
  });
}

export async function screenshotWindowById(windowId: string): Promise<Buffer> {
  const { stdout } = await execFileAsync(
    'bash',
    ['-lc', `xwd -id ${windowId} -silent | convert xwd:- -crop 1300x1100+200+100 png:-`],
    {
      encoding: 'buffer',
      maxBuffer: 1024 * 1024 * 100,
    }
  );

  return stdout as Buffer;
}

export async function screenshotWindowByTitleSubstring(titleSubstring: string): Promise<Buffer> {
  const windows = await listWindows();
  const match = windows.find((w) => w.title.toLowerCase().includes(titleSubstring.toLowerCase()));

  if (!match) {
    throw new Error(`No window found containing title: "${titleSubstring}"`);
  }

  console.log(`Using window "${match.title}" with id ${match.id}`);
  return screenshotWindowById(match.id);
}
