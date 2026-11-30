const STONE = '\x1b[38;2;242;240;234m';
const MUTED = '\x1b[38;2;168;165;158m';
const DIM = '\x1b[38;2;120;117;110m';
const BOLD = '\x1b[1m';
const RESET = '\x1b[0m';

const ANSI_CARD = `
  ${STONE}████████▀▀▀▀▀▀█▀▀▀▀▀▀█${RESET}   ${BOLD}${STONE}THINKSMART SYSTEMS${RESET}
  ${STONE}██████████     ▀▄    █${RESET}   ${MUTED}Calm, local-first instruments for first-principles thinking.${RESET}
  ${STONE}███████████▄     █   █${RESET}
  ${STONE}████████████     ██  █${RESET}   ${STONE}INSTRUMENTS${RESET}
  ${STONE}████████████      █  █${RESET}     M3         ${MUTED}https://m3.thinksmart.systems${RESET}
  ${STONE}█████████████      █ █${RESET}     Slowpage   ${MUTED}https://slowpage.app${RESET}
  ${STONE}████████████▀    ▄▄▀ █${RESET}
  ${STONE}████████████     ██  █${RESET}   ${STONE}SUBSTRATE${RESET}
  ${STONE}████████████     █▀  █${RESET}     Alan       ${MUTED}https://alanworks.app${RESET}
  ${STONE}████████     █       █${RESET}
  ${STONE}████████▄▄▄▄▄█▄▄▄▄▄▄▄█${RESET}   ${STONE}PRINCIPLES${RESET}
                             Primary sources and exact arithmetic
                             Local-first ownership in inspectable files
                             Human sovereignty over final judgment

  ${DIM}https://thinksmart.systems · hello@thinksmart.systems${RESET}
  ${DIM}https://github.com/thinksmart-systems${RESET}
`;

function withSecurityHeaders(headers, isRoot) {
  headers.set('x-content-type-options', 'nosniff');
  headers.set('referrer-policy', 'strict-origin-when-cross-origin');
  headers.set('x-frame-options', 'DENY');
  if (isRoot) {
    headers.set('vary', 'User-Agent');
  }
  return headers;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.hostname === 'www.thinksmart.systems') {
      return Response.redirect(`https://thinksmart.systems${url.pathname}${url.search}`, 301);
    }

    const ua = (request.headers.get('user-agent') || '').toLowerCase();
    const isRoot = url.pathname === '/' || url.pathname === '' || url.pathname === '/index.html';

    if (isRoot && (ua.includes('curl') || ua.includes('wget') || ua.includes('httpie'))) {
      const headers = withSecurityHeaders(
        new Headers({
          'content-type': 'text/plain; charset=utf-8',
          'cache-control': 'public, max-age=300',
        }),
        true,
      );
      return new Response(request.method === 'HEAD' ? null : ANSI_CARD, { status: 200, headers });
    }

    const res = await env.ASSETS.fetch(request);
    const headers = withSecurityHeaders(new Headers(res.headers), isRoot);
    return new Response(request.method === 'HEAD' ? null : res.body, {
      status: res.status,
      statusText: res.statusText,
      headers,
    });
  },
};
