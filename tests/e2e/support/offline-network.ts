// By default Playwright passes unhandled requests through. Keep test traffic on
// loopback, including navigations with a fragment and extension worker requests.
export const offlineBrowserArgs = [
  '--disable-background-networking',
  '--no-proxy-server',
  '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1, EXCLUDE [::1]',
];
