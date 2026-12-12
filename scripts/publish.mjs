import { publishCommand } from '../ingestion/publication/cli.ts';
try {
  console.log(JSON.stringify(await publishCommand(process.argv.slice(2)), null, 2));
} catch (error) {
  console.error(`Local publication failed: ${error instanceof Error ? error.message : String(error)}`); process.exitCode = 1;
}
