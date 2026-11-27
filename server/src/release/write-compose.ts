import { writeCompose } from './compose.js';

// Writes a docker-compose.yml pinned to a version (#12). Run by .github/scripts/ci-build.sh in both modes:
//   node server/dist/release/write-compose.js <version> <output file>
// A release writes dist/docker-compose.yml for its own version; a check run writes one for 0.0.0 and deletes it.
process.exitCode = writeCompose(process.argv.slice(2));
