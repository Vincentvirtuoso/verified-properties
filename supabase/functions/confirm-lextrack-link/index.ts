const headers = (origin: string | null) => {
  const allowed = Deno.env.get('AFFIL_HOMES_APP_ORIGIN') ?? '';
  return { 'Access-Control-Allow-Origin': origin === allowed ? allowed : '', 'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info', 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Vary': 'Origin', 'Content-Type': 'application/json', 'Cache-Control': 'no-store' };
};
Deno.serve((req) => {
  const responseHeaders = headers(req.headers.get('origin'));
  if (req.method === 'OPTIONS') return new Response('ok', { headers: responseHeaders });
  return new Response(JSON.stringify({ error: 'shared_auth_no_link_required' }), { status: req.method === 'POST' ? 410 : 405, headers: responseHeaders });
});
