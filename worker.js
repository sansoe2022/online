const SERVERS = {
  pnt: [
    { id: 'pnt-1', order: 1, name: 'free16june', url: 'http://free16june.sksvpn.shop:81/server/online' },
    { id: 'pnt-2', order: 2, name: 'free17june', url: 'http://free17june.sksvpn.shop:81/server/online' },
    { id: 'pnt-3', order: 3, name: 'free3june',  url: 'http://free3june.sksvpn.shop:81/server/online' },
    { id: 'pnt-4', order: 4, name: 'free4june',  url: 'http://free4june.sksvpn.shop:81/server/online' },
    { id: 'pnt-5', order: 5, name: 'free5june',  url: 'http://free5june.sksvpn.shop:81/server/online' },
    { id: 'pnt-6', order: 6, name: 'free6june',  url: 'http://free6june.sksvpn.shop:81/server/online' },
    { id: 'pnt-7', order: 7, name: 'free7june',  url: 'http://free7june.sksvpn.shop:81/server/online' },
    { id: 'pnt-8', order: 8, name: 'free8june',  url: 'http://free8june.sksvpn.shop:81/server/online' },
    { id: 'pnt-9', order: 9, name: 'pnt9',       url: 'http://pnt9.sksvpn.shop:81/server/online' },
    { id: 'pnt-10', order: 10, name: 'pnt10',    url: 'http://pnt10.sksvpn.shop:81/server/online' },
  ],
  svpn: [
    { id: 'svpn-1', order: 1, name: 'svpn4june',  url: 'http://svpn4june.sksvpn.shop:81/server/online' },
    { id: 'svpn-2', order: 2, name: 'svpn5june',  url: 'http://svpn5june.sksvpn.shop:81/server/online' },
    { id: 'svpn-3', order: 3, name: 'svpn2june',  url: 'http://svpn2june.sksvpn.shop:81/server/online' },
    { id: 'svpn-4', order: 4, name: 'svpn3june',  url: 'http://svpn3june.sksvpn.shop:81/server/online' },
    { id: 'svpn-5', order: 5, name: 'free10june', url: 'http://free10june.sksvpn.shop:81/server/online' },
    { id: 'svpn-6', order: 6, name: 'svpn1june',  url: 'http://svpn1june.sksvpn.shop:81/server/online' },
    { id: 'svpn-7', order: 7, name: 'pnt9dec',    url: 'http://pnt9dec.sksvpn.shop:81/server/online' },
    { id: 'svpn-8', order: 8, name: 'pnt10dec',   url: 'http://pnt10dec.sksvpn.shop:81/server/online' },
    { id: 'svpn-9', order: 9, name: 'svpn10dec',  url: 'http://svpn10dec.sksvpn.shop:81/server/online' },
  ],
};

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store',
};

// Response က JSON, plain number, သို့မဟုတ် text ဘာပဲဖြစ်ဖြစ် online count ထုတ်ပေးရန်
function parseOnlineCount(rawText) {
  const text = String(rawText || '').trim();
  if (!text) return null;

  try {
    const json = JSON.parse(text);
    if (typeof json === 'number' && Number.isFinite(json)) return Math.max(0, Math.floor(json));
    if (json && typeof json === 'object') {
      const val = Number(json.online ?? json.count ?? json.users ?? json.total);
      if (Number.isFinite(val)) return Math.max(0, Math.floor(val));
    }
  } catch {
    // JSON မဟုတ်ရင် text ထဲက နံပါတ်ကို ရှာမယ်
  }

  const match = text.match(/\d+/);
  return match ? Math.max(0, parseInt(match[0], 10)) : null;
}

async function checkServer(server) {
  const start = Date.now();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 4000);

  try {
    const res = await fetch(server.url, {
      method: 'GET',
      signal: controller.signal,
      headers: { 'Accept': 'application/json, text/plain, */*' },
    });
    clearTimeout(timeout);

    if (!res.ok) {
      return { ...server, online: 0, status: 'offline', ping: null, error: `HTTP ${res.status}` };
    }

    const text = await res.text();
    const count = parseOnlineCount(text);
    const ping = Date.now() - start;

    if (count === null) {
      return { ...server, online: 0, status: 'offline', ping, error: 'Invalid response format' };
    }

    return {
      ...server,
      online: count,
      status: count >= 190 ? 'high' : 'online',
      ping,
    };
  } catch (err) {
    clearTimeout(timeout);
    return {
      ...server,
      online: 0,
      status: 'offline',
      ping: null,
      error: err.name === 'AbortError' ? 'Timeout' : 'Unreachable',
    };
  }
}

export default {
  async fetch(request) {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    const [pntResults, svpnResults] = await Promise.all([
      Promise.all(SERVERS.pnt.map(checkServer)),
      Promise.all(SERVERS.svpn.map(checkServer)),
    ]);

    const pntTotal = pntResults.reduce((sum, s) => sum + (s.status === 'offline' ? 0 : s.online), 0);
    const svpnTotal = svpnResults.reduce((sum, s) => sum + (s.status === 'offline' ? 0 : s.online), 0);

    const payload = {
      updatedAt: new Date().toISOString(),
      totals: {
        pnt: pntTotal,
        svpn: svpnTotal,
        combined: pntTotal + svpnTotal,
      },
      pnt: pntResults,
      svpn: svpnResults,
    };

    return new Response(JSON.stringify(payload), {
      status: 200,
      headers: CORS_HEADERS,
    });
  },
};
