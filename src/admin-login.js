// Username and password sign-in for the management pages (Steve, 2026-12-20:
// "It needs to be a username and password to get into it, not a token").
// Credentials come from ADMIN_USERNAME and ADMIN_PASSWORD. A good sign-in sets
// an HttpOnly, Secure, SameSite=Strict session cookie. Failed sign-ins lock the
// address out for 15 minutes after 5 tries. The Bearer token still works for
// scripts and the migration tool.
import crypto from 'node:crypto';

const COOKIE='sb_admin';
const SESSION_MS=12*60*60*1000;
const LOCK_MS=15*60*1000,MAX_FAILS=5;
const sessions=new Map();// id -> expires
const fails=new Map();// ip -> {count,until}

const digest=s=>crypto.createHash('sha256').update(String(s)).digest();
function same(a,b){return crypto.timingSafeEqual(digest(a),digest(b));}

export function loginConfigured(){return !!(process.env.ADMIN_USERNAME&&process.env.ADMIN_PASSWORD&&process.env.ADMIN_PASSWORD.length>=8);}

function cookieId(req){const m=String(req.headers.cookie||'').match(new RegExp('(?:^|;\\s*)'+COOKIE+'=([a-f0-9]{64})'));return m?m[1]:'';}

export function hasSession(req){
  const id=cookieId(req);if(!id)return false;
  const exp=sessions.get(id);if(!exp)return false;
  if(exp<Date.now()){sessions.delete(id);return false;}
  return true;
}

function setCookie(res,value,maxAge){res.setHeader('Set-Cookie',`${COOKIE}=${value}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${maxAge}`);}

// Returns {status, body} for POST /api/login.
export function login(ip,body,res){
  if(!loginConfigured())return {status:503,body:{error:'Sign-in is not set up yet. Add ADMIN_USERNAME and ADMIN_PASSWORD in Railway.'}};
  const now=Date.now(),f=fails.get(ip);
  if(f&&f.until>now)return {status:429,body:{error:'Too many failed sign-ins. Try again in 15 minutes.'}};
  const okUser=same(body?.username||'',process.env.ADMIN_USERNAME);
  const okPass=same(body?.password||'',process.env.ADMIN_PASSWORD);
  if(!(okUser&&okPass)){
    const count=(f&&f.until<=now&&f.count>=MAX_FAILS?0:(f?.count||0))+1;
    fails.set(ip,{count,until:count>=MAX_FAILS?now+LOCK_MS:0});
    return {status:401,body:{error:'Wrong username or password.'}};
  }
  fails.delete(ip);
  for(const [id,exp] of sessions)if(exp<now)sessions.delete(id);
  const id=crypto.randomBytes(32).toString('hex');
  sessions.set(id,now+SESSION_MS);
  setCookie(res,id,SESSION_MS/1000);
  return {status:200,body:{ok:true}};
}

export function logout(req,res){const id=cookieId(req);if(id)sessions.delete(id);setCookie(res,'',0);return {status:200,body:{ok:true}};}
