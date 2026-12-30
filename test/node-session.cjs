// Local UI integration and bridge volume check. No network or user profile.
'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

function bridge() {
  const nodes = Array.from({ length: 1200 }, (_, i) => ({
    name: '香港 ' + i,
    type: 'VLESS',
    secure: true,
    chain: true,
  }));
  const all = nodes.map((n) => n.name);
  const main = { type: 'Selector', all, now: all[1] };
  const backup = { type: 'Selector', all: [all[2], all[3]], now: all[2] };
  const global = { type: 'Selector', all: [all[4], all[5]], now: all[4] };
  const proxies = {
    Backup: backup,
    GLOBAL: global,
    Primary: main,
    ...Object.fromEntries(nodes.map((x) => [x.name, { type: x.type, delay: 46 }])),
  };
  const status = { session: 101, secure: '', state: 'on', mode: 'rule', unified: true };
  const info = {
    profiles: [{ id: 'a', name: 'Local test', count: nodes.length }],
    active: 'a',
    prefs: { mode: 'rule' },
    nodes,
  };
  window.scenario = { status, info, ops: [], pending: [], readings: [], homeBytes: 0, hold: false };
  window.Meow = {
    status: () => JSON.stringify(status),
    send(id, op, body) {
      const r = JSON.parse(body);
      scenario.ops.push([op, r]);
      let result = {};
      if (op === 'locale') result = { lang: 'zh-CN' };
      if (op === 'info') {
        const { nodes, ...metadata } = info;
        result = metadata;
      }
      if (op === 'profileDetails') {
        if (r.id !== info.active) throw Error('stale profile id');
        result = { nodes: info.nodes, dns: 2, plain: 0 };
        if (scenario.holdDetails) {
          scenario.heldDetails = [id, JSON.parse(JSON.stringify(result))];
          return;
        }
      }
      if (op === 'summary') {
        const selected = status.mode === 'global' ? global : main;
        result = { name: selected.now, delay: 46, group: selected === global ? 'GLOBAL' : 'Primary' };
      }
      if (op === 'proxies') result = { proxies, groups: ['Primary', 'Backup', 'GLOBAL'] };
      if (op === 'choose') {
        if (scenario.rejectChoice) return queueMicrotask(() => answer(id, '选择失败'));
        proxies[r.group].now = r.name;
      }
      if (op === 'mode') status.mode = info.prefs.mode = r.mode;
      if (op === 'delay' && scenario.hold) {
        scenario.pending.push(id);
        return;
      }
      if (op === 'delay') result = { delay: scenario.readings.shift() ?? 64 };
      const bytes = JSON.stringify(result);
      if (document.querySelector('#nodeName') && ['summary', 'proxies'].includes(op))
        scenario.homeBytes += new TextEncoder().encode(bytes).length;
      queueMicrotask(() => answer(id, null, JSON.parse(bytes)));
    },
  };
}

(async () => {
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  try {
    const p = await browser.newPage({ reducedMotion: 'reduce', viewport: { width: 390, height: 820 } });
    p.setDefaultTimeout(3500);
    const errors = [];
    p.on('pageerror', (e) => errors.push(e.message));
    await p.addInitScript(bridge);
    const dir = path.resolve(process.argv[2] || path.join(__dirname, '..'));
    await p.goto(pathToFileURL(path.join(dir, 'assets/index.html')).href);
    await p.waitForSelector('#nodeName .countryFlag');
    const home = await p.evaluate(() => ({
      name: $('#nodeName').innerText,
      bytes: scenario.homeBytes,
      delay: $('#homeDelay').innerText,
    }));
    console.log('1200-node home response', home);
    assert(home.bytes > 0 && home.bytes < 512, 'Home must not transfer a complete node table');
    assert.equal(home.name, '香港 1');
    assert.equal(home.delay, '46 ms');
    assert.equal(
      await p.evaluate(() => {
        const observer = new MutationObserver(() => {});
        observer.observe($('.dashboard'), { subtree: true, childList: true, attributes: true });
        live();
        const count = observer.takeRecords().length;
        observer.disconnect();
        return count;
      }),
      0,
      'unchanged traffic and uptime triggered DOM writes'
    );
    assert(
      await p
        .locator('.summary')
        .innerText()
        .then((s) => s.includes('1200 节点'))
    );
    assert.equal(await p.evaluate(() => scenario.ops.filter(([k]) => k === 'profileDetails').length), 0);
    // No static entries. The active group only contains dynamically loaded provider nodes.
    await p.evaluate(() => {
      scenario.info.nodes = [];
      Object.assign(scenario.info.profiles[0], { count: 0, providers: true });
      return reloadData();
    });
    await p.waitForSelector('#nodeName .countryFlag');
    assert.equal(await p.locator('#nodeName').innerText(), '香港 1');
    assert.match(await p.locator('.summary').innerText(), /动态节点/);
    await p.click('nav [data-do="nodes"]');
    await p.waitForSelector('.node.picked');
    assert.equal(await p.inputValue('#pick'), 'Primary');
    assert.equal(await p.locator('.node').count(), 60);
    await p.evaluate(() => {
      window.firstRow = $('.node');
      $('[data-do="moreNodes"]').click();
    });
    assert.equal(await p.locator('.node').count(), 140);
    assert(
      await p.evaluate(() => firstRow === $('.node')),
      'Loading another page rebuilt existing cards'
    );
    await p.evaluate(() => {
      scenario.rejectChoice = true;
      $('.nodeMain').click();
    });
    await p.waitForFunction(() => !$('#toast').hidden);
    assert.equal(await p.locator('.picked .nodeMain').getAttribute('data-v'), '香港 1');
    await p.evaluate(() => {
      scenario.rejectChoice = false;
      $('.nodeMain').click();
    });
    await p.waitForFunction(() => $('.picked .nodeMain').dataset.v === '香港 0');
    assert.equal(
      await p.evaluate(() => scenario.ops.filter(([op]) => op === 'choose').pop()[1].session),
      101
    );
    await p.evaluate(() => {
      scenario.hold = true;
      $('[data-do="test"]').click();
    });
    await p.waitForFunction(() => scenario.pending.length === 5);
    await p.evaluate(() => $('[data-do="test"]').click());
    assert.equal(await p.evaluate(() => scenario.ops.filter(([op]) => op === 'cancelProbes').length), 1);
    await p.evaluate(() => {
      scenario.hold = false;
      scenario.readings = [72];
      $('.delay').click();
    });
    await p.waitForFunction(() => $('.delay').innerText === '72 ms');
    await p.evaluate(async () => {
      for (const id of scenario.pending.splice(0)) answer(id, null, { delay: 999 });
      await Promise.resolve();
    });
    assert.equal(await p.locator('.delay').first().innerText(), '72 ms');
    await p.evaluate(async () => {
      scenario.info.profiles.push({ id: 'other', name: 'Other', count: 1, updated: 2 });
      apply(await rpc('info'));
    });
    await p.waitForSelector('.node.picked');
    assert.equal(
      await p.locator('.delay').first().innerText(),
      '72 ms',
      'inactive change lost the current measurement'
    );
    await p.fill('#search', '香港 1199');
    await p.click('[data-do="test"]');
    await p.waitForFunction(() => !activeBatch);
    assert(await p.isVisible('[data-do="retest"]'), 'A provider-only leaf was excluded from retesting');
    await p.click('[data-do="sort"]');
    assert.equal(
      await p.evaluate(async () => {
        let changed = 0;
        const collect = new MutationObserver((records) => {
          changed += records.length;
        });
        collect.observe($('#list'), { subtree: true, attributes: true, childList: true });
        await runBatch($('[data-do="test"]'));
        changed += collect.takeRecords().length;
        collect.disconnect();
        return changed;
      }),
      0,
      'An unchanged sorted result rebuilt the node list'
    );
    await p.fill('#search', '香港 119');
    const sortedResult = await p.evaluate(async () => {
      const oldRows = Array.from(document.querySelectorAll('.node'));
      scenario.readings = visible.map((_, i) => visible.length - i + 10);
      await runBatch($('[data-do="test"]'));
      const rows = Array.from(document.querySelectorAll('.node'));
      return {
        reordered: rows.length === 11 && rows.every((row, i) => row === oldRows[oldRows.length - 1 - i]),
        best: shortlist.map((x) => x.name),
        expected: visible.slice(0, 3),
      };
    });
    assert(sortedResult.reordered, 'Sorting recreated unchanged cards instead of moving them');
    assert.deepEqual(sortedResult.best, sortedResult.expected);
    await p.fill('#search', '');
    const crossing = await p.evaluate(async () => {
      scenario.readings = visible.map((name) => (name === '香港 1111' ? 10 : 100));
      await runBatch($('[data-do="test"]'));
      const newFirst = $('.nodeMain');
      $('[data-do="moreNodes"]').click();
      return [
        newFirst.dataset.v,
        newFirst.isConnected,
        $('.picked .nodeMain')?.dataset.v,
        new Set(Array.from(document.querySelectorAll('.nodeMain'), (el) => el.dataset.v)).size,
      ];
    });
    assert.deepEqual(crossing, ['香港 1111', true, '香港 0', 140]);
    await p.evaluate(() => {
      cache['MEOW-GAME'] = { type: 'Socks5' };
      cache['Safety'] = { type: 'Direct' };
      cache['Unknown'] = { type: 'Unavailable' };
      for (const k of ['MEOW-GAME', 'Safety', 'Unknown', 'GLOBAL']) delays.set(k, 1);
      offerRetest(['MEOW-GAME', 'Safety', 'Unknown', 'GLOBAL', '香港 1111']);
    });
    assert.deepEqual(await p.evaluate(() => shortlist.map((x) => x.name)), ['香港 1111']);
    await p.click('nav [data-do="home"]');
    await p.waitForFunction(() => $('#nodeName').innerText === '香港 0');
    await p.click('[data-do="mode"][data-v="global"]');
    await p.waitForFunction(() => $('#nodeName').innerText === '香港 4');
    await p.click('nav [data-do="nodes"]');
    await p.waitForSelector('.node.picked');
    assert.equal(await p.inputValue('#pick'), 'GLOBAL');
    assert.equal(await p.evaluate(() => scenario.ops.filter(([k]) => k === 'profileDetails').length), 0);
    await p.evaluate(() => {
      scenario.status.state = 'off';
      scenario.holdDetails = true;
      scenario.info.nodes = [{ name: 'Old profile', type: 'ss', secure: true, chain: true }];
      refreshStatus();
    });
    await p.waitForFunction(() => scenario.heldDetails);
    await p.evaluate(async () => {
      scenario.holdDetails = false;
      scenario.info.active = 'b';
      scenario.info.profiles = [{ id: 'b', count: 1, name: 'Local B' }];
      scenario.info.nodes = [{ name: 'New profile', type: 'http', secure: false, chain: true }];
      await reloadData();
      const [id, view] = scenario.heldDetails;
      answer(id, null, view);
    });
    await p.waitForFunction(() => $('.nodeMain')?.dataset.v === 'New profile');
    await p.evaluate(async () => {
      apply(await rpc('info'));
    });
    await p.waitForSelector('.nodeMain');
    assert.equal(
      await p.evaluate(() => scenario.ops.filter(([k]) => k === 'profileDetails').length),
      2,
      'unchanged active profile was parsed again'
    );
    await p.click('nav [data-do="home"]');
    await p.click('[data-do="chain"]');
    await p.waitForSelector('[data-do="hop"]');
    assert.equal(await p.locator('[data-do="hop"]').first().getAttribute('data-v'), 'New profile');
    assert.equal(await p.evaluate(() => scenario.ops.filter(([k]) => k === 'profileDetails').length), 2);
    await p.click('nav [data-do="home"]');
    await p.click('[data-do="security"]');
    assert.match(await p.locator('#view').innerText(), /配置 DNS · 2/);
    assert.equal(await p.locator('#guard').count(), 0);
    await p.evaluate(async () => {
      scenario.info.profiles[0].updated = 12345;
      scenario.info.nodes = [{ name: 'Refreshed profile', type: 'trojan', chain: true, secure: true }];
      apply(await rpc('info'));
    });
    await p.waitForSelector('#guard');
    assert.equal(await p.inputValue('#guard'), 'Refreshed profile');
    assert.equal(await p.evaluate(() => scenario.ops.filter(([k]) => k === 'profileDetails').length), 3);
    assert.deepEqual(errors, []);
    console.log(
      'PASS compact home, provider-only nodes, selection, cancellation, pagination, mode changes and profile isolation'
    );
  } finally {
    await browser.close();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
