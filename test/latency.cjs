// node test/latency.cjs [previous source directory]
// Same 1200-node profile and local bridge for each build. No network calls.
'use strict';
const { chromium } = require('playwright'),
  path = require('node:path'),
  assert = require('node:assert/strict');
const { pathToFileURL } = require('node:url');
function bridge(previous) {
  const nodes = Array.from({ length: 1200 }, (_, i) => ({
    name: '香港 · 测试线路 ' + i,
    type: 'VLESS',
    secure: true,
    chain: true,
  }));
  const group = { type: 'Selector', now: nodes[0].name, all: nodes.map((x) => x.name) };
  const proxies = {
    Pick: group,
    ...Object.fromEntries(nodes.map((x) => [x.name, { type: x.type, delay: 10 }])),
  };
  const info = {
    profiles: [{ id: 'a', name: 'Fixture', count: nodes.length }],
    active: 'a',
    prefs: { mode: 'rule' },
  };
  // android.10 returned static node metadata on every catalog read.
  if (previous) info.nodes = nodes;
  window.stats = { reads: 0, bytes: 0, tests: 0 };
  window.Meow = {
    status: () => JSON.stringify({ state: 'on', mode: 'rule', secure: '' }),
    send(id, op, payload) {
      const r = JSON.parse(payload);
      let res = {};
      if (op === 'locale') res = { lang: 'zh-CN' };
      if (op === 'info') res = info;
      if (op === 'profileDetails') res = { nodes, dns: 0, plain: 0 };
      if (op === 'summary') res = { name: group.now, group: 'Pick', delay: 10 };
      if (op === 'proxies') {
        stats.reads++;
        res = { proxies };
      }
      if (op === 'choose') {
        group.now = r.name;
        res = { name: r.name };
      }
      if (op === 'delay') {
        stats.tests++;
        res = { delay: 80 };
      }
      const json = JSON.stringify(res);
      stats.bytes += new TextEncoder().encode(json).length;
      queueMicrotask(() => answer(id, null, JSON.parse(json)));
    },
  };
}
async function measure(browser, dir, previous = false) {
  const p = await browser.newPage({ reducedMotion: 'reduce', viewport: { width: 390, height: 820 } });
  await p.addInitScript(bridge, previous);
  await p.goto(pathToFileURL(path.join(dir, 'assets/index.html')).href);
  await p.waitForSelector('#nodeName .countryFlag');
  const homeBytes = await p.evaluate(() => stats.bytes);
  await p.click('nav [data-do="nodes"]');
  await p.waitForSelector('.node.picked');
  const result = await p.evaluate(async () => {
    const times = [];
    const first = document.querySelector('.node');
    let created = document.querySelectorAll('.node').length,
      previous = first,
      count = created;
    const startPages = performance.now();
    while (document.querySelector('[data-do="moreNodes"]')) {
      document.querySelector('[data-do="moreNodes"]').click();
      const next = document.querySelectorAll('.node');
      if (next.length <= count) throw Error('Load more did not append nodes');
      created += next[0] === previous ? next.length - count : next.length;
      previous = next[0];
      count = next.length;
    }
    const pageMs = +(performance.now() - startPages).toFixed(1);
    limit = 240;
    renderNodes();
    const startReads = stats.reads,
      startBytes = stats.bytes;
    for (let i = 1; i <= 12; i++) {
      const btn = document.querySelectorAll('.nodeMain')[i],
        start = performance.now();
      btn.click();
      while (document.querySelector('.picked .nodeMain')?.dataset.v !== btn.dataset.v) {
        if (performance.now() - start > 3000) throw Error('selection did not update');
        await Promise.resolve();
      }
      times.push(performance.now() - start);
    }
    const reads = stats.reads - startReads,
      bytes = stats.bytes - startBytes;
    const runs = [];
    for (let i = 0; i < 3; i++) {
      const start = performance.now();
      await runBatch(document.querySelector('[data-do="test"]'));
      runs.push(Math.round(performance.now() - start));
    }
    return {
      created,
      pageMs,
      reads,
      bytes,
      selectMs: +(times.reduce((sum, t) => sum + t, 0) / times.length).toFixed(3),
      batchMs: runs.sort((a, b) => a - b)[1],
      tests: stats.tests,
    };
  });
  await p.close();
  assert.equal(result.tests, 3600);
  return { homeBytes, ...result };
}
(async () => {
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  try {
    if (process.argv[2])
      console.log('baseline', await measure(browser, path.resolve(process.argv[2]), true));
    const result = await measure(browser, path.resolve(__dirname, '..'));
    console.log('current', result);
    assert.equal(result.reads, 0);
    assert.equal(result.created, 1200);
    assert(result.homeBytes < 512);
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
