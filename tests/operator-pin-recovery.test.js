import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createHandler } from '../api/operator-pin-recovery.js';

const env = {
  SUPABASE_URL:'https://supabase.invalid', SUPABASE_PUBLISHABLE_KEY:'publishable',
  SUPABASE_SERVICE_ROLE_KEY:'service', PIN_RECOVERY_ENABLED:'1',
};
const userId='aaaaaaaa-0000-4000-a000-000000000001';
const operatorId='bbbbbbbb-0000-4000-a000-000000000002';
const recoveryId='cccccccc-0000-4000-a000-000000000003';
const email='admin@adega.invalid';
const user={id:userId,email,email_confirmed_at:'2026-12-08'};
const reply=(body,status=200)=>Response.json(body,{status});
async function call(handler,body,token='Bearer account'){
  const output={headers:{}};
  await handler({method:'POST',headers:{authorization:token},body},{
    setHeader(key,value){output.headers[key]=value;},
    status(value){output.status=value;return this;},
    json(value){output.body=value;},
  });
  return output;
}

test('off, missing session or unverified email: no OTP request',async()=>{
  const unavailable=createHandler({env:{...env,PIN_RECOVERY_ENABLED:'0'},request:()=>assert.fail()});
  assert.equal((await call(unavailable,{action:'start',operatorId})).status,503);
  assert.equal((await call(unavailable,{action:'start',operatorId},'')).status,401);
  const invalid=createHandler({env,request:url=>{
    assert.match(url,/auth\/v1\/user$/);
    return reply({...user,email_confirmed_at:null});
  }});
  assert.equal((await call(invalid,{action:'start',operatorId})).status,403);
});

test('starts with native Supabase OTP only for verified email and existing account',async()=>{
  const calls=[];
  const request=(url,options)=>{
    calls.push(url);
    if(url.endsWith('/auth/v1/user'))return reply(user);
    const payload=JSON.parse(options.body);
    if(url.endsWith('/rpc/operator_pin_recovery')){
      assert.deepEqual(payload,{p_user:userId,p_email:email,p_action:'start',p_id:operatorId});
      return reply({id:recoveryId});
    }
    const target=new URL(url);
    assert.equal(target.pathname,'/auth/v1/otp');
    assert.equal(target.searchParams.get('redirect_to'),'https://adegapro.vercel.app/recuperar-pin');
    assert.deepEqual(payload,{email,create_user:false});
    return reply({});
  };
  const result=await call(createHandler({env,request}),{action:'start',operatorId,email:'not-admin@test.invalid'});
  assert.equal(result.status,200);
  assert.deepEqual(result.body,{ok:true});
  assert.equal(result.headers['Cache-Control'],'private, no-store');
  assert.equal(calls.length,3);
  assert.ok(calls.every(url=>url.startsWith(env.SUPABASE_URL)));
});

test('rate limit or native email failure is not reported as sent',async()=>{
  const request=url=>url.includes('/user')?reply(user):url.includes('/rpc/')?reply({id:recoveryId}):reply({message:'provider error'},500);
  const result=await call(createHandler({env,request}),{action:'start',operatorId});
  assert.equal(result.status,503);
  assert.ok(!JSON.stringify(result).includes('provider error'));
});

test('OTP proof is verified against the same identity; only the new-PIN grant reaches the browser',async()=>{
  let revoked=false;
  let grant;
  const request=(url,options)=>{
    if(url.endsWith('/user'))return reply(user);
    if(url.endsWith('/verify')){
      assert.deepEqual(JSON.parse(options.body),{type:'email',email,token:'012345'});
      return reply({access_token:'otp-session',user,refresh_token:'otp-refresh'});
    }
    if(url.endsWith('/logout?scope=local')){
      assert.equal(options.headers.Authorization,'Bearer otp-session');
      revoked=true;
      return new Response(null,{status:204});
    }
    const data=JSON.parse(options.body);
    if(data.p_action==='verify_attempt')return reply({id:recoveryId});
    if(data.p_action==='verified'){
      assert.equal(revoked,true);
      assert.equal(data.p_code,'012345');
      assert.equal(data.p_id,recoveryId);
      grant=data.p_grant;
    }else{
      assert.equal(data.p_grant,grant);
      assert.equal(data.p_new_pin,'8361');
    }
    return reply({status:'ok'});
  };
  const handler=createHandler({env,request});
  const verified=await call(handler,{action:'verify',code:'012345'});
  assert.deepEqual(verified.body,{grant,recoveryId});
  assert.match(grant,/^[a-f0-9]{64}$/);
  assert.equal((await call(handler,{action:'finish',recoveryId,pin:'8361'})).status,400);
  assert.deepEqual((await call(handler,{action:'finish',recoveryId,pin:'8361',grant})).body,{ok:true});
});

test('no pending challenge, bad OTP or wrong identity never creates a PIN grant',async()=>{
  for(const behavior of ['no-pending','bad-code','wrong-user']){
    const request=(url,options)=>{
      if(url.endsWith('/user'))return reply(user);
      if(url.endsWith('/verify')){
        assert.notEqual(behavior,'no-pending');
        return behavior==='bad-code'?reply({},403):reply({access_token:'another',user:{id:operatorId}});
      }
      if(url.endsWith('/logout?scope=local'))return new Response(null,{status:204});
      assert.equal(JSON.parse(options.body).p_action,'verify_attempt');
      return reply(behavior==='no-pending'?{}:{id:recoveryId});
    };
    assert.equal((await call(createHandler({env,request}),{action:'verify',code:'012345'})).status,400);
  }
});
