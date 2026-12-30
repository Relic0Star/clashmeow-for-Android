'use strict';
const $ = (s) => document.querySelector(s),
  view = $('#view'),
  wait = new Map();
let seq = 0,
  data,
  prefs,
  state = {},
  page = 'home',
  locale = 'zh-CN',
  cache = {},
  groups = [],
  group = '',
  delays = new Map(),
  logs = '',
  timer,
  epoch = 0,
  appList = [],
  chosen = new Set(),
  batch = 0;
let hops = [],
  route = 'all',
  busy = 0;
const extras = {
  动态节点: ['Dynamic nodes', '動的ノード', '動態節點'],
  连接后加载动态节点: [
    'Connect to load dynamic nodes',
    '接続後に動的ノードを読み込みます',
    '連線後載入動態節點',
  ],
  重测失败项: ['Retry failed', '失敗分を再測定', '重測失敗項'],
  统一延迟: ['Unified delay', '統一遅延', '統一延遲'],
  完整连接: ['Full connection', '接続全体', '完整連線'],
  测速地址: ['Test endpoint', 'テスト先', '測速位址'],
  手动测速: ['Manual test', '手動テスト', '手動測速'],
  '复用同一条 HTTPS 连接测第二次响应。关闭后包含首次拨号和握手。': [
    'Time the second response on the same HTTPS connection. Turn off to include dialing and handshakes.',
    '同じ HTTPS 接続で 2 回目の応答を計測します。オフにすると接続とハンドシェイクを含みます。',
    '沿用同一條 HTTPS 連線測第二次回應。關閉後包含首次撥號和交握。',
  ],
  分流: ['Routing', '振り分け', '分流'],
  更多: ['More', 'その他', '更多'],
  节点: ['Nodes', 'ノード', '節點'],
  '连接 VPN': ['Connect', '接続', '連線 VPN'],
  '断开 VPN': ['Disconnect', '切断', '中斷 VPN'],
  未连接: ['Offline', '未接続', '未連線'],
  已连接: ['Connected', '接続中', '已連線'],
  正在连接: ['Connecting', '接続処理中', '正在連線'],
  正在断开: ['Disconnecting', '切断中', '正在中斷'],
  本次上传: ['Uploaded', '送信量', '本次上傳'],
  本次下载: ['Downloaded', '受信量', '本次下載'],
  本地直连: ['Direct only', '直接接続', '本機直連'],
  当前配置: ['Profile', 'プロファイル', '目前設定'],
  管理订阅: ['Profiles', '購読管理', '管理訂閱'],
  导入订阅: ['Add profile', '購読を追加', '匯入訂閱'],
  添加订阅: ['Add profile', '購読を追加', '新增訂閱'],
  本地文件: ['Local file', 'ファイル', '本機檔案'],
  已启用: ['Active', '使用中', '已啟用'],
  全部应用: ['All apps', 'すべて', '全部應用'],
  仅选中: ['Include', '選択のみ', '僅選取'],
  绕过: ['Exclude', '除外', '繞過'],
  游戏分流: ['Games', 'ゲーム', '遊戲分流'],
  网络设置: ['Network', 'ネットワーク', '網路設定'],
  网络保护: ['Session guard', 'セッション保護', '本次保護'],
  访问发布页: ['Releases', 'リリース', '發佈頁'],
  '系统 VPN 设置': ['VPN settings', 'VPN 設定', '系統 VPN 設定'],
  后台运行: ['App settings', 'アプリ設定', '背景執行'],
  保存设置: ['Save', '保存', '儲存設定'],
  连接后可选择节点并测速: [
    'Connect to select and test nodes.',
    '接続後にノード選択とテストができます。',
    '連線後可選擇節點並測速',
  ],
  直连配置不提供代理节点: ['No proxy nodes in this profile.', '直接接続用です。', '直連設定沒有代理節點'],
  '请先断开 VPN 再保存': [
    'Disconnect before saving.',
    '保存前に切断してください。',
    '請先中斷 VPN 再儲存',
  ],
  暂无数据: ['No data', 'データなし', '暫無資料'],
  保存分流: ['Save routing', '保存', '儲存分流'],
  更多设置: ['More settings', 'その他の設定', '更多設定'],
  没有匹配项: ['No matches', '一致なし', '沒有符合項目'],
  按名称或地区搜索: ['Search name or region', '名前・地域を検索', '依名稱或地區搜尋'],
  按应用名或包名搜索: ['Search apps', 'アプリを検索', '搜尋應用或套件名'],
  保存链路: ['Save chain', '保存', '儲存鏈路'],
  '粘贴 YAML、sing-box JSON 或分享链接': [
    'Paste YAML, sing-box JSON or share links',
    'YAML・sing-box JSON・共有リンクを貼り付け',
    '貼上 YAML、sing-box JSON 或分享連結',
  ],
  'sing-box 仅导入节点，不导入路由和 DNS': [
    'sing-box imports nodes only, without routing or DNS',
    'sing-box はノードのみ取り込みます。ルートと DNS は対象外です',
    'sing-box 僅匯入節點，不含路由和 DNS',
  ],
  '未找到兼容的 sing-box 出站节点': [
    'No compatible sing-box outbounds',
    '対応する sing-box ノードがありません',
    '未找到相容的 sing-box 出站節點',
  ],
  使用配置: ['Use', '使用', '使用設定'],
  加载更多: ['Load more', 'さらに表示', '載入更多'],
  连接后查看: ['Connect to view', '接続後に表示', '連線後查看'],
  '只有直连规则，连接不会隐藏你的 IP。': [
    'Direct only. Connecting will not hide your IP.',
    '直接接続では IP は隠れません。',
    '僅有直連規則，連線不會隱藏 IP。',
  ],
};
function t(x) {
  return (
    (extras[x] || [])[['en', 'ja', 'zh-TW'].indexOf(locale)] ||
    (window.MeowLanguages ? MeowLanguages.tr(x) : x)
  );
}
const esc = (x) =>
  String(x == null ? '' : x).replace(
    /[&<>"']/g,
    (a) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[a]
  );
const tr = (x) => esc(t(x)),
  btn = (op, text, val = '', cls = '') =>
    `<button class="${cls}" data-do="${op}" data-v="${esc(val)}">${tr(text)}</button>`;
const row = (a, b = '') => `<div class="row">${a}${b}</div>`,
  small = (x) => `<small>${x}</small>`,
  h = (x) => `<h2>${tr(x)}</h2>`,
  card = (x) => `<section>${x}</section>`,
  actions = (...a) => `<div class="actions">${a.join('')}</div>`;
const opts = (a, v) =>
  a
    .map(
      ([key, name]) => `<option value="${esc(key)}" ${v === key ? 'selected' : ''}>${esc(name)}</option>`
    )
    .join('');
const field = (id, placeholder, type = 'text') =>
  `<input autocomplete="off" spellcheck="false" type="${type}" id="${id}" aria-label="${tr(placeholder)}" placeholder="${tr(placeholder)}">`;
const tick = (id, label, on) =>
  `<label class="row switch">${tr(label)}<input id="${id}" type="checkbox" ${on ? 'checked' : ''}></label>`;
function say(text) {
  const box = $('#toast');
  box.textContent = t(text);
  box.hidden = false;
  clearTimeout(timer);
  timer = setTimeout(() => (box.hidden = true), 3600);
}
function rpc(action, payload = {}) {
  return new Promise((resolve, reject) => {
    wait.set(++seq, { resolve, reject });
    Meow.send(seq, action, JSON.stringify(payload));
  });
}
function answer(id, err, res) {
  const f = wait.get(id);
  if (!f) return;
  wait.delete(id);
  if (err) f.reject(new Error(err));
  else f.resolve(res);
}
function fmt(b) {
  b = Number(b) || 0;
  let i = 0;
  while (b >= 1024 && i < 4) {
    b /= 1024;
    i++;
  }
  return (i ? b.toFixed(b >= 100 ? 0 : 1) : b) + ' ' + ['B', 'KB', 'MB', 'GB', 'TB'][i];
}
function duration(n) {
  return [Math.floor(n / 3600), Math.floor(n / 60) % 60, n % 60]
    .map((x) => String(x).padStart(2, '0'))
    .join(':');
}

Object.assign(extras, {
  节点: ['Proxies', 'プロキシ', '節點'],
  概览: ['Home', 'ホーム', '概覽'],
  订阅: ['Profiles', '購読', '訂閱'],
  设置: ['Settings', '設定', '設定'],
  代理模式: ['Routing mode', 'モード', '代理模式'],
  导入: ['Import', 'インポート', '匯入'],
  连接时长: ['Duration', '接続時間', '連線時間'],
  本次流量: ['Traffic', '通信量', '本次流量'],
  下载: ['Download', '受信', '下載'],
  上传: ['Upload', '送信', '上傳'],
  当前节点: ['Current proxy', '現在のプロキシ', '目前節點'],
  当前订阅: ['Profile', 'プロファイル', '目前訂閱'],
  选择节点: ['Select proxy', 'プロキシを選択', '選擇節點'],
  暂无订阅: ['No profiles', '購読なし', '暫無訂閱'],
  添加后可选择代理节点: [
    'Import a profile to see proxies.',
    '購読を追加してください。',
    '新增後可選擇代理節點',
  ],
  快速访问: ['Shortcuts', 'ショートカット', '快速存取'],
  安全保护: ['Protection', '保護', '安全保護'],
  连接详情: ['Connections', '接続一覧', '連線詳情'],
  运行日志: ['Logs', 'ログ', '執行日誌'],
  网络工具: ['Tools', 'ツール', '網路工具'],
  系统与界面: ['System & appearance', 'システムと表示', '系統與介面'],
  节点列表: ['Proxies', 'プロキシ', '節點清單'],
  按延迟排序: ['Sort by latency', '遅延順', '依延遲排序'],
  默认排序: ['Original order', '既定の順序', '預設排序'],
  切换布局: ['Change layout', '表示を切替', '切換版面'],
  停止测速: ['Stop', '停止', '停止測速'],
  测速中: ['Testing', '測定中', '測速中'],
  已选: ['Selected', '選択済み', '已選'],
  返回: ['Back', '戻る', '返回'],
  关闭: ['Close', '閉じる', '關閉'],
  订阅链接: ['URL', 'URL', '訂閱連結'],
  粘贴内容: ['Paste', '貼り付け', '貼上內容'],
  从文件导入: ['Import a file', 'ファイルから追加', '從檔案匯入'],
  '配置名称（选填）': ['Name (optional)', '名前（任意）', '設定名稱（選填）'],
  最近更新: ['Updated', '最終更新', '最近更新'],
  流量用量: ['Data used', '通信量', '流量用量'],
  已跳过无效节点: ['Invalid entries skipped', '無効な項目を除外', '已略過無效節點'],
  '通过链接、文件或文本导入配置。': [
    'Add a URL, file or text.',
    'URL、ファイル、テキストから追加できます。',
    '透過連結、檔案或文字匯入設定。',
  ],
  代理组: ['Proxy group', 'グループ', '代理組'],
  '仅在断开 VPN 后可保存修改。': [
    'Disconnect the VPN before saving.',
    '変更を保存するには VPN を切断してください。',
    '斷開 VPN 後才可儲存變更。',
  ],
  分流方式: ['App routing', 'アプリのルール', '分流方式'],
  已选应用: ['Selected apps', '選択済みアプリ', '已選應用'],
  '允许选中的应用使用 VPN。': [
    'Only selected apps use the VPN.',
    '選択したアプリだけが VPN を使います。',
    '僅選取的應用使用 VPN。',
  ],
  '选中的应用绕过 VPN，其他应用遵循当前策略。': [
    'Selected apps bypass the VPN.',
    '選択したアプリは VPN を使いません。',
    '選取的應用略過 VPN，其他應用遵循目前策略。',
  ],
  '所有应用遵循当前策略。': [
    'All apps follow the active policy.',
    '全アプリにルールを適用します。',
    '所有應用遵循目前策略。',
  ],
  仅选中: ['Include', '選択のみ', '僅選取'],
  绕过: ['Exclude', '除外', '略過'],
  '游戏使用本机 SOCKS5，需要 Android 10 及支持 UDP 的外部服务。': [
    'Games use local SOCKS5. Requires Android 10+ and a UDP service.',
    'ゲームにはローカル SOCKS5 を使用します。Android 10 以降と UDP 対応サービスが必要です。',
    '遊戲使用本機 SOCKS5，需要 Android 10 及支援 UDP 的外部服務。',
  ],
  本地端口: ['Local port', 'ローカルポート', '本機連接埠'],
  选择应用: ['Select apps', 'アプリを選択', '選擇應用'],
  '切换前请先断开其他 VPN。': [
    'Disconnect other VPNs first.',
    '他の VPN を先に切断してください。',
    '切換前請先斷開其他 VPN。',
  ],
  分流规则: ['Routing rules', 'ルール', '分流規則'],
  已关闭: ['Off', 'オフ', '已關閉'],
  打开: ['Open', '開く', '開啟'],
  恢复保护: ['Resume', '保護を再開', '恢復保護'],
  使用配置: ['Use', '使用', '使用設定'],
  连接后可测速和切换节点: [
    'Connect to test or switch proxies.',
    '接続後に測定や切り替えができます。',
    '連線後可測速和切換節點',
  ],
  正在读取: ['Loading…', '読み込み中…', '正在讀取…'],
  '正在校验配置…': ['Checking profile…', '検証中…', '正在驗證設定…'],
  该模式由当前策略锁定: [
    'Locked by the active policy',
    '現在のルールで固定されています',
    '此模式已被目前策略鎖定',
  ],
  无可用节点: ['No proxies available', 'プロキシがありません', '沒有可用節點'],
  断开并交给加速器: ['Disconnect for accelerator', 'VPN を切断して切り替え', '斷開並交給加速器'],
  '断开当前 VPN 后，请在加速器中连接。': [
    'Connect in your accelerator after disconnecting.',
    '切断後はゲームアプリから接続してください。',
    '斷開目前 VPN 後，請在加速器中連線。',
  ],
  断开连接: ['Disconnect', '切断', '斷開連線'],
  已用: ['Used', '使用量', '已用'],
  已锁定: ['Locked', '固定', '已鎖定'],
  '当前配置没有兼容的加密节点。': [
    'No compatible encrypted proxy in this profile.',
    '対応する暗号化プロキシがありません。',
    '目前設定沒有相容的加密節點。',
  ],
});
Object.assign(extras, {
  加速器: ['Games', 'ゲーム', '加速器'],
  自动恢复: ['Resume', '自動再開', '自動恢復'],
  '配置 DNS': ['Profile DNS', '設定の DNS', '設定 DNS'],
  明文或未知: ['Plain or unknown', '平文または不明', '明文或未知'],
  指定节点: ['Proxy', 'プロキシ', '指定節點'],
  '阻断 HTTP 端口': ['Block HTTP ports', 'HTTP ポートを遮断', '阻擋 HTTP 連接埠'],
  '域名、IP 或 CIDR，每行一条': [
    'Domain, IP or CIDR, one per line',
    'ドメイン、IP、CIDR を 1 行に 1 件',
    '網域、IP 或 CIDR，每行一條',
  ],
  确认开启并记住: ['Confirm and remember', '有効にして記憶', '確認開啟並記住'],
  待恢复: ['Pending', '再開待ち', '待恢復'],
  节点顺序: ['Hop order', '経由順', '節點順序'],
  至少添加两个不同的节点: [
    'Add at least two different proxies.',
    '異なるプロキシを 2 つ以上追加してください。',
    '至少新增兩個不同的節點',
  ],
  '按入口 → 中继 → 出口依次添加。启用后使用规则模式，代理链只转发 TCP，阻断 UDP。关闭后恢复原配置。': [
    'Add proxies from entry to exit. Chains use rule mode, forward TCP and block UDP. Disabling restores your profile.',
    '入口から出口の順に追加します。ルールモードで TCP のみを転送し、UDP は遮断します。無効にすると元の設定に戻ります。',
    '按入口 → 中繼 → 出口依次新增。啟用後使用規則模式，僅轉送 TCP 並阻擋 UDP。關閉後還原原設定。',
  ],
  '仅使用所选加密节点和 DoH。阻断常见高风险端口。连接成功后会记住设置，下次启动自动尝试恢复。手动断开会取消恢复。':
    [
      'Uses the selected encrypted proxy and DoH. Blocks common high-risk ports. A successful connection resumes on launch until you disconnect manually.',
      '選択した暗号化プロキシと DoH を使い、リスクの高いポートを遮断します。接続後は次回起動時に自動再開します。手動で切断すると解除されます。',
      '僅使用選取的加密節點和 DoH，阻擋常見高風險連接埠。連線成功後會自動嘗試恢復，手動斷開會取消恢復。',
    ],
  '若要在 VPN 断开时阻止联网，请在系统 VPN 设置中核对「始终开启 VPN」和「阻止未使用 VPN 的连接」。恢复失败时应用会停止连接，不会自动改用直连。':
    [
      'To block traffic when disconnected, check Always-on VPN and Block connections without VPN in Android settings. Failed recovery stops the VPN without switching to direct mode.',
      '切断時の通信を防ぐには、Android の常時接続 VPN と VPN 以外の接続をブロックする設定を確認してください。復旧失敗時には直接接続に切り替えません。',
      '若要在 VPN 斷開時阻止連網，請在系統中確認「一律啟用 VPN」和「封鎖未使用 VPN 的連線」。恢復失敗時不會切換至直連。',
    ],
  '关闭时沿用配置 DNS。未指定上游时使用内置 TCP DNS。IPv6 关闭时不开放 IPv6 旁路。': [
    'When off, use profile DNS or built-in TCP DNS if no upstream is set. Disabling IPv6 also blocks IPv6 bypass.',
    'オフの場合はプロファイルの DNS、未設定なら内蔵 TCP DNS を使用します。IPv6 を無効にすると迂回も遮断します。',
    '關閉時沿用設定 DNS。未指定上游時使用內建 TCP DNS。關閉 IPv6 時不開放 IPv6 旁路。',
  ],
  '使用内置 DNS': ['Built-in DNS', '内蔵 DNS', '使用內建 DNS'],
  '测试 DNS': ['Test DNS', 'DNS テスト', '測試 DNS'],
  加密双跳试测: ['Test two hops', '2 ホップを試す', '加密雙跳試測'],
  测试链路: ['Test chain', '接続テスト', '測試鏈路'],
  关闭链路: ['Disable chain', '無効にする', '關閉鏈路'],
  可用节点: ['Available proxies', '利用可能なプロキシ', '可用節點'],
  开启网络保护: ['Enable protection', '保護を有効にする', '開啟網路保護'],
  取消恢复: ['Cancel resume', '再開を解除', '取消恢復'],
  移除: ['Remove', '削除', '移除'],
  '试测中…': ['Testing…', '測定中…', '試測中…'],
  请先关闭链路并选择全部应用: [
    'Disable the proxy chain and select All apps first.',
    'チェーンを無効にして、すべてのアプリを選んでください。',
    '請先關閉鏈路並選擇全部應用',
  ],
  此策略组由内核管理: ['Automatic proxy group', '自動選択グループです', '此策略群組由核心管理'],
  '请输入订阅链接或 YAML': [
    'Enter a URL or YAML.',
    'URL または YAML を入力してください。',
    '請輸入訂閱連結或 YAML',
  ],
});
Object.assign(extras, {
  复测优选: ['Retest best', '再測定', '複測優選'],
  三次中位数: ['Median of 3', '3 回の中央値', '三次中位數'],
  切换至此节点: ['Switch', '切り替え', '切換至此節點'],
  没有连续三次成功的节点: [
    'No proxy passed all three tests.',
    '3 回とも成功したノードがありません。',
    '沒有連續三次成功的節點',
  ],
  复测中: ['Retesting', '再測定中', '複測中'],
});
const paths = {
  home: 'M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1Z',
  nodes: 'M3 12a9 9 0 1 1 18 0 9 9 0 1 1-18 0M3 12h18M12 3c-5 5-5 13 0 18 5-5 5-13 0-18Z',
  profiles: 'M6 3h8l5 5v12a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1Zm8 0v6h5M9 13h6m-6 4h4',
  apps: 'M4 4h6v6H4z M14 4h6v6h-6z M4 14h6v6H4z M14 14h6v6h-6z',
  more: 'M9 5 10 2h4l1 3 2 1 3-.5 2 3.5-2 2v2l2 2-2 3.5-3-.5-2 1-1 3h-4l-1-3-2-1-3 .5L2 15l2-2v-2L2 9l2-3.5L7 6Z M9 12a3 3 0 1 0 6 0 3 3 0 1 0-6 0',
  chain: 'M10 13a4 4 0 0 0 6 .5l4-4a4 4 0 0 0-6-6l-2 2M14 11a4 4 0 0 0-6-.5l-4 4a4 4 0 0 0 6 6l2-2',
  security: 'M12 2 3.5 5.5V11q0 7 8.5 11 8.5-4 8.5-11V5.5ZM8 12l3 3 5-6',
  connections: 'M2 12h5l3-8 4 16 3-8h5',
  rules: 'M5 4v16m0-14h13l-3 3 3 3H5m0 4h8',
  logs: 'M5 3h14v18H5zM9 8h6m-6 4h6m-6 4h4',
  clock: 'M3 12a9 9 0 1 0 18 0 9 9 0 1 0-18 0M12 7v5l3.5 2',
  down: 'M12 4v16m-7-7 7 7 7-7',
  up: 'M12 20V4m-7 7 7-7 7 7',
  power: 'M12 2v9M6 5a9 9 0 1 0 12 0',
  next: 'M9 6l6 6-6 6',
  back: 'M20 12H4m7-7-7 7 7 7',
  add: 'M12 4v16M4 12h16',
  x: 'M6 6l12 12M6 18 18 6',
  check: 'M4 12l5 5L20 6',
  search: 'M3 10a7 7 0 1 1 14 0 7 7 0 1 1-14 0Zm12 5 6 6',
  sort: 'M4 6h16M4 12h11M4 18h6',
  list: 'M4 5h1m4 0h11M4 12h1m4 0h11M4 19h1m4 0h11',
  speed: 'M4 18a10 10 0 1 1 16 0ZM12 14l5-6M6 13h1m1-5 1 1m3-4v1',
  refresh: 'M20 11a8 8 0 0 0-14-5L3 9m0-6v6h6m-5 4a8 8 0 0 0 14 5l3-3m0 6v-6h-6',
  cloud: 'M6 18a4 4 0 0 1-1-8 7 7 0 0 1 13-1 4.5 4.5 0 0 1 0 9Z',
  game: 'M9 6H7q-3 0-4 6l-1 5q0 4 4 2l3-3h6l3 3q4 2 4-2l-1-5q-1-6-4-6ZM6 11h4M8 9v4m7-2h.1M18 9h.1',
  battery: 'M4 6h14v12H4zM21 10v4M12 8l-3 4h4l-3 4',
  vpn: 'M3 10h18v11H3zM7 10V7a5 5 0 0 1 10 0v3m-5 4v3',
  lang: 'M3 5h12M9 2v3m4 0Q11 14 3 17m2-9q2 5 7 7m1 6 4-11 4 11m-6-4h4',
  network: 'M2 8q10-9 20 0M5 12q7-7 14 0m-11 4q4-4 8 0m-4 4h.1',
  release: 'M14 3h7v7m0-7L10 14m0-10H4v16h16v-6',
  server: 'M3 4h18v6H3zm0 10h18v6H3zm4-7h.1M7 17h.1',
  only: 'M4 5h6v6H4zm10 0h6v6h-6zM4 15h6v5H4zm10 2 2 2 5-5',
  bypass: 'M3 7h12m-4-4 4 4-4 4M3 17h18m-4-4 4 4-4 4',
  rule: 'M5 4v11a4 4 0 0 0 4 4h10m-4-4 4 4-4 4M5 12l6-6h8m-4-4 4 4-4 4',
  direct: 'M3 12h17m-7-7 7 7-7 7',
  trash: 'M4 6h16m-13 0 1 15h8l1-15M9 6V3h6v3',
};
const icon = (k) =>
  `<svg aria-hidden="true" viewBox="0 0 24 24"><path d="${paths[k] || paths.nodes}"/></svg>`;
const ib = (op, key, label, v = '', cls = '') =>
  `<button class="ib ${cls}" data-do="${op}" data-v="${esc(v)}" aria-label="${tr(label)}">${icon(key)}</button>`;
const nav = { home: '概览', nodes: '节点', profiles: '订阅', apps: '分流', more: '设置' };
const titles = {
  ...nav,
  nodes: '代理节点',
  apps: '应用分流',
  chain: '链式代理',
  security: '网络保护',
  connections: '连接详情',
  rules: '分流规则',
  logs: '运行日志',
  networkPage: '网络设置',
};
const routes = { all: '全部应用', only: '仅选中', bypass: '绕过', game: '游戏分流' };
const modeLabels = { rule: '规则', global: '全局', direct: '直连' };
let parent = 'home',
  layout = 'grid',
  sorted = false,
  activeBatch = null,
  nodeIndex = new Map(),
  lastSample,
  traffic = [],
  currentProxy = '',
  viewSession,
  rate = [0, 0],
  sheetOrigin;
const isOn = () => state.state === 'on';
const nodeRows = new Map();
const probing = new Set();
let shortlist = [],
  recommendation = null;
const subhead = (x) => `<h2 class="caption">${tr(x)}</h2>`;
const search = (placeholder) =>
  `<label class="search">${icon('search')}${field('search', placeholder, 'search')}</label>`;
const tile = (k, c = '') => `<span class="tile ${c}">${icon(k)}</span>`;
const line = (op, k, title, value = '', c = '') =>
  `<button class="line" data-do="${op}">${tile(k, c)}<span class="grow">${tr(title)}</span>${value ? `<small>${value}</small>` : ''}${icon('next')}</button>`;
function locked() {
  return state.secure || (prefs.chain || []).length || prefs.route === 'game';
}
function current() {
  return data.profiles.find((x) => x.id === data.active) || { name: t('本地直连'), id: 'direct' };
}
function profileCount(profile) {
  const count = Number(profile.count ?? data.nodes?.length) || 0;
  return profile.providers && !count ? tr('动态节点') : count + ' ' + tr('节点');
}
function goBack() {
  if (!$('#sheet').hidden) {
    closeSheet();
    return true;
  }
  if (page === 'home') return false;
  go(nav[page] ? 'home' : parent);
  return true;
}
function go(p) {
  if (p === page) {
    window.scrollTo(0, 0);
    return;
  }
  $('#toast').hidden = true;
  if (!$('#sheet').hidden) closeSheet();
  if (nav[page] && !nav[p]) parent = page;
  limit = 60;
  page = p;
  window.scrollTo(0, 0);
  draw();
}
function apply(d) {
  const profile = d.profiles.find((p) => p.id === d.active);
  const sameProfile =
    data &&
    d.active === data.active &&
    profile?.updated === current().updated &&
    profile?.count === current().count &&
    profile?.providers === current().providers;
  if (sameProfile && !d.nodes && data.nodes) {
    d.nodes = data.nodes;
    d.dns = data.dns;
    d.plain = data.plain;
  }
  if (!sameProfile || viewSession !== state.session) {
    group = '';
    delays.clear();
    currentProxy = '';
  }
  viewSession = state.session;
  if (!data || data.nodes !== d.nodes) nodeIndex = new Map((d.nodes || []).map((x) => [x.name, x]));
  data = d;
  prefs = d.prefs;
  cache = {};
  draw();
}
// Keep only display fields for this loaded profile. The engine supplies the
// live list. Offline browsing, relay setup and security also need eligibility.
async function loadProfileDetails(n) {
  const target = data;
  try {
    if (!target.detailsTask) target.detailsTask = rpc('profileDetails', { id: target.active });
    const details = await target.detailsTask;
    if (target !== data) return;
    target.nodes = details.nodes;
    target.dns = details.dns;
    target.plain = details.plain;
    nodeIndex = new Map(target.nodes.map((x) => [x.name, x]));
    if (n === epoch) draw();
  } catch (e) {
    if (target === data && n === epoch) view.innerHTML = card(esc(e.message) + btn('reload', '重试'));
  } finally {
    delete target.detailsTask;
  }
}
async function reloadData() {
  try {
    locale = (await rpc('locale')).lang;
    document.documentElement.lang = locale;
    state = JSON.parse(Meow.status());
    closeSheet();
    apply(await rpc('info'));
  } catch (e) {
    view.innerHTML = card(esc(e.message) + btn('reload', '重试'));
  }
}
let vpnCommand = '';
function syncVpnControls() {
  const fab = $('#vpnFab');
  const on = isOn();
  const pending = !!vpnCommand || (!on && state.state !== 'off');
  const stopping = vpnCommand === 'stop' || state.state === 'stopping';
  const label = pending
    ? stopping
      ? '正在断开'
      : '正在连接'
    : on
      ? '断开 VPN'
      : state.restore
        ? '恢复保护'
        : '连接 VPN';
  fab.hidden = false;
  fab.dataset.do = on ? 'stop' : 'start';
  fab.setAttribute('aria-label', t(label));
  fab.setAttribute('aria-busy', String(pending));
  fab.title = t(label);
  fab.disabled = pending;
  const power = $('.power');
  if (power) power.disabled = pending;
}
async function toggleVpn(op) {
  if (vpnCommand || state.state !== (op === 'start' ? 'off' : 'on')) return;
  if (op === 'stop') closeSheet();
  vpnCommand = op;
  syncVpnControls();
  try {
    await rpc(op);
  } finally {
    vpnCommand = '';
    refreshStatus();
    syncVpnControls();
  }
}
function chromeUI() {
  const actionsByPage = {
    home: ib('logs', 'logs', '运行日志') + ib('security', 'security', '网络保护'),
    nodes:
      ib('sort', 'sort', sorted ? '默认排序' : '按延迟排序', '', sorted ? 'tinted' : '') +
      ib('layout', layout === 'grid' ? 'list' : 'apps', '切换布局'),
    profiles: ib('import', 'add', '添加订阅', '', 'primary'),
    apps: btn('saveApps', '保存分流', '', 'small primary'),
  };
  const head =
    page === 'home'
      ? '<img src="icon.svg" width="34" height="34" alt=""><h1>Clash Meow</h1>'
      : (nav[page] ? '' : ib('back', 'back', '返回')) + `<h1>${tr(titles[page])}</h1>`;
  $('header').innerHTML = head + (actionsByPage[page] || '');
  const tab = nav[page] ? page : parent;
  $('#tabs').innerHTML = Object.keys(nav)
    .map(
      (k) =>
        `<button data-do="${k}" ${k === tab ? 'class="active" aria-current="page"' : ''}><span>${icon(k)}</span>${tr(nav[k])}</button>`
    )
    .join('');
}
function draw() {
  if (!data) return;
  nodeRows.clear();
  shortlist = [];
  recommendation = null;
  epoch++;
  invalidateProbes();
  activeBatch = null;
  chromeUI();
  view.dataset.page = page;
  if (!data.nodes && (page === 'chain' || page === 'security' || (page === 'nodes' && !isOn()))) {
    view.innerHTML = card(small(tr('正在读取')));
    syncVpnControls();
    loadProfileDetails(epoch);
    return;
  }
  const builder = { home, profiles, nodes, apps, more, chain, security, networkPage }[page] || tools;
  view.innerHTML = `<div class="page">${builder()}</div>`;
  syncVpnControls();
  live();
  if (
    page === 'home' &&
    isOn() &&
    data.active !== 'direct' &&
    !state.secure &&
    !prefs.chain?.length &&
    (locked() || prefs.mode !== 'direct')
  )
    homeNode(epoch).catch(() => {});
  if (page === 'nodes') {
    const n = epoch;
    loadNodes(n).catch((e) => {
      if (n === epoch) {
        cache = {};
        group = '';
        renderNodes();
        say(e.message);
      }
    });
  }
  if (page === 'apps') loadApps(epoch).catch((e) => say(e.message));
  if (page === 'chain') renderChain();
  if (['connections', 'rules', 'logs'].includes(page)) loadTool(epoch).catch((e) => say(e.message));
}
function home() {
  const on = isOn(),
    off = state.state === 'off',
    direct = data.active === 'direct',
    mode = locked() ? 'rule' : prefs.mode || 'rule';
  const title = on ? '已连接' : off ? '未连接' : state.state === 'stopping' ? '正在断开' : '正在连接';
  const hero = `<section class="hero ${on ? 'online' : ''}"><div class="heroBody">
 <div class="status"><i></i>${state.secure ? tr('网络保护') : 'Android VPN'}</div>
 <h2>${tr(title)}</h2><div id="uptime">${icon('clock')}<span>00:00:00</span></div>
 <button class="power" data-do="${on ? 'stop' : 'start'}" ${on || off ? '' : 'disabled'}>${icon('power')}${tr(on ? '断开 VPN' : state.restore ? '恢复保护' : '连接 VPN')}</button></div></section>`;
  const stats = `<button class="stats panel" data-do="connections" aria-label="${tr('连接详情')}">${['down', 'up'].map((key, i) => `<span class="metric ${key}"><span class="metricName">${icon(key)}${tr(i ? '上传' : '下载')}</span><span class="speed" id="${key}Rate"></span><small id="${key}"></small><svg class="spark" viewBox="0 0 72 36" preserveAspectRatio="none" aria-hidden="true"><path class="area"/><path class="curve"/></svg></span>`).join('')}</button>`;
  const modes = `<div class="modes"><div class="row">${subhead('代理模式')}${locked() ? small(tr('已锁定')) : ''}</div><div class="seg">${Object.keys(
    modeLabels
  )
    .map(
      (k) =>
        `<button data-do="mode" data-v="${k}" aria-pressed="${mode === k}" class="${mode === k ? 'active' : ''}">${icon(k === 'global' ? 'nodes' : k)}${tr(modeLabels[k])}</button>`
    )
    .join('')}</div></div>`;
  const profile = `<section class="panel summary">
 <button class="line" data-do="${direct && !data.profiles.length ? 'import' : 'profiles'}">${tile('profiles')}<span class="grow"><small>${tr('当前配置')}</small><b>${esc(current().name)}</b></span><span class="hint">${direct ? tr(data.profiles.length ? '管理订阅' : '导入订阅') : profileCount(current())}</span>${icon('next')}</button>
 ${
   direct
     ? `<p class="note">${tr('只有直连规则，连接不会隐藏你的 IP。')}</p>`
     : `<button class="line" data-do="nodes">${tile('nodes', 'cyan')}<span class="grow"><small>${tr('当前节点')}</small><b id="nodeName">${esc(state.secure || (prefs.chain || []).join(' → ') || (mode === 'direct' ? t('直连') : on ? currentProxy || t('选择节点') : t('连接后查看')))}</b></span><span class="hint" id="homeDelay"></span>${icon('next')}</button>`
 }
 </section>`;
  const shortcuts = [
    ['chain', '链式代理'],
    ['security', '安全保护'],
    ['connections', '连接详情'],
  ];
  if (on) shortcuts.push(['handoff', '加速器']);
  const quick = `<section class="quick panel ${on ? 'four' : ''}">${shortcuts.map(([k, s]) => `<button data-do="${k}">${icon(k === 'handoff' ? 'game' : k)}${tr(s)}</button>`).join('')}</section>`;
  return `<div class="dashboard"><div>${hero}${state.error ? card('<p class="warn">' + esc(state.error) + '</p>') : ''}${stats}</div><div>${modes}${profile}${quick}</div></div>`;
}
async function homeNode(n) {
  const { name, delay } = await rpc('summary', { session: state.session });
  if (n !== epoch || !$('#nodeName')) return;
  currentProxy = name || '';
  $('#nodeName').innerHTML = name ? identify(name) : tr('选择节点');
  const v = delays.get(name) ?? delay;
  if (v > 0) $('#homeDelay').textContent = v + ' ms';
}
function sample() {
  const now = performance.now(),
    bytes = [state.down || 0, state.up || 0];
  if (
    !isOn() ||
    !lastSample ||
    now - lastSample.time > 4000 ||
    state.seconds < lastSample.seconds ||
    bytes.some((v, i) => v < lastSample.bytes[i])
  ) {
    traffic = [];
    rate = [0, 0];
  } else {
    rate = bytes.map((v, i) => ((v - lastSample.bytes[i]) * 1000) / Math.max(1, now - lastSample.time));
    traffic.push(rate);
    if (traffic.length > 30) traffic.shift();
  }
  lastSample = isOn() ? { time: now, bytes, seconds: state.seconds } : null;
}
const flatSpark =
  'M' + Array.from({ length: 30 }, (_, i) => ((i * 72) / 29).toFixed(1) + ',34.0').join(' ');
function live() {
  if (!$('#up')) return;
  const clock = $('#uptime span'),
    time = duration(isOn() ? state.seconds || 0 : 0);
  if (clock.textContent !== time) clock.textContent = time;
  ['down', 'up'].forEach((key, i) => {
    const [n, u] = fmt(Math.round(rate[i])).split(' ');
    const speed = $('#' + key + 'Rate');
    if (speed.textContent !== n + ' ' + u + '/s') speed.innerHTML = `<strong>${n}</strong> ${u}/s`;
    const total = $('#' + key),
      value = fmt(state[key]);
    if (total.textContent !== value) total.textContent = value;
    const curve = $('.' + key + ' .curve');
    let path = flatSpark;
    if (traffic.some((pair) => pair[i] > 0)) {
      const values = traffic.map((pair) => pair[i]),
        max = Math.max(1024, ...values);
      path =
        'M' +
        Array(30 - values.length)
          .fill(0)
          .concat(values)
          .map((v, k) => `${((k * 72) / 29).toFixed(1)},${(34 - (31 * v) / max).toFixed(1)}`)
          .join(' ');
    }
    if (curve.getAttribute('d') === path) return;
    curve.setAttribute('d', path);
    $('.' + key + ' .area').setAttribute('d', path + ' V36 H0Z');
  });
}
function profiles() {
  const list = [{ name: t('本地直连'), id: 'direct', count: 0 }, ...data.profiles];
  list.sort(
    (a, b) =>
      Number(b.id === data.active) - Number(a.id === data.active) ||
      Number(a.id === 'direct') - Number(b.id === 'direct')
  );
  return (
    (!data.profiles.length
      ? `<section class="empty">${tile('cloud')}<h2>${tr('暂无订阅')}</h2>${small(tr('通过链接、文件或文本导入配置。'))}${btn('import', '添加订阅', '', 'primary')}</section>`
      : '') +
    list
      .map((p) => {
        const selected = p.id === data.active,
          local = p.id === 'direct',
          used = Number(p.upload || 0) + Number(p.download || 0);
        const total = Number(p.total || 0),
          ratio = total ? Math.min(100, (used / total) * 100) : 0;
        return `<section class="profile ${selected ? 'chosen' : ''}">
 <div class="row">${tile(local ? 'direct' : p.remote ? 'cloud' : 'profiles', local ? 'neutral' : '')}<div class="grow"><h2>${esc(p.name)}</h2>${local ? '' : small(profileCount(p) + (p.updated ? ' · ' + tr('最近更新') + ' ' + new Date(p.updated).toLocaleDateString(locale) : ''))}</div>${selected ? `<span class="activeTag">${icon('check')}${tr('已启用')}</span>` : ''}</div>
 ${p.nodesOnly ? small(tr('sing-box 仅导入节点，不导入路由和 DNS')) : ''}
 ${p.skipped ? small(tr('已跳过无效节点') + ' · ' + p.skipped) : ''}
 ${total || used ? `<div class="usage">${row(small(tr('流量用量')), `<b>${fmt(used)}${total ? ' / ' + fmt(total) : ''}</b>`)}${total ? `<div class="track"><i style="width:${ratio}%"></i></div>` : ''}</div>` : ''}
 ${p.expire ? small(tr('到期时间') + ' · ' + new Date(p.expire * 1000).toLocaleDateString(locale)) : ''}
 ${local ? small(tr('只有直连规则，连接不会隐藏你的 IP。')) : ''}
 ${local && selected ? '' : `<div class="profileActions">${!selected && !local ? ib('remove', 'trash', '删除', p.id, 'warn') : ''}<span class="grow"></span>${p.remote ? `<button data-do="refresh" data-v="${esc(p.id)}">${icon('refresh')}${tr('更新')}</button>` : ''}${selected ? btn('nodes', '代理节点') : btn('activate', '使用配置', p.id, 'primary')}</div>`}</section>`;
      })
      .join('')
  );
}
function showSheet(content) {
  const el = $('#sheet');
  sheetOrigin = document.activeElement;
  el.innerHTML = `<div class="scrim" data-do="dismiss"></div><div class="drawer" role="dialog" aria-modal="true" aria-labelledby="dialogName">${content}</div>`;
  el.hidden = false;
  document.body.classList.add('modal');
  for (const part of [$('header'), view, $('nav'), $('#vpnFab')]) part.inert = true;
  $('.drawer button')?.focus({ preventScroll: true });
}
function closeSheet() {
  if ($('#sheet').hidden) return;
  $('#sheet').hidden = true;
  $('#sheet').innerHTML = '';
  document.body.classList.remove('modal');
  for (const part of [$('header'), view, $('nav'), $('#vpnFab')]) part.inert = false;
  if (sheetOrigin?.isConnected) sheetOrigin.focus({ preventScroll: true });
}
const dialogTitle = (x) => row(`<h2 id="dialogName">${tr(x)}</h2>`, ib('dismiss', 'x', '关闭'));
function importSheet() {
  showSheet(
    dialogTitle('添加订阅') +
      `<div class="seg"><button class="active" data-do="source" data-v="url">${tr('订阅链接')}</button>${btn('source', '粘贴内容', 'yaml')}</div>` +
      field('title', '配置名称（选填）') +
      `<div id="viaUrl">${field('url', 'HTTPS URL', 'url')}</div><div id="viaText" hidden><textarea id="yaml" placeholder="${tr('粘贴 YAML、sing-box JSON 或分享链接')}" spellcheck="false"></textarea></div>` +
      small(tr('sing-box 仅导入节点，不导入路由和 DNS')) +
      btn('add', '导入订阅', '', 'primary wide') +
      `<button class="wide flat" data-do="file">${icon('profiles')}${tr('从文件导入')}</button>`
  );
}
function nodes() {
  const measurement =
    isOn() && !state.secure
      ? small(
          tr('手动测速') +
            ' · ' +
            (typeof state.unified === 'boolean'
              ? tr(state.unified ? '统一延迟' : '完整连接') + ' · '
              : '') +
            esc(state.probeHost || 'www.gstatic.com')
        )
      : '';
  return `<div class="nodeBar"><div id="groups"></div>${search('按名称或地区搜索')}
 ${measurement}
 <div class="row"><small id="count">${tr('正在读取')}</small>${isOn() && !state.secure ? `<button data-do="test" class="small">${icon('speed')}${tr('批量测速')}</button>` : small(tr(state.secure ? '已锁定' : '连接后可测速和切换节点'))}</div><div id="suggest"></div></div><div id="list"></div>`;
}
function identify(name) {
  try {
    const info = MeowRegions.describe(name, '');
    return (info.badge || '') + `<span class="truncate">${esc(info.name || name)}</span>`;
  } catch (_) {
    return esc(name);
  }
}
function matches(n, q) {
  try {
    return MeowRegions.matches(n, '', q);
  } catch (_) {
    return n.toLowerCase().includes(q);
  }
}
let limit = 60,
  visible = [];
async function loadNodes(n) {
  const snapshot = isOn() ? await rpc('proxies', { session: state.session }) : {};
  if (n !== epoch) return;
  cache = snapshot.proxies || {};
  groups = (snapshot.groups || Object.keys(cache)).filter((k) => Array.isArray(cache[k]?.all));
  if (!groups.includes(group))
    group =
      state.mode === 'global' && groups.includes('GLOBAL')
        ? 'GLOBAL'
        : groups.find((k) => k !== 'GLOBAL') || groups[0] || '';
  $('#groups').innerHTML = groups.length
    ? `<label class="groupSelect">${icon('server')}<select id="pick" aria-label="${tr('代理组')}">${opts(
        groups.map((k) => [k, k + '  ·  ' + cache[k].all.length]),
        group
      )}</select></label>`
    : '';
  renderNodes();
}
const latency = (n) =>
  delays.has(n)
    ? delays.get(n)
    : Number(cache[n]?.delay ?? cache[n]?.history?.slice(-1)[0]?.delay) || null;
const quality = (v) => (v === null ? '' : v <= 0 ? 'bad' : v < 150 ? 'fast' : v < 350 ? 'fair' : 'slow');
const latencyText = (v) => (v === null ? t('测速') : v === 0 ? t('超时') : v < 0 ? t('失败') : v + ' ms');
function renderNodes(keepRows = false) {
  const previous = visible;
  const g = group && cache[group],
    q = $('#search').value.trim().toLowerCase();
  const all = g ? g.all : (data.nodes || []).map((n) => n.name);
  visible = q ? all.filter((n) => matches(n, q)) : sorted ? all.slice() : all;
  if (sorted) {
    const rank = (n) => {
      const value = latency(n);
      return value > 0 ? value : Infinity;
    };
    visible.sort((a, b) => rank(a) - rank(b));
  }
  const list = $('#list');
  if (keepRows && previous.length === visible.length) {
    // A measurement already updated each visible badge. Move only rows whose
    // rank changed. Fall back to rendering if new nodes entered this page.
    const count = Math.min(limit, visible.length);
    let start = 0;
    while (start < count && visible[start] === previous[start]) start++;
    if (start === count) return;
    const rows = visible.slice(start, count).map((name) => nodeRows.get(name));
    if (nodeRows.size === count && rows.every(Boolean)) {
      let anchor = list.children[start];
      for (const row of rows) {
        if (row === anchor) anchor = anchor.nextElementSibling;
        else list.insertBefore(row, anchor);
      }
      return;
    }
  }
  $('#count').textContent = visible.length + ' ' + t('节点') + (sorted ? ' · ' + t('按延迟排序') : '');
  list.className = 'nodes ' + layout;
  list.replaceChildren();
  nodeRows.clear();
  if (visible.length) appendNodes(0);
  else if (!q && !isOn() && current().providers)
    list.innerHTML = `<section class="empty">${tile('cloud')}<h2>${tr('连接后加载动态节点')}</h2></section>`;
  else
    list.innerHTML = `<section class="empty">${tile(q ? 'search' : 'nodes')}<h2>${tr(q ? '没有匹配项' : '无可用节点')}</h2>${!q ? small(tr('添加后可选择代理节点')) + btn('profiles', '管理订阅', '', 'primary') : ''}</section>`;
  const test = $('[data-do="test"]');
  if (test) test.disabled = !visible.length && !activeBatch;
}
function appendNodes(start) {
  const g = group && cache[group],
    can = g && /^(selector|select)$/i.test(g.type) && !state.secure,
    list = $('#list');
  if (start) list.querySelector('[data-do="moreNodes"]')?.remove();
  const last = list.lastElementChild;
  list.insertAdjacentHTML(
    'beforeend',
    visible
      .slice(start, limit)
      .map((n) => {
        const selected = g && n === g.now,
          meta = cache[n] || nodeIndex.get(n) || {},
          v = latency(n);
        return `<div class="node ${selected ? 'picked' : ''}">
 <button class="nodeMain" data-do="${can ? 'choose' : 'noop'}" data-v="${esc(n)}" aria-pressed="${!!selected}"><span class="nodeTitle">${identify(n)}${selected ? icon('check') : ''}</span><small>${esc(meta.type || '—')}</small></button>
 ${isOn() && !state.secure ? `<button data-do="delay" class="delay ${quality(v)}" data-v="${esc(n)}" aria-label="${tr('测速')} ${esc(n)}">${esc(latencyText(v))}</button>` : ''}</div>`;
      })
      .join('') + (visible.length > limit ? btn('moreNodes', '加载更多', '', 'wide') : '')
  );
  for (
    let row = last ? last.nextElementSibling : list.firstElementChild;
    row?.classList.contains('node');
    row = row.nextElementSibling
  ) {
    nodeRows.set(row.firstElementChild.dataset.v, row);
  }
}
async function chooseNode(name) {
  const n = epoch,
    key = group,
    g = cache[key];
  if (!g || !isOn() || state.secure || !g.all.includes(name)) return;
  if (activeBatch && shortlist.length) stopBatch();
  await rpc('choose', { group: key, name, session: state.session });
  if (n !== epoch || cache[key] !== g) return;
  const old = g.now;
  g.now = name;
  if (group !== key) return;
  for (const value of [old, name]) {
    const row = nodeRows.get(value);
    if (!row) continue;
    const picked = value === name;
    row.classList.toggle('picked', picked);
    row.firstElementChild.setAttribute('aria-pressed', String(picked));
    const title = row.querySelector('.nodeTitle');
    title.querySelector('svg')?.remove();
    if (picked) title.insertAdjacentHTML('beforeend', icon('check'));
  }
  clearSuggestion();
}
function clearSuggestion() {
  shortlist = [];
  recommendation = null;
  if ($('#suggest')) $('#suggest').replaceChildren();
}
function offerRetest(names) {
  const g = cache[group];
  if (!g || !isOn() || state.secure) return;
  const failed = names.some((name) => delays.get(name) <= 0);
  if (failed) $('#suggest').innerHTML = btn('retryFailed', '重测失败项', '', 'small');
  if (!/^(selector|select)$/i.test(g.type)) return;
  // Never recommend a policy group, DIRECT, a reject rule or an unknown adapter.
  shortlist = [];
  const reserved = /^(direct|reject.*|pass(-rule)?|compatible|dns|blackhole|meow-(game|secure|chain))$/i;
  const supported =
    /^(shadowsocks|ss|socks5|http|vmess|vless|trojan|hysteria2|trusttunnel|anytls|snell|wireguard|masque)$/i;
  for (const name of names) {
    const v = delays.get(name);
    if (!(v > 0) || (shortlist.length === 3 && v >= shortlist[2].samples[0])) continue;
    const node = cache[name];
    if (!node || Array.isArray(node.all) || reserved.test(name) || !supported.test(node.type)) continue;
    let i = shortlist.length;
    while (i && shortlist[i - 1].samples[0] > v) i--;
    shortlist.splice(i, 0, { name, samples: [v] });
    if (shortlist.length > 3) shortlist.pop();
  }
  if (shortlist.length)
    $('#suggest').insertAdjacentHTML(
      'afterbegin',
      btn('retest', '复测优选', '', failed ? 'small' : 'small wide')
    );
}
async function retest() {
  if (!shortlist.length || activeBatch || state.secure || !isOn()) return;
  const id = invalidateProbes(),
    n = epoch,
    items = shortlist;
  activeBatch = id;
  const el = $('[data-do="test"]');
  el.textContent = t('停止测速');
  $('#suggest').textContent = t('复测中') + '…';
  for (let pass = 0; pass < 2; pass++) {
    await Promise.all(
      items
        .filter((item) => item.samples.every((v) => v > 0))
        .map(async (item) => {
          await probe(item.name, n, id);
          if (id === batch) item.samples.push(delays.get(item.name));
        })
    );
    if (id !== batch) return;
  }
  const valid = items.filter((item) => item.samples.length === 3 && item.samples.every((v) => v > 0));
  for (const item of valid) item.median = item.samples.slice().sort((a, b) => a - b)[1];
  const best = valid.sort((a, b) => a.median - b.median)[0];
  stopBatch();
  if (sorted) renderNodes(true);
  if (!best) {
    say('没有连续三次成功的节点');
    return;
  }
  recommendation = best.name;
  $('#suggest').innerHTML = `<div class="row"><div class="grow"><b>${esc(best.name)}</b>
    ${small(tr('三次中位数') + ' · ' + best.median + ' ms')}</div>${
      cache[group]?.now === best.name
        ? small(tr('已选'))
        : btn('useBest', '切换至此节点', '', 'small primary')
    }</div>`;
}
function invalidateProbes() {
  if (probing.size) {
    probing.clear();
    rpc('cancelProbes').catch(() => {});
  }
  return ++batch;
}
async function probe(name, n = epoch, session = batch, retry = false) {
  if (probing.has(name)) return '';
  probing.add(name);
  let v;
  try {
    const x = await rpc('delay', { name, session: state.session, retry });
    v = x.delay > 0 ? Number(x.delay) : 0;
  } catch (_) {
    v = -1;
  }
  if (epoch !== n || session !== batch) return '';
  probing.delete(name);
  delays.set(name, v);
  const b = nodeRows.get(name)?.querySelector('.delay');
  const text = latencyText(v);
  if (b) {
    const cls = 'delay ' + quality(v);
    if (b.textContent !== text) b.textContent = text;
    if (b.className !== cls) b.className = cls;
  }
  return text;
}
function stopBatch() {
  clearSuggestion();
  invalidateProbes();
  activeBatch = null;
  const el = $('[data-do="test"]');
  if (el) {
    el.innerHTML = icon('speed') + tr('批量测速');
    el.disabled = !visible.length;
  }
}
async function runBatch(el, failedOnly = false) {
  if (activeBatch) {
    stopBatch();
    if (sorted) renderNodes(true);
    return;
  }
  const candidates = [...new Set(visible)];
  const q = failedOnly ? candidates.filter((name) => delays.get(name) <= 0) : candidates;
  if (!q.length || !isOn() || state.secure) return;
  clearSuggestion();
  const id = invalidateProbes(),
    n = epoch,
    filterAtStart = $('#search').value;
  let index = 0,
    finished = 0;
  activeBatch = id;
  el.disabled = false;
  let pendingFrame = false;
  const progress = () => {
    pendingFrame = false;
    if (batch === id) el.textContent = t('停止测速') + '  ' + finished + '/' + q.length;
  };
  progress();
  await Promise.all(
    Array.from({ length: Math.min(q.length, failedOnly ? 2 : 5) }, async () => {
      while (index < q.length && batch === id && isOn()) {
        await probe(q[index++], n, id, failedOnly);
        if (batch === id) {
          finished++;
          if (!pendingFrame) {
            pendingFrame = true;
            requestAnimationFrame(progress);
          }
        }
      }
    })
  );
  if (batch === id) {
    stopBatch();
    if (sorted) renderNodes(true);
    if ($('#search').value === filterAtStart) offerRetest(candidates);
  }
}
function appIcon(a) {
  const letter = Array.from(a.name || a.pkg)[0] || '';
  const fallback = '<span aria-hidden="true">' + esc(letter) + '</span>';
  const image =
    location.origin === 'https://appassets.androidplatform.net'
      ? '<img alt="" width="38" height="38" loading="lazy" decoding="async" src="app-icon/' +
        encodeURIComponent(a.pkg) +
        '">'
      : '';
  return '<span class="appIcon tone' + (letter.codePointAt(0) % 4) + '">' + fallback + image + '</span>';
}
document.addEventListener(
  'error',
  (e) => {
    if (e.target.matches?.('.appIcon img')) e.target.remove();
  },
  true
);
function apps() {
  route = prefs.route || 'all';
  chosen = new Set(prefs.apps || []);
  return (
    subhead('分流方式') +
    `<div class="routeGrid">${Object.keys(routes)
      .map(
        (k) =>
          `<button data-do="route" data-v="${k}">${icon(k === 'all' ? 'apps' : k)}<span class="grow">${tr(routes[k])}</span><i></i></button>`
      )
      .join('')}</div>
 <p id="hint" class="note"></p><div id="gamePort">${small('SOCKS5 · 127.0.0.1')}${field('port', '本地端口', 'number')}</div>
 <div id="pickApps">${search('按应用名或包名搜索')}<div id="selected"></div><section id="list"></section></div>
 ${isOn() ? small(tr('仅在断开 VPN 后可保存修改。')) : ''}
 <button class="line panel" data-do="vpn">${tile('vpn')}<span class="grow">${tr('系统 VPN 设置')}${small(tr('切换前请先断开其他 VPN。'))}</span>${icon('next')}</button>`
  );
}
async function loadApps(n) {
  $('#port').value = prefs.port || 1080;
  renderApps();
  const list = await rpc('apps');
  if (n !== epoch) return;
  appList = list.sort((a, b) => a.name.localeCompare(b.name));
  renderApps();
}
function renderSelection() {
  const names = new Map(appList.map((a) => [a.pkg, a.name]));
  $('#selected').innerHTML =
    small(tr('已选应用') + ' · ' + chosen.size) +
    `<div class="chips">${[...chosen].map((id) => `<button data-do="unpick" data-v="${esc(id)}">${esc(names.get(id) || id)}${icon('x')}</button>`).join('')}</div>`;
}
function renderApps() {
  document.querySelectorAll('[data-do="route"]').forEach((a) => {
    a.classList.toggle('picked', a.dataset.v === route);
    a.setAttribute('aria-pressed', a.dataset.v === route);
  });
  $('#hint').textContent = t(
    {
      all: '所有应用遵循当前策略。',
      only: '允许选中的应用使用 VPN。',
      bypass: '选中的应用绕过 VPN，其他应用遵循当前策略。',
      game: '游戏使用本机 SOCKS5，需要 Android 10 及支持 UDP 的外部服务。',
    }[route]
  );
  $('#gamePort').hidden = route !== 'game';
  $('#pickApps').hidden = route === 'all';
  if (route === 'all') return;
  const q = $('#search').value.trim().toLowerCase(),
    items = appList.filter((a) => (a.name + ' ' + a.pkg).toLowerCase().includes(q));
  renderSelection();
  $('#list').innerHTML =
    items
      .slice(0, limit)
      .map(
        (a) =>
          `<label class="item">${appIcon(a)}<span class="grow">${esc(a.name)}${small(esc(a.pkg))}</span><input type="checkbox" data-pkg="${esc(a.pkg)}" ${chosen.has(a.pkg) ? 'checked' : ''}></label>`
      )
      .join('') +
    (items.length > limit ? btn('moreApps', '加载更多', '', 'wide') : '') +
    (!items.length ? small(tr('没有匹配项')) : '');
}
function more() {
  return (
    subhead('网络工具') +
    `<section class="panel">${line('networkPage', 'network', '网络设置', 'MTU ' + (prefs.mtu || 1500))}${line('security', 'security', '网络保护', state.secure ? tr('已启用') : tr('已关闭'), 'cyan')}${line('chain', 'chain', '链式代理', prefs.chain?.length ? String(prefs.chain.length) : tr('已关闭'), 'purple')}</section>` +
    `<section class="panel">${line('connections', 'connections', '连接详情')}${line('rules', 'rules', '分流规则', '', 'gold')}${line('logs', 'logs', '运行日志', '', 'cyan')}</section>` +
    subhead('系统与界面') +
    `<section class="panel">${line('battery', 'battery', '后台运行', esc(data.brand), 'cyan')}${line('vpn', 'vpn', '系统 VPN 设置', '', 'purple')}
 <label class="line">${tile('lang')}<span class="grow">${tr('语言')}</span><select id="lang">${opts(Object.entries({ 'zh-CN': '简体中文', 'zh-TW': '繁體中文', en: 'English', ja: '日本語' }), locale)}</select></label></section>
 <section class="panel">${line('release', 'release', '访问发布页', 'GitHub', 'neutral')}</section>
 <small class="version">Clash Meow 0.1.18-android.11 · Meow ${esc(data.version)}<br>Android API ${esc(data.sdk)}</small>`
  );
}
function networkPage() {
  return (
    card(
      tick('unified', '统一延迟', prefs.unified !== false) +
        small(tr('复用同一条 HTTPS 连接测第二次响应。关闭后包含首次拨号和握手。')) +
        '<label class="row">' +
        tr('测速地址') +
        '<select id="probeHost">' +
        opts(
          [
            ['cf', 'Cloudflare'],
            ['gs', 'Google · Gstatic'],
          ],
          prefs.gstatic ? 'gs' : 'cf'
        ) +
        '</select></label>'
    ) +
    card(
      tick('ipv6', 'IPv6', prefs.ipv6 !== false) +
        tick('builtin', '使用内置 DNS', prefs.builtin) +
        small(tr('关闭时沿用配置 DNS。未指定上游时使用内置 TCP DNS。IPv6 关闭时不开放 IPv6 旁路。')) +
        '<label class="row">MTU<select id="mtu">' +
        opts(
          [1280, 1400, 1500].map((x) => [x, x]),
          prefs.mtu || 1500
        ) +
        '</select></label>'
    ) +
    (isOn() ? small(tr('仅在断开 VPN 后可保存修改。')) : '') +
    btn('network', '保存设置', '', 'primary wide')
  );
}
function chain() {
  hops = [...(prefs.chain || [])];
  return (
    card(
      h('节点顺序') +
        small(
          tr(
            '按入口 → 中继 → 出口依次添加。启用后使用规则模式，代理链只转发 TCP，阻断 UDP。关闭后恢复原配置。'
          )
        ) +
        '<div id="order"></div>' +
        actions(
          btn('saveChain', '保存链路', '', 'primary'),
          btn('clearChain', '关闭链路'),
          btn('preview', '加密双跳试测'),
          (prefs.chain || []).length && state.state === 'on' ? btn('testChain', '测试链路') : ''
        )
    ) + card(h('可用节点') + search('按名称或地区搜索') + '<div id="list"></div>')
  );
}
function renderChain() {
  $('#order').innerHTML =
    hops
      .map(
        (name, i) =>
          `<div class="item"><div>${i + 1}. ${esc(name)}</div>${i ? btn('raise', '↑', i, 'small') : ''}${btn('drop', '移除', i, 'small')}</div>`
      )
      .join('') || small(tr('至少添加两个不同的节点'));
  let items = data.nodes.filter(
    (n) => n.chain && !hops.includes(n.name) && matches(n.name, $('#search').value.trim().toLowerCase())
  );
  $('#list').innerHTML =
    items
      .slice(0, limit)
      .map(
        (p) =>
          `<button class="item" data-do="hop" data-v="${esc(p.name)}"><div>${identify(p.name)}</div>＋</button>`
      )
      .join('') +
    (items.length > limit ? btn('moreHops', '加载更多') : '') +
    (!items.length ? small(tr('没有匹配项')) : '');
}
function security() {
  const list = data.nodes.filter((p) => p.secure);
  const providers = [
    'AliDNS',
    'AliDNS',
    'DNSPod',
    'DNSPod',
    'Cloudflare',
    'Cloudflare',
    'Google',
    'Google',
  ];
  const dns = [
    '223.5.5.5',
    '223.6.6.6',
    '1.12.12.12',
    '120.53.53.53',
    '1.1.1.1',
    '1.0.0.1',
    '8.8.8.8',
    '8.8.4.4',
  ].map((x, i) => [x, providers[i] + ' · ' + x]);
  return (
    card(
      small(
        tr(
          '仅使用所选加密节点和 DoH。阻断常见高风险端口。连接成功后会记住设置，下次启动自动尝试恢复。手动断开会取消恢复。'
        )
      ) +
        (state.restore && !state.secure
          ? row(small(tr('待恢复') + ' · ' + esc(state.restore)), btn('forget', '取消恢复'))
          : '') +
        row(
          '<select id="resolver" aria-label="' +
            tr('加密 DNS') +
            '">' +
            opts(dns, prefs.dns || '223.5.5.5') +
            '</select>',
          btn('dnsTest', '测试 DNS', '', 'small')
        ) +
        small(tr('配置 DNS') + ' · ' + data.dns + '　' + tr('明文或未知') + ' · ' + data.plain) +
        (list.length
          ? '<select id="guard" aria-label="' +
            tr('指定节点') +
            '">' +
            opts(
              list.map((p) => [p.name, p.name]),
              state.secure || state.restore || prefs.lastNode
            ) +
            '</select>'
          : small(tr('当前配置没有兼容的加密节点。'))) +
        '<label class="row switch"><span>' +
        tr('阻断 HTTP 端口') +
        small('80 / 8000 / 8080 / 8888') +
        '</span><input type="checkbox" id="http" ' +
        (prefs.http ? 'checked' : '') +
        '></label>' +
        `<textarea id="deny" aria-label="${tr('域名、IP 或 CIDR，每行一条')}" placeholder="${tr('域名、IP 或 CIDR，每行一条')}">${esc(prefs.deny || '')}</textarea>` +
        (state.secure
          ? btn('stop', '断开 VPN', '', 'wide primary')
          : actions(
              btn('saveGuard', '保存设置'),
              list.length ? btn('guard', '开启网络保护', '', 'primary') : ''
            ))
    ) +
    card(
      h('系统 VPN 设置') +
        small(
          tr(
            '若要在 VPN 断开时阻止联网，请在系统 VPN 设置中核对「始终开启 VPN」和「阻止未使用 VPN 的连接」。恢复失败时应用会停止连接，不会自动改用直连。'
          )
        ) +
        btn('vpn', '系统 VPN 设置')
    )
  );
}

function tools() {
  return card(
    row(icon(page), btn('loadTool', '刷新', '', 'small')) +
      (state.state !== 'on' ? small(tr('连接后查看')) : '<div id="tool"></div>')
  );
}
async function loadTool(n) {
  if (!$('#tool') || busy === n) return;
  busy = n;
  try {
    const x = await rpc(page);
    if (n !== epoch) return;
    if (page === 'logs') {
      if (!x.text && $('#tool').firstElementChild) return;
      logs = (logs + '\n' + (x.text || ''))
        .slice(-38000)
        .replace(/https?:\/\/\S+/gi, '[链接已隐藏]')
        .replace(/(password|token|secret)\s*[:=]\s*\S+/gi, '$1=***');
      $('#tool').innerHTML =
        '<pre>' + esc(logs.trim().split('\n').reverse().join('\n') || t('暂无数据')) + '</pre>';
    } else {
      let items = x[page] || [];
      $('#tool').innerHTML =
        small(items.length + ' ' + tr(titles[page])) +
        items
          .slice(0, limit)
          .map((c) => {
            if (page === 'rules')
              return `<div class="item"><div>${esc(c.type)} · ${esc(c.payload)}${small(esc(c.proxy))}</div></div>`;
            let m = c.metadata || {};
            return `<div class="item"><div>${esc(m.host || m.destinationIP)}:${esc(m.destinationPort)}${small(esc((c.chains || []).join(' → ')) + ' · ↑ ' + fmt(c.upload) + ' ↓ ' + fmt(c.download))}${small(esc(m.process || m.network))}</div>${btn('close', '关闭', c.id, 'small')}</div>`;
          })
          .join('') +
        (items.length > limit ? btn('moreTool', '加载更多') : '');
    }
  } finally {
    if (busy === n) busy = 0;
  }
}
function requireOff() {
  if (state.state !== 'off') throw new Error(t('请先断开 VPN 再保存'));
}
async function save(changes) {
  requireOff();
  apply(await rpc('settings', { prefs: { ...prefs, ...changes } }));
  say('已保存');
}
document.addEventListener('input', (e) => {
  if (page === 'security') {
    const b = $('[data-do="guard"]');
    if (b) {
      delete b.dataset.confirm;
      b.textContent = t('开启网络保护');
    }
  }
  if (e.target.id !== 'search') return;
  limit = 60;
  if (page === 'nodes') {
    if (activeBatch || probing.size) stopBatch();
    else clearSuggestion();
    renderNodes();
  }
  if (page === 'apps') renderApps();
  if (page === 'chain') renderChain();
});
document.addEventListener('change', async (e) => {
  const a = e.target;
  try {
    if (a.id === 'lang') {
      const lang = a.value;
      await rpc('language', { lang });
      locale = lang;
      document.documentElement.lang = locale;
      draw();
    }
    if (a.id === 'pick') {
      stopBatch();
      group = a.value;
      limit = 60;
      renderNodes();
    }
    if (a.dataset.pkg) {
      a.checked ? chosen.add(a.dataset.pkg) : chosen.delete(a.dataset.pkg);
      renderSelection();
    }
  } catch (e) {
    say(e.message);
  }
});
document.addEventListener('click', async (e) => {
  const a = e.target.closest('[data-do]');
  if (!a) return;
  const op = a.dataset.do,
    v = a.dataset.v;
  if (Object.prototype.hasOwnProperty.call(titles, op)) {
    limit = 60;
    go(op);
    return;
  }
  a.disabled = true;
  try {
    switch (op) {
      case 'back':
        goBack();
        break;
      case 'sort':
        sorted = !sorted;
        chromeUI();
        if ($('#list')) renderNodes();
        break;
      case 'layout':
        layout = layout === 'grid' ? 'list' : 'grid';
        chromeUI();
        if ($('#list')) $('#list').className = 'nodes ' + layout;
        break;
      case 'handoff':
        showSheet(
          dialogTitle('断开并交给加速器') +
            small(tr('断开当前 VPN 后，请在加速器中连接。')) +
            btn('stop', '断开连接', '', 'wide primary')
        );
        break;
      case 'dismiss':
        closeSheet();
        break;
      case 'route':
        route = v;
        limit = 60;
        renderApps();
        break;
      case 'import':
        importSheet();
        break;
      case 'source': {
        const url = v === 'url';
        $('#viaUrl').hidden = !url;
        $('#viaText').hidden = url;
        document
          .querySelectorAll('[data-do="source"]')
          .forEach((b) => b.classList.toggle('active', b === a));
        $('.drawer .primary').dataset.do = url ? 'add' : 'paste';
        break;
      }
      case 'reload':
        await reloadData();
        break;
      case 'start':
      case 'stop':
        await toggleVpn(op);
        break;
      case 'battery':
      case 'vpn':
      case 'file':
      case 'release':
        if (op === 'file') closeSheet();
        await rpc(op);
        break;
      case 'mode':
        if (locked()) {
          say('该模式由当前策略锁定');
          break;
        }
        await rpc('mode', { mode: v });
        state.mode = prefs.mode = v;
        group = '';
        currentProxy = '';
        draw();
        break;
      case 'paste':
      case 'add': {
        let payload = { name: $('#title').value.trim() };
        if (op === 'add') payload.url = $('#url').value.trim();
        else payload.yaml = $('#yaml').value;
        if (!(payload.url || payload.yaml || '').trim()) throw Error(t('请输入订阅链接或 YAML'));
        say('正在校验配置…');
        const next = await rpc('add', payload);
        closeSheet();
        apply(next);
        say('已保存');
        break;
      }
      case 'remove':
        showSheet(
          dialogTitle('确认删除') +
            '<p>' +
            esc(data.profiles.find((p) => p.id === v)?.name) +
            '</p>' +
            btn('confirmRemove', '确认删除', v, 'wide warn')
        );
        break;
      case 'confirmRemove':
        apply(await rpc('remove', { id: v }));
        closeSheet();
        say('已保存');
        break;
      case 'activate':
      case 'refresh':
        {
          const updated = await rpc(op, { id: v });
          state = JSON.parse(Meow.status());
          apply(updated);
        }
        say('已保存');
        break;
      case 'choose': {
        await chooseNode(v);
        break;
      }
      case 'retest':
        await retest();
        break;
      case 'retryFailed':
        await runBatch($('[data-do="test"]'), true);
        break;
      case 'useBest':
        if (recommendation) await chooseNode(recommendation);
        break;
      case 'noop':
        say(state.state === 'on' ? '此策略组由内核管理' : '连接后可选择节点并测速');
        break;
      case 'delay':
        if (activeBatch) {
          say('测速中');
          break;
        }
        clearSuggestion();
        a.textContent = '…';
        await probe(v);
        if (a.isConnected && a.textContent === '…') a.textContent = latencyText(latency(v));
        break;
      case 'test':
        await runBatch(a);
        break;
      case 'moreNodes':
        limit += 80;
        appendNodes(limit - 80);
        break;
      case 'unpick':
        chosen.delete(v);
        renderApps();
        break;
      case 'moreApps':
        limit += 80;
        renderApps();
        break;
      case 'saveApps':
        await save({ route, apps: [...chosen], port: Number($('#port').value) });
        break;
      case 'hop':
        hops.push(v);
        renderChain();
        break;
      case 'raise':
        hops.splice(+v - 1, 0, hops.splice(+v, 1)[0]);
        renderChain();
        break;
      case 'drop':
        hops.splice(+v, 1);
        renderChain();
        break;
      case 'saveChain':
        await save({ chain: hops });
        break;
      case 'clearChain':
        await save({ chain: [] });
        break;
      case 'moreHops':
        limit += 60;
        renderChain();
        break;
      case 'preview': {
        a.textContent = t('试测中…');
        const x = await rpc('preview', { hops });
        say(
          '出口单跳 ' +
            (x.single ? x.single + ' ms' : '未成功') +
            ' · 双跳 ' +
            (x.double ? x.double + ' ms' : '未成功')
        );
        break;
      }
      case 'testChain':
        say(await probe('MEOW-CHAIN'));
        break;
      case 'forget':
        apply(await rpc('forget'));
        state = JSON.parse(Meow.status());
        draw();
        break;
      case 'dnsTest': {
        let x = await rpc('dnsTest', { dns: $('#resolver').value });
        say('DoH · ' + x.delay + ' ms');
        break;
      }
      case 'saveGuard':
      case 'guard': {
        let key = $('#guard') ? $('#guard').value : '';
        if (op === 'guard' && ((prefs.route && prefs.route !== 'all') || (prefs.chain || []).length))
          throw Error('请先关闭链路并选择全部应用');
        if (op === 'guard' && a.dataset.confirm !== key) {
          a.dataset.confirm = key;
          a.textContent = t('确认开启并记住');
          return;
        }
        await save({
          lastNode: key,
          dns: $('#resolver').value,
          http: $('#http').checked,
          deny: $('#deny').value,
        });
        if (op === 'guard') {
          await rpc('start', { secure: key });
          go('home');
          refreshStatus();
        }
        break;
      }
      case 'network':
        await save({
          unified: $('#unified').checked,
          gstatic: $('#probeHost').value === 'gs',
          ipv6: $('#ipv6').checked,
          builtin: $('#builtin').checked,
          mtu: +$('#mtu').value,
        });
        break;
      case 'close':
        await rpc('close', { id: v });
        await loadTool(epoch);
        break;
      case 'moreTool':
        limit += 100;
        await loadTool(epoch);
        break;
      case 'loadTool':
        await loadTool(epoch);
        break;
    }
  } catch (ex) {
    say(ex.message);
  } finally {
    if (op === 'start' || op === 'stop') syncVpnControls();
    else a.disabled = false;
    if (op === 'preview') a.textContent = t('加密双跳试测');
  }
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !$('#sheet').hidden) closeSheet();
});
let statusTimer;
function refreshStatus() {
  clearTimeout(statusTimer);
  if (document.hidden) return;
  statusTimer = setTimeout(refreshStatus, 1000);
  if (!data) return;
  const last = state.state,
    previousSession = state.session;
  try {
    state = JSON.parse(Meow.status());
  } catch (_) {
    return;
  }
  if (['pending', 'starting', 'stopping'].includes(state.state)) {
    clearTimeout(statusTimer);
    statusTimer = setTimeout(refreshStatus, 125);
  }
  const restarted = isOn() && last === 'on' && previousSession !== state.session;
  if (restarted) lastSample = null;
  sample();
  if (state.state !== last || restarted) {
    viewSession = state.session;
    if (state.error) say(state.error);
    if (!isOn() || restarted) {
      currentProxy = '';
      cache = {};
      group = '';
      delays.clear();
      if (!$('#sheet').hidden && $('.drawer [data-do="stop"]')) closeSheet();
    }
    if (!['profiles', 'apps', 'chain', 'networkPage'].includes(page)) draw();
    else syncVpnControls();
  } else live();
  if (isOn() && (page === 'connections' || page === 'logs')) loadTool(epoch).catch(() => {});
}
statusTimer = setTimeout(refreshStatus, 1000);
document.addEventListener('visibilitychange', refreshStatus);
reloadData();
