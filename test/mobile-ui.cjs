// Run with Node.js, Playwright and Edge. Uses a local, simulated Android bridge.
'use strict';
const { chromium } = require('playwright'),
  path = require('node:path'),
  fs = require('node:fs'),
  assert = require('node:assert/strict');
const { pathToFileURL } = require('node:url');
const dest = path.resolve(process.argv[2] || 'build/ui');
fs.mkdirSync(dest, { recursive: true });
function fixture() {
  const mib = 1048576;
  const names = [
    '香港 01 · 中环',
    '日本 01 · 东京',
    '新加坡 01',
    '美国 · 西雅图',
    '英国 · 伦敦',
    '德国 · 法兰克福',
    '韩国 · 首尔',
    '台湾 · 台北',
    '法国 · 巴黎',
    '澳大利亚 · 悉尼',
    '加拿大 · 多伦多',
    '荷兰 · 阿姆斯特丹',
    '香港 02 · 超长的节点名称 <script>',
    '日本 02 · 大阪',
  ];
  const types = ['VLESS', 'Trojan', 'Shadowsocks', 'VLESS', 'VMess', 'Hysteria2'];
  const delays = [38, 62, 81, 168, 208, 234, 69, 56, 243, 170, 194, 209, 59, 80];
  const nodes = names.map((name, i) => ({ name, type: types[i % 6], chain: true, secure: true }));
  const profiles = [
    {
      id: 'a',
      name: '蓝海网络',
      count: nodes.length,
      remote: true,
      updated: Date.now(),
      upload: 918 * mib,
      download: 45.3 * 1024 * mib,
      total: 150 * 1024 * mib,
      expire: Math.floor(Date.now() / 1000) + 2592000,
    },
    {
      id: 'b',
      name: '备用线路',
      count: 8,
      remote: true,
      updated: Date.now(),
      upload: 125 * mib,
      download: 8.2 * 1024 * mib,
      total: 100 * 1024 * mib,
    },
  ];
  const info = {
    active: 'a',
    profiles,
    nodes,
    dns: 3,
    plain: 1,
    version: '0.32.0',
    brand: 'Android',
    sdk: 35,
    prefs: { route: 'bypass', apps: ['org.example.music'], mode: 'rule', ipv6: true },
  };
  const status = {
    session: 100,
    unified: true,
    probeHost: 'cp.cloudflare.com',
    state: 'on',
    up: 28.4 * mib,
    down: 586 * mib,
    seconds: 2835,
    mode: 'rule',
    secure: '',
    restore: '',
  };
  const group = { type: 'Selector', now: names[0], all: names };
  window.fixture = { info, status, group, ops: [] };
  window.Meow = {
    status: () => JSON.stringify(status),
    send(id, op, body) {
      const r = JSON.parse(body);
      let res = {};
      window.fixture.ops.push(op);
      switch (op) {
        case 'locale':
          res = { lang: 'zh-CN' };
          break;
        case 'info':
        case 'refresh':
        case 'forget':
          res = info;
          break;
        case 'summary':
          res = { name: group.now, delay: delays[names.indexOf(group.now)] };
          break;
        case 'proxies':
          res = {
            proxies: {
              节点选择: group,
              GLOBAL: group,
              ...Object.fromEntries(nodes.map((p, i) => [p.name, { type: p.type, delay: delays[i] }])),
            },
          };
          break;
        case 'choose':
          group.now = r.name;
          break;
        case 'delay':
          if (r.session !== status.session) throw Error('stale test session');
          window.fixture.lastRetry = r.retry;
          res = {
            delay: window.fixture.samples?.[r.name]?.shift() ?? (delays[names.indexOf(r.name)] || 130),
          };
          break;
        case 'connections':
          res = {
            connections: [
              {
                id: '1',
                metadata: { host: 'example.org', destinationPort: 443, network: 'TCP' },
                chains: [group.now],
                upload: 512,
                download: 23330,
              },
            ],
          };
          break;
        case 'rules':
          res = { rules: [{ type: 'DomainSuffix', payload: 'example.org', proxy: 'DIRECT' }] };
          break;
        case 'logs':
          res = { text: 'info   VPN started\nhttps://example.org/secret\ntoken=dummy' };
          break;
        case 'apps':
          res = [
            ['音乐', 'music'],
            ['浏览器', 'web'],
            ['相册', 'gallery'],
            ['日历', 'calendar'],
            ['地图', 'map'],
            ['邮件', 'mail'],
            ['游戏中心', 'games'],
          ].map(([name, p]) => ({ name, pkg: 'org.example.' + p }));
          break;
        case 'mode':
          info.prefs.mode = status.mode = r.mode;
          break;
        case 'settings':
          info.prefs = r.prefs;
          res = info;
          break;
        case 'add':
          profiles.push({ id: 'c', name: r.name || 'File', count: 1, remote: !!r.url });
          res = info;
          break;
        case 'activate':
          info.active = r.id;
          res = info;
          break;
        case 'remove':
          profiles.splice(
            profiles.findIndex((p) => p.id === r.id),
            1
          );
          res = info;
          break;
        case 'stop':
          status.state = 'off';
          status.secure = '';
          status.up = status.down = status.seconds = 0;
          break;
        case 'start':
          status.unified = info.prefs.unified !== false;
          status.probeHost = info.prefs.gstatic ? 'www.gstatic.com' : 'cp.cloudflare.com';
          status.state = 'on';
          status.secure = r.secure || '';
          break;
        case 'dnsTest':
          res = { delay: 33 };
          break;
      }
      setTimeout(() => window.answer(id, null, JSON.parse(JSON.stringify(res))), op === 'delay' ? 90 : 2);
    },
  };
}
(async () => {
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  const page = await browser.newPage({
    viewport: { width: 393, height: 820 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    locale: 'zh-CN',
    reducedMotion: 'reduce',
  });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.setDefaultTimeout(4000);
  const click = async (selector) => page.locator(selector).first().click();
  const tab = async (name) => click(`nav [data-do="${name}"]`);
  const op = async (name) => click(`[data-do="${name}"]`);
  const shot = async (name) => {
    await page.evaluate(() => (document.getElementById('toast').hidden = true));
    await page.waitForTimeout(90);
    await page.screenshot({ path: path.join(dest, name + '.png'), scale: 'device' });
  };
  const check = async (label) => {
    const over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    assert(over <= 1, `${label} overflow ${over}`);
    const bounds = await page.evaluate(() => {
      const fab = document.getElementById('vpnFab').getBoundingClientRect();
      const bar = document.querySelector('nav').getBoundingClientRect();
      const tabs = [...document.querySelectorAll('#tabs button')];
      return (
        fab.width >= 48 &&
        fab.height >= 48 &&
        fab.bottom <= bar.top - 12 &&
        innerWidth - fab.right >= 12 &&
        innerWidth - fab.right <= 24 &&
        tabs.length === 5 &&
        tabs.every((b) => Math.abs(b.offsetWidth - tabs[0].offsetWidth) <= 1) &&
        Math.abs(tabs[2].getBoundingClientRect().left + tabs[2].offsetWidth / 2 - innerWidth / 2) < 1 &&
        document.elementFromPoint(fab.left + 24, fab.top + 24).closest('button')?.id === 'vpnFab'
      );
    });
    assert(bounds, `${label} VPN button overlaps controls`);
  };
  try {
    await page.addInitScript(fixture);
    await page.goto(pathToFileURL(path.resolve(__dirname, '../assets/index.html')).href);
    await page.waitForSelector('.hero');
    await page.waitForSelector('#nodeName .countryFlag');
    await page.evaluate(() => {
      traffic = Array.from({ length: 30 }, (_, i) =>
        [Math.abs(Math.sin(i * 0.71)) * ((i % 5) + 1), Math.abs(Math.cos(i * 0.61)) * ((i % 4) + 1)].map(
          (x) => x * 1024
        )
      );
      rate = [3.6 * 1048576, 186 * 1024];
      live();
    });
    await shot('home');
    await check('home');
    assert(
      await page.evaluate(
        () =>
          document.querySelector('.quick').getBoundingClientRect().bottom <=
          document.querySelector('#vpnFab').getBoundingClientRect().top
      ),
      'home shortcuts overlap VPN button'
    );
    await op('handoff');
    await page.waitForSelector('.drawer [data-do="stop"]');
    await page.keyboard.press('Escape');
    assert(!(await page.isVisible('#sheet')));
    await page.evaluate(() => document.documentElement.classList.add('night'));
    await shot('night');
    await page.evaluate(() => document.documentElement.classList.remove('night'));
    await tab('nodes');
    await page.waitForSelector('.node');
    await shot('nodes');
    await check('nodes');
    assert.match(await page.locator('.nodeBar').innerText(), /统一延迟 · cp\.cloudflare\.com/);
    await op('sort');
    await op('layout');
    await page.waitForSelector('.nodes.list');
    await page.fill('#search', '日本');
    assert.equal(await page.locator('.node').count(), 2);
    await click('.nodeMain');
    await page.waitForSelector('.node.picked');
    await page.fill('#search', '');
    await op('test');
    await op('test');
    await page.waitForTimeout(200);
    assert(await page.evaluate(() => fixture.ops.filter((x) => x === 'delay').length < 14));
    await op('test');
    await page.waitForFunction(() => activeBatch === null);
    const before = await page.evaluate(() => fixture.group.now);
    await op('retest');
    await page.waitForSelector('[data-do="useBest"]');
    assert.equal(await page.evaluate(() => fixture.group.now), before);
    assert.match(await page.locator('#suggest').innerText(), /38 ms/);
    await shot('fastest');
    await op('useBest');
    await page.waitForFunction(() => fixture.group.now === fixture.info.nodes[0].name);
    assert.equal(await page.locator('.node.picked').count(), 1);
    await op('test');
    await page.waitForSelector('[data-do="retest"]');
    await op('retest');
    await op('test');
    await page.waitForTimeout(260);
    assert.equal(await page.locator('#suggest').innerText(), '');
    await page.evaluate(() => {
      const nodes = fixture.info.nodes;
      fixture.samples = {
        [nodes[0].name]: [38, 0],
        [nodes[7].name]: [56, 320, 58],
        [nodes[12].name]: [59, 61, 60],
      };
    });
    await op('test');
    await page.waitForSelector('[data-do="retest"]');
    await op('retest');
    await page.waitForSelector('[data-do="useBest"]');
    assert.match(await page.locator('#suggest').innerText(), /台湾[\s\S]*58 ms/);
    assert(await page.evaluate(() => fixture.group.now === fixture.info.nodes[0].name));
    // Reconnect entirely between polls. Old measurements must not return.
    await page.evaluate(() => {
      document.querySelector('[data-do="test"]').click();
      fixture.status.session++;
      refreshStatus();
    });
    await page.waitForTimeout(220);
    assert(await page.evaluate(() => delays.size === 0 && activeBatch === null && !recommendation));
    await page.waitForSelector('.node.picked');
    await page.evaluate(() => {
      document.querySelector('[data-do="test"]').click();
      const filter = document.querySelector('#search');
      filter.value = '日本';
      filter.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await page.waitForTimeout(220);
    assert(await page.evaluate(() => delays.size === 0 && activeBatch === null && visible.length === 2));
    await page.fill('#search', '');
    await page.evaluate(() => {
      fixture.samples = { [fixture.info.nodes[0].name]: [0] };
    });
    await click('.delay');
    await page.waitForFunction(() => delays.get(fixture.info.nodes[0].name) === 0);
    assert.equal(await page.locator('.delay').first().innerText(), '超时');
    await page.evaluate(() => {
      fixture.samples = { [fixture.info.nodes[0].name]: [0, 43] };
    });
    await op('test');
    await page.waitForSelector('[data-do="retryFailed"]');
    const testsBeforeRetry = await page.evaluate(() => fixture.ops.filter((x) => x === 'delay').length);
    await op('retryFailed');
    await page.waitForFunction(() => !activeBatch && delays.get(fixture.info.nodes[0].name) === 43);
    assert.equal(
      await page.evaluate(() => fixture.ops.filter((x) => x === 'delay').length),
      testsBeforeRetry + 1
    );
    assert.equal(await page.locator('[data-do="retryFailed"]').count(), 0);
    assert(await page.evaluate(() => fixture.lastRetry));
    await op('layout');
    await tab('profiles');
    await shot('profiles');
    await op('import');
    assert.match(await page.locator('#sheet').innerText(), /sing-box/);
    assert(!(await page.isVisible('#vpnFab')));
    await shot('import');
    await click('[data-do="source"][data-v="yaml"]');
    await page.fill('#yaml', 'proxies: []');
    await page.fill('#title', 'Example <test>');
    await op('paste');
    await page.waitForSelector('.profile:nth-child(4)');
    assert.equal(await page.locator('test').count(), 0);
    await click('[data-do="remove"][data-v="c"]');
    await op('confirmRemove');
    await page.waitForSelector('.profile:nth-child(4)', { state: 'detached' });
    await tab('apps');
    await page.waitForSelector('[data-pkg]');
    await shot('apps');
    await click('[data-do="route"][data-v="game"]');
    assert(await page.isVisible('#gamePort'));
    await tab('more');
    await shot('settings');
    await op('security');
    await shot('security');
    await op('back');
    await op('chain');
    await op('hop');
    await op('hop');
    await op('raise');
    await shot('chain');
    await op('back');
    await op('logs');
    await page.waitForSelector('pre');
    assert(!/dummy|example\.org/.test(await page.locator('pre').innerText()));
    await op('back');
    await tab('home');
    await page.waitForSelector('#vpnFab[data-do="stop"]');
    await click('.power');
    await page.waitForSelector('#vpnFab[data-do="start"]');
    await shot('start');
    await tab('more');
    await op('networkPage');
    assert(await page.isChecked('#unified'));
    assert.equal(await page.inputValue('#probeHost'), 'cf');
    await shot('network-delay');
    await click('#unified');
    await page.selectOption('#probeHost', 'gs');
    await op('network');
    await page.waitForFunction(() => fixture.info.prefs.unified === false && fixture.info.prefs.gstatic);
    await tab('profiles');
    await page.evaluate(() => {
      const fab = document.getElementById('vpnFab');
      fab.click();
      fab.click();
    });
    await page.waitForSelector('#vpnFab[data-do="stop"]');
    assert.equal(await page.evaluate(() => fixture.ops.filter((x) => x === 'start').length), 1);
    await tab('nodes');
    await page.waitForSelector('.node.picked');
    assert.match(await page.locator('.nodeBar').innerText(), /完整连接 · www\.gstatic\.com/);
    await tab('profiles');
    await page.evaluate(() => {
      fixture.status.state = 'stopping';
      refreshStatus();
    });
    assert(await page.isDisabled('#vpnFab'));
    await page.evaluate(() => {
      fixture.status.state = 'on';
      refreshStatus();
    });
    await click('#vpnFab');
    await page.waitForSelector('#vpnFab[data-do="start"]');
    await tab('home');
    await page.evaluate(() => {
      fixture.status.state = 'pending';
      refreshStatus();
    });
    assert(await page.isDisabled('#vpnFab'));
    assert(await page.isDisabled('.power'));
    await page.evaluate(() => {
      fixture.status.state = 'off';
      refreshStatus();
    });
    assert(await page.isEnabled('#vpnFab'));
    await tab('apps');
    await click('[data-do="route"][data-v="only"]');
    await page.waitForSelector('[data-pkg]');
    await click('[data-pkg="org.example.web"]');
    await op('saveApps');
    await page.waitForFunction(() => fixture.info.prefs.route === 'only');
    await tab('home');
    await click('[data-do="mode"][data-v="global"]');
    await page.waitForFunction(() => fixture.status.mode === 'global');
    await click('#vpnFab');
    await page.waitForSelector('.power[data-do="stop"]');
    await page.evaluate(() => {
      $('#toast').hidden = true;
    });
    for (const [w, h, lang] of [
      [320, 620, 'zh-CN'],
      [360, 740, 'en'],
      [412, 860, 'ja'],
      [840, 540, 'zh-TW'],
    ]) {
      await page.setViewportSize({ width: w, height: h });
      await page.evaluate((lang) => {
        locale = lang;
        document.documentElement.lang = lang;
        draw();
      }, lang);
      for (const name of [
        'home',
        'nodes',
        'profiles',
        'apps',
        'more',
        'chain',
        'networkPage',
        'security',
        'connections',
        'rules',
        'logs',
      ]) {
        await page.evaluate((k) => go(k), name);
        await page.waitForTimeout(40);
        await check(name + w);
        if (name === 'home' || (w === 320 && name === 'nodes')) await shot(name + w);
        const clearance = await page.evaluate(() => {
          window.scrollTo(0, document.documentElement.scrollHeight);
          const gap =
            document.querySelector('#vpnFab').getBoundingClientRect().top -
            document.querySelector('.page').getBoundingClientRect().bottom;
          window.scrollTo(0, 0);
          return gap;
        });
        assert(clearance >= 10, name + w + ' cannot scroll last row above VPN button');
      }
    }
    await page.setViewportSize({ width: 393, height: 820 });
    await page.evaluate(() => {
      fixture.info.profiles = [];
      fixture.info.nodes = [];
      fixture.info.active = 'direct';
      fixture.info.prefs = {};
      fixture.status.state = 'off';
      fixture.status.up = fixture.status.down = 0;
      go('home');
      return reloadData();
    });
    await page.waitForSelector('[data-do="start"]');
    await shot('welcome');
    await click('.summary [data-do="import"]');
    assert(await page.evaluate(() => goBack()));
    assert(!(await page.isVisible('#sheet')));
    assert.deepEqual(errors, []);
    console.log(
      'PASS pages, simulated bridge, node selection, batch stop, profiles, route, VPN, logs, system back, themes, 4 locales and sizes.'
    );
  } finally {
    console.log(errors.slice(0, 4));
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
