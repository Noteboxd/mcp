import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

test('compiled stdio executable authenticates a single local v2 call and lists tools', async () => {
  const calls=[];
  const body={query:'oud',data:[{id:'test-id',type:'fragrance',name:'Test Oud',subtitle:null,score:null,imageUrl:null}]};
  const http=createServer((req,res)=>{
    calls.push({url:req.url,authorization:req.headers.authorization,userAgent:req.headers['user-agent']});
    res.setHeader('Content-Type','application/json');
    res.end(JSON.stringify(body));
  });
  await new Promise((resolve,reject)=>{http.once('error',reject);http.listen(0,'127.0.0.1',resolve);});
  const transport=new StdioClientTransport({command:process.execPath,args:['dist/index.js'],env:{NOTEBOXD_API_KEY:'fixture-local',NOTEBOXD_API_BASE_URL:`http://127.0.0.1:${http.address().port}`},stderr:'pipe'});
  const client = new Client({name:'test-stdio',version:'0.0.0'});
  try {
    await client.connect(transport);
    assert.equal((await client.listTools()).tools.length,20);
    const result=await client.callTool({name:'search',arguments:{q:'oud',type:'fragrances'}});
    assert.deepEqual(JSON.parse(result.content[0].text),body);
    assert.deepEqual(calls,[{url:'/v2/search?q=oud&type=fragrances',authorization:'Bearer fixture-local',userAgent:'noteboxd-mcp/0.2.0'}]);
  } finally {await client.close(); await new Promise(resolve=>http.close(resolve));}
});
