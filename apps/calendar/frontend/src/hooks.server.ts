// @ts-nocheck
export async function handle({ event, resolve }) {
  const host = event.request.headers.get('host') || '';
  if (host.startsWith('kill.budd.my.id') && event.url.pathname === '/') {
    return new Response(null, { status: 302, headers: { location: '/tracking' } });
  }
  return resolve(event);
}
