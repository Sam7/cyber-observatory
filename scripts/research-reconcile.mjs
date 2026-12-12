import { reconcileResearchCommand } from '../ingestion/research/cli.ts';
try { console.log(JSON.stringify(await reconcileResearchCommand(process.argv.slice(2)), null, 2)); }
catch (error) { console.error(`Research reconciliation failed: ${error instanceof Error ? error.message : String(error)}`); process.exitCode = 1; }
