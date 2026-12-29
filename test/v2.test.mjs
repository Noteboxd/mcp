import { test } from 'node:test';
import assert from 'node:assert/strict';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { NoteboxdClient } from '../dist/client.js';
import { registerTools } from '../dist/tools.js';

const signed = 'https://img.noteboxd.com/f/chanel/bleu.webp?exp=1800921600&sig=abcdef';
const fixture = {data:[{id:'abc',imageUrl:signed,attribution:'Link to Noteboxd'}],pagination:{nextCursor:'opaque/next+'}};

// SDK-level tools/call integration exercised against a hermetic fetch boundary.
async function withTools(t, callback) {
  const calls = [];
  let response = () => Response.json(fixture);
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    calls.push({url: new URL(url), init});
    return response();
  });
  const server = new McpServer({name:'noteboxd-test',version:'0.0.0'});
  registerTools(server, new NoteboxdClient({apiKey:'fixture-only-key',baseUrl:'https://api.noteboxd.com'}));
  const client = new Client({name:'fixture-client',version:'0.0.0'});
  const [ct, st] = InMemoryTransport.createLinkedPair();
  await server.connect(st);
  await client.connect(ct);
  try { await callback(client, calls, fn => {response=fn;}); }
  finally { await client.close(); await server.close(); }
}

const cases = [
  ['search',{q:'bleu',type:'fragrance',limit:2},'GET','/v2/search',{q:'bleu',type:'fragrances',limit:'2'}],
  ['trending',{fragrances:3,notes:4},'GET','/v2/trending',{fragrances:'3',notes:'4'}],
  ['list_charts',{},'GET','/v2/charts',{}],
  ['get_chart',{slug:'top-rated-all-time'},'GET','/v2/charts/top-rated-all-time',{}],
  ['search_fragrances',{brand:'chanel',note:'oud,rose',note_mode:'any',accord:'woody',accord_mode:'all',cursor:'opaque/+cursor',limit:4,view:'tile'},'GET','/v2/fragrances',{brand:'chanel',note:'oud,rose',noteMode:'any',accord:'woody',accordMode:'all',cursor:'opaque/+cursor',limit:'4',view:'tile'}],
  ['get_fragrance',{id:'chanel/bleu',view:'detailed'},'GET','/v2/fragrances/chanel%2Fbleu',{view:'detailed'}],
  ['get_fragrance_reviews',{id:'chanel/bleu',limit:5},'GET','/v2/fragrances/chanel%2Fbleu/reviews',{limit:'5'}],
  ['get_similar_fragrances',{id:'abc',limit:12},'GET','/v2/fragrances/abc/similar',{limit:'12'}],
  ['get_wearing_stats',{id:'abc'},'GET','/v2/fragrances/abc/wearing-stats',{}],
  ['compare_fragrances',{a:'chanel/bleu',b:'dior/sauvage'},'GET','/v2/fragrances/compare',{a:'chanel/bleu',b:'dior/sauvage'}],
  ['get_review_digest',{id:'abc'},'GET','/v2/fragrances/abc/review-digest',{}],
  ['batch_get_fragrances',{ids:['abc','chanel/bleu'],view:'header'},'POST','/v2/fragrances/batch',{}, {ids:['abc','chanel/bleu'],view:'header'}],
  ['enrich_fragrance',{id:'abc',similar_limit:6,review_limit:0},'POST','/v2/fragrances/enrich',{}, {id:'abc',similarLimit:6,reviewLimit:0}],
  ['get_brand',{slug:'chanel',limit:3,view:'full'},'GET','/v2/brands/chanel',{limit:'3',view:'full'}],
  ['list_brand_fragrances',{slug:'chanel',cursor:'opaque/next+',view:'identity',limit:4},'GET','/v2/brands/chanel/fragrances',{cursor:'opaque/next+',view:'identity',limit:'4'}],
  ['get_perfumer',{slug:'jacques-pol ge',limit:1,view:'header'},'GET','/v2/perfumers/jacques-pol%20ge',{limit:'1',view:'header'}],
  ['list_notes',{family:'Woody',view:'tile',cursor:'opaque/next+',limit:8},'GET','/v2/notes',{family:'Woody',view:'tile',cursor:'opaque/next+',limit:'8'}],
  ['get_note',{slug:'bergamot',limit:2,view:'identity'},'GET','/v2/notes/bergamot',{limit:'2',view:'identity'}],
  ['list_accords',{cursor:'opaque/next+',limit:8},'GET','/v2/accords',{cursor:'opaque/next+',limit:'8'}],
  ['get_accord',{slug:'woody',limit:6},'GET','/v2/accords/woody',{limit:'6'}],
];

test('every advertised tool makes exactly one documented v2 request; returns untouched JSON', async t => {
  await withTools(t, async (client,calls) => {
    const listed = await client.listTools();
    assert.ok(listed.tools.every(tool => tool.annotations?.readOnlyHint === true));
    assert.deepEqual(listed.tools.map(x=>x.name).sort(),cases.map(([name])=>name).sort());
    for (const [name,args,method,path,query,body] of cases) {
      const before = calls.length;
      const result = await client.callTool({name,arguments:args});
      assert.equal(result.isError ?? false,false,`${name}: ${JSON.stringify(result)}`);
      assert.equal(calls.length,before+1,name);
      const {url,init} = calls.at(-1);
      assert.equal(url.pathname,path,name);
      assert.deepEqual(Object.fromEntries(url.searchParams),query,name);
      assert.equal(init.method,method,name);
      assert.equal(init.headers.Authorization,'Bearer fixture-only-key',name);
      assert.equal(init.headers.Accept,'application/json',name);
      assert.deepEqual(init.body ? JSON.parse(init.body) : undefined,body,name);
      assert.deepEqual(JSON.parse(result.content[0].text),fixture,name);
    }
  });
});

test('unsupported legacy filters and pagination are rejected without API calls', async t => {
  await withTools(t, async (client,calls) => {
    const invalid = [
      ['search',{q:'oud',type:'collection'}],
      ['search_fragrances',{}],
      ['search_fragrances',{q:'oud',brand:'chanel'}],
      ['search_fragrances',{price_range:'PREMIUM',brand:'chanel'}],
      ['search_fragrances',{note:'a,b,c,d,e,f'}],
      ['get_fragrance_reviews',{id:'abc',page:2}],
      ['get_fragrance_reviews',{id:'abc',limit:6}],
      ['get_similar_fragrances',{id:'abc',limit:21}],
      ['enrich_fragrance',{id:'abc',review_limit:6}],
      ['list_brand_fragrances',{slug:'chanel',page:2}],
      ['list_notes',{sort:'popular'}],
      ['compare_fragrances',{a:'abc',b:'abc'}],
    ];
    for(const [name,args] of invalid) {
      let error;
      try { error=(await client.callTool({name,arguments:args})).isError; }
      catch { error=true; }
      assert.equal(error,true,name);
    }
    assert.equal(calls.length,0);
  });
});

test('v2 API errors are explicit, never retried; successful non-JSON is also an error', async t => {
  await withTools(t, async (client,calls,setResponse) => {
    setResponse(()=>Response.json({error:{code:'TERMS_NOT_ACCEPTED',message:'Accept API v2 terms'}},{status:403}));
    let result=await client.callTool({name:'get_fragrance',arguments:{id:'abc'}});
    assert.equal(result.isError,true); assert.match(result.content[0].text,/TERMS_NOT_ACCEPTED/); assert.equal(calls.length,1);
    setResponse(()=>new Response('<html>unexpected</html>',{status:200}));
    result=await client.callTool({name:'get_fragrance',arguments:{id:'abc'}});
    assert.equal(result.isError,true); assert.match(result.content[0].text,/INVALID_RESPONSE/); assert.equal(calls.length,2);
  });
});

test('legacy trending limit, v2 pagination, view, defaults, and 100-id batch', async t => {
  await withTools(t, async (client,calls) => {
    const invocations = [
      ['trending',{limit:4},{fragrances:'4',notes:'4'}],
      ['search',{q:'rose',type:'notes'},{q:'rose',type:'notes'}],
      ['list_notes',{},{limit:'20'}],
      ['list_accords',{},{limit:'50'}],
    ];
    for(const [name,args,expected] of invocations) {
      const result=await client.callTool({name,arguments:args});
      assert.equal(result.isError ?? false,false,name);
      assert.deepEqual(Object.fromEntries(calls.at(-1).url.searchParams),expected,name);
    }
    const ids=Array.from({length:100},(_,i)=>`id-${i}`);
    let result=await client.callTool({name:'batch_get_fragrances',arguments:{ids}});
    assert.equal(result.isError ?? false,false);
    assert.deepEqual(JSON.parse(calls.at(-1).init.body),{ids});
    const length=calls.length;
    try { result=await client.callTool({name:'batch_get_fragrances',arguments:{ids:[...ids,'too-many']}}); }
    catch { result={isError:true}; }
    assert.equal(result.isError,true); assert.equal(calls.length,length);
  });
});
