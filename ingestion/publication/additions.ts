import {createHash} from 'node:crypto';
import {buildSnapshot,type SnapshotInput} from './snapshot.ts';
import {validateSnapshot} from './writer.ts';
const json=(v:unknown)=>JSON.stringify(v)+'\n';
const hash=(v:string)=>createHash('sha256').update(v).digest('hex');
/** New incidents only. Prior public assets are trusted as an explicitly selected release, not re-approved. */
export function appendNewIncidents(previousManifest:unknown,previousAssets:Record<string,string>,input:SnapshotInput){
 const prior=validateSnapshot(previousManifest,previousAssets);
 if(input.previousIncidentIds.length||input.removals.length||prior.manifest.removals.length)throw new Error('Additions only');
 if(Date.parse(input.generatedAt)<Date.parse(prior.manifest.generatedAt)||Date.parse(input.generatedAt)>Date.now())throw new Error('Invalid release time');
 if(json(input.coverage)!==json(prior.manifest.coverage))throw new Error('Coverage must remain unchanged');
 const fresh=buildSnapshot(input);
 const next=validateSnapshot(fresh.manifest,fresh.assets);
 if(next.incidentIds.some(id=>prior.incidentIds.includes(id)))throw new Error('Existing incident cannot be added again');
 function merge<T extends {id:string}>(old:T[],added:T[]){
  const result=new Map(old.map(x=>[x.id,x]));
  for(const item of added){
   const existing=result.get(item.id);
   if(existing&&json(existing)!==json(item))throw new Error('Conflicting dependency: '+item.id);
   result.set(item.id,item);
  }
  return [...result.values()];
 }
 const index=json({schemaVersion:1,incidents:merge(prior.index.incidents,next.index.incidents).sort((a,b)=>a.id.localeCompare(b.id))});
 const details=json({schemaVersion:1,incidents:merge(prior.details.incidents,next.details.incidents).sort((a,b)=>a.id.localeCompare(b.id)),evidence:merge(prior.details.evidence,next.details.evidence),sources:merge(prior.details.sources,next.details.sources)});
 const indexHash=hash(index),detailsHash=hash(details);
 const manifest={...prior.manifest,generatedAt:input.generatedAt,datasetVersion:hash(json({indexHash,detailsHash,coverage:prior.manifest.coverage,removals:[]})),assets:{index:'index-'+indexHash+'.json',details:'details-'+detailsHash+'.json'}};
 const assets={[manifest.assets.index]:index,[manifest.assets.details]:details};
 validateSnapshot(manifest,assets);
 return {manifest,assets,added:next.incidentIds};
}
