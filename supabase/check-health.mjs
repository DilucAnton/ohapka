// Node 20+. Use only the project's publishable key, never a service-role key.
const base = new URL(process.env.SUPABASE_URL || '');
const key = process.env.SUPABASE_PUBLISHABLE_KEY || '';
if (base.protocol !== 'https:' || !/^[a-z0-9-]+\.supabase\.co$/.test(base.hostname) || base.port || base.username || base.password || !key.startsWith('sb_publishable_')) {
  throw Error('A hosted Supabase URL and publishable key are required');
}
const url = new URL('/rest/v1/rpc/ohapka_health', base);
const res = await fetch(url, {headers: {apikey: key}, redirect: 'error', signal: AbortSignal.timeout(12000)});
if (!res.ok) throw Error('Supabase readiness: HTTP ' + res.status);
if ((await res.json()) !== true) throw Error('Unexpected readiness response');
console.log('Supabase database is reachable');
