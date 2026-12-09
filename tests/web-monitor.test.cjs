'use strict';
const assert = require('node:assert/strict');
const {test} = require('node:test');
const engine = import('../supabase/functions/web-monitor/probe.mjs');

test('only globally routable IPv4 addresses are eligible for a pinned connection', async () => {
  const {publicIPv4} = await engine;
  for (const address of ['127.0.0.1','10.0.0.1','169.254.169.254','172.16.0.1','192.168.1.1','100.64.0.1',
    '192.0.2.1','198.18.0.1','203.0.113.1','224.0.0.1','::1','::ffff:127.0.0.1','999.0.0.1']) {
    assert.equal(publicIPv4(address),false,address);
  }
  assert.equal(publicIPv4('104.21.32.1'),true);
});

test('a hostname outside the approved registry cannot start an outbound check', async () => {
  const {run} = await engine;
  for (const hostname of ['internal.invalid','127.0.0.1','cvstudio.com.ar.other.invalid','https://cvstudio.com.ar']) {
    await assert.rejects(run({hostname,security:true}),/Target not approved/);
  }
});
