import { describe, expect, it } from 'vitest';
import { IMAGE, composeFile, writeCompose, type ComposeIo } from './compose.js';

describe('composeFile', () => {
  const text = composeFile('0.1.12');
  const lines = text.split('\n');

  it('pins the image to the release version', () => {
    expect(IMAGE).toBe('ghcr.io/flameingskull/ggtv');
    expect(lines).toContain('    image: ghcr.io/flameingskull/ggtv:0.1.12');
    expect(text).not.toContain(':latest');
  });

  it('publishes port 8410 and keeps the data in ./ggtv-data', () => {
    expect(lines).toContain('      - "8410:8410"');
    expect(lines).toContain('      - ./ggtv-data:/data');
  });

  it('joins the external jellyfin network and restarts unless stopped', () => {
    expect(lines).toContain('    networks: [jellyfin]');
    expect(lines).toContain('    restart: unless-stopped');
    expect(text).toContain('networks:\n  jellyfin:\n    external: true\n');
  });

  it('keeps at most three 10 MB log files', () => {
    expect(text).toContain(
      '    logging:\n      driver: json-file\n      options:\n        max-size: "10m"\n        max-file: "3"\n',
    );
  });

  it('has no tabs and ends with a newline', () => {
    expect(text).not.toContain('\t');
    expect(text.endsWith('\n')).toBe(true);
  });

  it.each(['', 'latest', '0.1', 'v0.1.12', '0.1.12 '])('refuses the version %j', (version) => {
    expect(() => composeFile(version)).toThrow(/Release version must look like 0\.1\.12/);
  });
});

describe('writeCompose', () => {
  function recorder() {
    const files = new Map<string, string>();
    const logs: string[] = [];
    const errors: string[] = [];
    const io: ComposeIo = {
      write: (path, content) => void files.set(path, content),
      log: (line) => void logs.push(line),
      error: (line) => void errors.push(line),
    };
    return { files, logs, errors, io };
  }

  it('writes the file for the version to the path it is given', () => {
    const { files, logs, errors, io } = recorder();
    expect(writeCompose(['0.0.0', 'dist/check-docker-compose.yml'], io)).toBe(0);
    expect([...files.keys()]).toEqual(['dist/check-docker-compose.yml']);
    expect(files.get('dist/check-docker-compose.yml')).toBe(composeFile('0.0.0'));
    expect(logs).toEqual(['ci-build: wrote dist/check-docker-compose.yml for GGTV 0.0.0']);
    expect(errors).toEqual([]);
  });

  it.each<[string[]]>([[[]], [['0.1.12']], [['', 'dist/docker-compose.yml']]])('refuses the arguments %j', (args) => {
    const { files, errors, io } = recorder();
    expect(writeCompose(args, io)).toBe(2);
    expect(errors).toEqual(['error: write-compose: usage: write-compose.js <version> <output file>']);
    expect(files.size).toBe(0);
  });

  it('refuses a version that is not a release version, and writes nothing', () => {
    const { files, errors, io } = recorder();
    expect(writeCompose(['0.0.0-dev', 'dist/check-docker-compose.yml'], io)).toBe(1);
    expect(errors).toEqual(['error: write-compose: Release version must look like 0.1.12, got "0.0.0-dev"']);
    expect(files.size).toBe(0);
  });

  // END OF TESTS
});
