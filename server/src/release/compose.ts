import { writeFileSync } from 'node:fs';

// The docker-compose.yml attached to every release (#12), matching the design's "Deployment" section. The image name,
// port 8410 and the /data volume are identifiers existing installs depend on: never change them (standing rule 1).
export const IMAGE = 'ghcr.io/flameingskull/ggtv';

const RELEASE_VERSION = /^\d+\.\d+\.\d+$/;

export function composeFile(version: string): string {
  if (!RELEASE_VERSION.test(version)) {
    throw new Error(`Release version must look like 0.1.12, got "${version}"`);
  }
  return [
    `# GGTV ${version}: continuation channels for Jellyfin.`,
    '# Start it beside Jellyfin with "docker compose up -d", then open http://<server address>:8410 in a browser.',
    '# "jellyfin" below must be the Docker network your Jellyfin container is on ("docker network ls" lists them).',
    '# While the GGTV repository is private, run "docker login ghcr.io" once before the first start.',
    'services:',
    '  ggtv:',
    `    image: ${IMAGE}:${version}`,
    '    volumes:',
    '      - ./ggtv-data:/data',
    '    ports:',
    '      - "8410:8410"',
    '    networks: [jellyfin]',
    '    restart: unless-stopped',
    '    # Keeps at most 30 MB of GGTV log on the host: three files of 10 MB, the oldest removed first.',
    '    logging:',
    '      driver: json-file',
    '      options:',
    '        max-size: "10m"',
    '        max-file: "3"',
    '',
    'networks:',
    '  jellyfin:',
    '    external: true',
    '',
  ].join('\n');
}

/** Where writeCompose writes its file and its messages; tests pass their own. */
export interface ComposeIo {
  write(path: string, text: string): void;
  log(line: string): void;
  error(line: string): void;
}

const NODE_IO: ComposeIo = {
  write: (path, text) => writeFileSync(path, text, 'utf8'),
  log: (line) => console.log(line),
  error: (line) => console.error(line),
};

// The command line of write-compose.js: <version> <output file>. Returns the exit code: 0 written, 1 not a release
// version, 2 an argument missing.
export function writeCompose(args: readonly string[], io: ComposeIo = NODE_IO): number {
  const [version, output] = args;
  if (!version || !output) {
    io.error('error: write-compose: usage: write-compose.js <version> <output file>');
    return 2;
  }
  let text: string;
  try {
    text = composeFile(version);
  } catch (error) {
    io.error(`error: write-compose: ${error instanceof Error ? error.message : String(error)}`);
    return 1;
  }
  io.write(output, text);
  io.log(`ci-build: wrote ${output} for GGTV ${version}`);
  return 0;
}
