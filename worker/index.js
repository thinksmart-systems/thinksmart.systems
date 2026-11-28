function applySecurityHeaders(headers) {
  headers.set('x-content-type-options', 'nosniff');
  headers.set('referrer-policy', 'strict-origin-when-cross-origin');
  headers.set('x-frame-options', 'DENY');
  return headers;
}

export default {
  async fetch(request, env) {
    const res = await env.ASSETS.fetch(request);
    const headers = applySecurityHeaders(new Headers(res.headers));
    return new Response(request.method === 'HEAD' ? null : res.body, {
      status: res.status,
      statusText: res.statusText,
      headers,
    });
  },
};
