import {oaicUrl,parseOaicLinks} from '../sources/oaic.ts';
import { opcFeedUrl,parseOpcFeed } from '../sources/nz-opc.ts';
import { gdeltUrl, parseGdelt } from '../sources/gdelt.ts';
import { parseNcscNews } from '../sources/ncsc-news.ts';
import { nswNoticesUrl, parseNswNotices } from '../sources/nsw-ipc-notices.ts';
import type { FetchPolicy } from '../http/fetch.ts';

export interface RecordInput { id: string; metadata: Record<string, unknown> }
export interface Adapter {
  id: string; url: string; policy: FetchPolicy; rights: string;
  parse: (bytes: Uint8Array) => RecordInput[];
}
export const adapters: Adapter[] = [
  {id:'au-oaic-media',url:oaicUrl,rights:'Office of the Australian Information Commissioner website – www.oaic.gov.au; © Commonwealth of Australia; CC BY 4.0 subject to exclusions',policy:{allowedHosts:['www.oaic.gov.au'],allowedContentTypes:['text/html'],maxBytes:2_000_000,timeoutMs:15000,maxRedirects:0,maxRetries:1},parse:parseOaicLinks},
  {id:'nz-opc-news',url:opcFeedUrl,rights:'Office of the Privacy Commissioner; CC BY for own material, third-party exclusions; no endorsement',policy:{allowedHosts:['www.privacy.org.nz'],allowedContentTypes:['application/rss+xml','application/xml','text/xml'],maxBytes:1_000_000,timeoutMs:15000,maxRedirects:0,maxRetries:1},parse:parseOpcFeed},
  { id:'nz-ncsc-news', url:'https://www.ncsc.govt.nz/rss/news/', rights:'Crown copyright CC BY 4.0 subject to exclusions; metadata only',
    policy:{allowedHosts:['www.ncsc.govt.nz'],allowedContentTypes:['application/rss+xml'],maxBytes:1_000_000,timeoutMs:15000,maxRedirects:0,maxRetries:1},
    parse: bytes=>parseNcscNews(bytes).items.map(i=>({id:i.sourceRecordId,metadata:{...i}})) },
  { id:'nsw-ipc-notices',url:nswNoticesUrl,rights:'Public register metadata only; underlying notice rights require review',
    policy:{allowedHosts:['www.ipc.nsw.gov.au'],allowedContentTypes:['text/html'],maxBytes:500_000,timeoutMs:15000,maxRedirects:0,maxRetries:1},
    parse:bytes=>parseNswNotices(bytes).map(i=>({id:i.day+':'+i.agency,metadata:{...i,url:nswNoticesUrl}})) },
  ...(['australia','newzealand'] as const).map(country=>({
    id:'gdelt-'+country,url:gdeltUrl(country),rights:'GDELT attribution; discovery metadata only; publisher rights reserved',
    policy:{allowedHosts:['api.gdeltproject.org'],allowedContentTypes:['application/json'],maxBytes:2_000_000,timeoutMs:30000,maxRedirects:0,maxRetries:0},
    parse:parseGdelt
  })),
];
