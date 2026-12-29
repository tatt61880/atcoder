(function () {
  'use strict';

  const myId = 'tatt61880';
  const pageTitle = myId + 'によるAtCoderでのACコード';

  document.addEventListener('DOMContentLoaded', onloadApp);
  document.addEventListener('focusin', revealFocus);
  return;
  // ==========================================================================

  function revealFocus(event) {
    const target = event.target;
    if (!target.matches(':focus-visible')) return;

    // 横にスクロールした後のTab移動で、リンクやボタンの一部だけが見える場合がある。
    const { left, right } = target.getBoundingClientRect();
    if (left < 0 || right > document.documentElement.clientWidth) {
      target.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
  }

  async function onloadApp() {
    const urlQueryParams = analyzeUrl();
    const baseUrl = urlQueryParams.baseUrl;
    const targetContestId = urlQueryParams.targetContestId;
    const targetProblemId = urlQueryParams.targetProblemId;

    const contentsElem = document.getElementById('contents-data');
    if (contentsElem === null) {
      console.error('Error! #contents-data === null');
      return;
    }

    if (targetContestId !== null) {
      appendBreadcrumb(document.querySelector('a.logo-icon').href, '提出詳細');
    }
    appendLoadingMessage(contentsElem);

    const submissionsList = await getSubmissionsList(baseUrl);

    if (submissionsList === null) {
      const p = document.createElement('p');
      p.className = 'data-load-error';
      p.textContent = '提出データの読み込みに失敗しました。';
      contentsElem.replaceChildren(p);
      return;
    }

    contentsElem.replaceChildren();

    if (targetContestId === null) {
      await appendAcList(contentsElem, submissionsList);
    } else {
      await appendSubmissionInfo(contentsElem, submissionsList, baseUrl, targetContestId, targetProblemId);
    }
  }

  function appendBreadcrumb(parentUrl, label) {
    const current = document.querySelector('.breadcrumbs [aria-current]');
    const item = document.createElement('li');
    item.append(createInternalLink(parentUrl, current.textContent));
    current.parentElement.before(item);
    current.textContent = label;
    return item;
  }

  function initContestBreadcrumb(contest) {
    const list = contest.parentElement;
    const nav = list.parentElement;
    const slot = document.createElement('li');
    const toggle = document.createElement('button');
    contest.id = 'contest-crumb';
    toggle.type = 'button';
    toggle.setAttribute('aria-controls', contest.id);
    slot.className = 'toggle';
    slot.append(toggle);
    contest.before(slot);

    function show(expanded) {
      contest.hidden = !slot.hidden && !expanded;
      toggle.textContent = expanded ? '×' : '…';
      toggle.setAttribute('aria-expanded', String(expanded));
      toggle.setAttribute('aria-label', expanded ? 'コンテストへのリンクを折りたたむ' : 'コンテストへのリンクを表示');
    }

    function fit() {
      // 省略ボタンを除く全項目の幅を測り、収まらないときだけコンテストを折りたたむ。
      const focused = document.activeElement;
      const expanded = toggle.getAttribute('aria-expanded') === 'true';
      contest.hidden = false;
      list.classList.add('measuring');
      const fits = list.getBoundingClientRect().width <= nav.getBoundingClientRect().width;
      list.classList.remove('measuring');
      slot.hidden = fits;
      show(!fits && (expanded || contest.contains(focused)));
      if (fits && focused === toggle) contest.firstElementChild.focus({ preventScroll: true });
    }

    toggle.addEventListener('click', () => show(contest.hidden));
    nav.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && !slot.hidden && !contest.hidden) {
        show(false);
        toggle.focus({ preventScroll: true });
      }
    });
    new ResizeObserver(() => requestAnimationFrame(fit)).observe(nav);
    document.fonts.ready.then(fit);
    fit();
  }

  function appendLoadingMessage(contentsElem) {
    const loadingMessage = document.createElement('p');
    loadingMessage.id = 'loading-message';
    loadingMessage.textContent = '提出データを読み込み中です。';

    contentsElem.append(loadingMessage);
  }

  function saveHistoryValue(key, value) {
    try {
      history.replaceState({ ...history.state, [key]: value }, '');
    } catch {
      // 閲覧履歴を更新できない場合もリンクや表示設定の操作を妨げない。
    }
  }

  function bindListPosition(tbody, tablePager) {
    tbody.addEventListener('click', (event) => {
      if (event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;

      const link = event.target.closest('a');
      if (link === null) return;

      const top = link.getBoundingClientRect().top;
      saveHistoryValue('listPosition', { beginIndex: tablePager.getBeginIndex(), href: link.href, top });
    });

    // 一覧を再構築した場合と、ブラウザーがページ全体を復元した場合の両方に対応する。
    restorePosition();
    window.addEventListener('pageshow', (event) => {
      if (event.persisted) restorePosition();
    });

    function restorePosition() {
      const saved = history.state?.listPosition;
      if (!saved) return;
      saveHistoryValue('listPosition', null);
      if (saved.beginIndex !== tablePager.getBeginIndex() || !Number.isFinite(saved.top)) return;

      const link = Array.from(tbody.querySelectorAll('a')).find((a) => a.href === saved.href);
      if (!link) return;

      requestAnimationFrame(() => {
        if (!link.isConnected) return;
        link.focus({ preventScroll: true });
        const { top, height } = link.getBoundingClientRect();
        const headerBottom = document.querySelector('header')?.getBoundingClientRect().bottom ?? 0;
        if (saved.top < headerBottom || saved.top + height > window.innerHeight) {
          link.scrollIntoView({ block: 'center', inline: 'nearest' });
        } else {
          window.scrollBy(0, top - saved.top);
        }
      });
    }
  }

  function takeListContestId() {
    const url = new URL(location.href);
    const contestId = url.searchParams.get('list');
    if (contestId === null) return null;

    // 一覧でページを切り替えた後は、戻る操作や再読み込みで履歴の位置を優先する。
    url.searchParams.delete('list');
    try {
      history.replaceState(history.state, '', url);
    } catch {
      // URLを変更できない環境でも該当コンテストを表示する。
    }
    return contestId;
  }

  // ACコード一覧
  async function appendAcList(contentsElem, submissionsList) {
    const updateContestNameVisibility = appendContestNameOption(contentsElem);
    const updateProblemNameVisibility = appendProblemNameOption(contentsElem);

    const tablePager = window.TablePager.create(contentsElem, {
      storageKey: 'contestPageSize',
      itemName: 'コンテスト',
      pageSizeOptions: [
        { value: '5', text: '5コンテスト' },
        { value: '10', text: '10コンテスト' },
        { value: '20', text: '20コンテスト' },
        { value: '50', text: '50コンテスト' },
        { value: '100', text: '100コンテスト' },
        { value: 'all', text: '全件' },
      ],
    });

    // 件数
    {
      const p = document.createElement('p');
      contentsElem.appendChild(p);

      const problemSet = new Set();
      for (const submission of submissionsList) {
        const problemId = submission.problem_id;
        problemSet.add(problemId);
      }

      p.setAttribute('id', 'total-num');

      const totalNumSpan = document.createElement('span');
      totalNumSpan.textContent = `KuinでACした問題 全${submissionsList.length}問`;
      p.appendChild(totalNumSpan);

      const totalNumNoteSpan = document.createElement('span');
      totalNumNoteSpan.classList.add('total-num-note');
      totalNumNoteSpan.textContent = `（問題IDの重複分を除くと${problemSet.size}問）`;
      p.appendChild(totalNumNoteSpan);
    }

    const table = document.createElement('table');
    table.className = 'main-table';
    contentsElem.appendChild(table);

    const thead = document.createElement('thead');
    table.appendChild(thead);

    const tr = thead.insertRow();

    {
      const th = document.createElement('th');
      th.textContent = 'コンテスト毎のまとめ';
      tr.appendChild(th);
    }

    {
      const th = document.createElement('th');
      th.textContent = '個別のソースコード';
      tr.appendChild(th);
    }

    const tbody = document.createElement('tbody');
    table.appendChild(tbody);

    const contestMap = new Map();
    const contestTitleMap = new Map();
    const problemIndexMap = new Map();

    for (const submission of submissionsList) {
      const contestId = submission.contest_id;
      const problemId = submission.problem_id;

      contestTitleMap.set(contestId, submission.contest_title);
      const problemIndex = submission.problem_index;

      const cpId = `${contestId}/${problemId}`;
      problemIndexMap.set(cpId, problemIndex);

      if (!contestMap.has(contestId)) {
        contestMap.set(contestId, []);
      }

      contestMap.get(contestId).push(submission);
    }

    const contestEntries = Array.from(contestMap.entries());
    const listContestId = takeListContestId();
    const index = listContestId === null ? -1 : contestEntries.findIndex(([id]) => id === listContestId);
    if (index >= 0) tablePager.moveToIndex(index);

    tablePager.setOnChange(renderContestTable);
    renderContestTable();
    bindListPosition(tbody, tablePager);

    if (index >= 0) {
      const row = tbody.rows[index - tablePager.getBeginIndex()];
      const link = row.querySelector('.contest-link');
      link.focus({ preventScroll: true });
      link.scrollIntoView({ block: 'center', inline: 'nearest' });
    }

    function renderContestTable() {
      tbody.replaceChildren();

      tablePager.update(contestEntries.length);

      const beginIndex = tablePager.getBeginIndex();
      const endIndex = tablePager.getEndIndex(contestEntries.length);

      for (const [contestId, submissions] of contestEntries.slice(beginIndex, endIndex)) {
        const tr = tbody.insertRow();

        // コンテスト毎のまとめ
        {
          const url = getTaskPageUrl(contestId);
          const contestName = contestTitleMap.get(contestId);
          const td = tr.insertCell();
          const a = createInternalLink(url, contestName);
          a.classList.add('contest-link');

          a.dataset.contestNameLong = contestName;
          a.dataset.contestNameShort = getContestNameShort(contestId, contestName);
          td.appendChild(a);
        }

        // 個別のソースコード
        {
          const td = tr.insertCell();

          for (const submission of submissions) {
            const problemId = submission.problem_id;
            const problemIndex = submission.problem_index;
            const url = getTaskPageUrl(contestId, problemId);
            const cpId = `${contestId}/${problemId}`;
            const text = problemIndexMap.get(cpId);
            const a = createInternalLink(url, text);

            a.classList.add('submit-link');
            a.textContent = problemIndex;
            a.title = submission.name;
            a.dataset.problemIndex = problemIndex;
            a.dataset.problemName = submission.name;
            td.appendChild(a);
          }
        }
      }

      updateContestNameVisibility();
      updateProblemNameVisibility();
    }
  }

  // 提出内容
  async function appendSubmissionInfo(contentsElem, submissionsList, baseUrl, targetContestId, targetProblemId) {
    const jobs = [];

    for (const submission of submissionsList) {
      const contestId = submission.contest_id;
      if (contestId !== targetContestId) continue;

      const problemId = submission.problem_id;
      if (targetProblemId !== null && problemId !== targetProblemId) continue;

      const contestTitle = submission.contest_title;
      const problemIndex = submission.problem_index;
      const name = submission.name;
      // AWC0100 の H〜O にはソースの代わりに案内文が保存されている。
      const noticeOnly = contestId === 'awc0100' && /^awc0100_[h-o]$/.test(problemId);

      // コンテスト情報
      if (jobs.length === 0) {
        document.querySelector('.breadcrumbs [aria-current]').textContent = getContestNameShort(contestId);
        if (targetProblemId === null) {
          document.title = `${contestTitle} - ${pageTitle}`;
        } else {
          const contest = appendBreadcrumb(getTaskPageUrl(contestId), problemIndex);
          initContestBreadcrumb(contest);
          document.title = `${problemIndex} - ${name} - ${pageTitle}`;
        }

        const h2 = document.createElement('h2');
        h2.textContent = `${contestTitle}`;
        contentsElem.appendChild(h2);

        const contestUrl = getContestUrl(contestId);
        appendExternalLink(contentsElem, 'コンテストリンク: ', contestUrl);

        if (!noticeOnly || targetProblemId === null) {
          const mySubmissionUrl = contestUrl + 'submissions?f.User=' + myId;
          const mySubmissionUrlText = String(mySubmissionUrl).replace(new RegExp('^https://atcoder.jp/contests/[^/]+(/.+)'), '$1');
          appendExternalLink(contentsElem, '提出一覧リンク: ', mySubmissionUrl, mySubmissionUrlText);
        }
      }

      // 問題名
      {
        const h3 = document.createElement('h3');
        h3.textContent = `${problemIndex} - ${name}`;
        contentsElem.appendChild(h3);
      }

      // 問題URL
      {
        const problemUrl = getProblemUrl(contestId, problemId);
        const urlText = String(problemUrl).replace(new RegExp('^https://atcoder.jp/contests/[^/]+(/.+)'), '$1');
        appendExternalLink(contentsElem, '問題リンク: ', problemUrl, urlText);
      }

      const linkElem = document.createElement('div');
      const codeElem = document.createElement('div');
      contentsElem.append(linkElem, codeElem);
      codeElem.textContent = '読み込み中…';
      jobs.push({ contestId, problemId, linkElem, codeElem, noticeOnly });
    }

    if (jobs.length === 0) {
      const p = document.createElement('p');
      p.textContent = '該当する提出データが見つかりませんでした。';
      contentsElem.appendChild(p);
      return;
    }

    // 表示順は先に決め、Aceやほかの問題の表示を待たずに本文を埋める。
    const aceReady = jobs.some((job) => !job.noticeOnly) ? loadAce() : null;
    const queue = jobs.values();
    async function loadNext() {
      for (const { contestId, problemId, linkElem, codeElem, noticeOnly } of queue) {
        if (noticeOnly) {
          const notice = await getSrc(baseUrl, contestId, problemId);
          const heading = document.createElement('h4');
          heading.textContent = 'ソースコード非掲載';
          const message = document.createElement('p');
          message.className = notice === null ? 'data-load-error' : 'submission-notice';
          message.textContent = notice === null ? '案内文の読み込みに失敗しました。' : notice.replace(/^; ?/gm, '').trim();
          codeElem.replaceChildren(heading, message);
          continue;
        }
        await Promise.all([
          getSubmissionUrl(baseUrl, contestId, problemId).then((url) => {
            const text = String(url).replace(/^https:\/\/atcoder\.jp\/contests\/[^/]+(\/.+)/, '$1');
            appendExternalLink(linkElem, '提出リンク: ', url, text);
          }),
          getSrc(baseUrl, contestId, problemId).then((src) => appendSourceCode(codeElem, src, aceReady)),
        ]);
      }
    }
    await Promise.all(Array.from({ length: Math.min(3, jobs.length) }, loadNext));
  }

  function appendSourceCode(contentsElem, src, aceReady) {
    contentsElem.replaceChildren();
    // ソースコード
    if (src !== null) {
      const h4 = document.createElement('h4');
      h4.textContent = 'ソースコード (言語: Kuin)';
      const header = document.createElement('div');
      header.className = 'code-header';
      header.appendChild(h4);
      contentsElem.appendChild(header);

      const label = document.createElement('label');
      label.className = 'wrap-option';
      const wrap = document.createElement('input');
      wrap.type = 'checkbox';
      label.append(wrap, '折り返す');
      header.appendChild(label);

      // Aceの読み込み前や読み込みに失敗した場合も折り返しを切り替えられる。
      let editor = null;
      wrap.addEventListener('change', () => {
        contentsElem.classList.toggle('wrap-lines', wrap.checked);
        editor?.session.setUseWrapMode(wrap.checked);
      });

      const copyButton = document.createElement('button');
      copyButton.type = 'button';
      copyButton.classList.add('code-copy-button');
      copyButton.textContent = 'Copy';

      const copyArea = document.createElement('div');
      copyArea.className = 'code-copy';
      copyArea.dataset.firstLine = src.split('\n', 1)[0];
      copyArea.appendChild(copyButton);
      contentsElem.appendChild(copyArea);

      copyButton.addEventListener('click', async () => {
        try {
          await navigator.clipboard.writeText(src);
          copyButton.textContent = 'Copied!';
          copyButton.classList.add('copied');

          setTimeout(() => {
            copyButton.textContent = 'Copy';
            copyButton.classList.remove('copied');
          }, 1000);
        } catch (error) {
          console.error(error);
          copyButton.textContent = 'Failed';

          setTimeout(() => {
            copyButton.textContent = 'Copy';
          }, 1000);
        }
      });

      const pre = document.createElement('pre');
      pre.classList.add('code', 'code-plain');
      pre.textContent = src;
      contentsElem.appendChild(pre);
      aceReady
        .then((ace) => {
          if (!ace) return;
          editor = createKuinEditor(ace, pre);
          editor.session.setUseWrapMode(wrap.checked);
          editor.setValue(src);
          editor.navigateTo(0, 0);
        })
        .catch((error) => {
          console.error(error);
          // 初期化の途中で失敗してもソースを読めるようにする。
          editor = null;
          const fallback = document.createElement('pre');
          fallback.className = 'code code-plain';
          fallback.textContent = src;
          pre.replaceWith(fallback);
        });
    } else {
      const p = document.createElement('p');
      p.className = 'data-load-error';
      p.textContent = 'ソースコードの読み込みに失敗しました。';
      contentsElem.appendChild(p);
    }
  }

  function appendExternalLink(parentElem, labelText, url, urlText = String(url)) {
    let elem = parentElem;

    if (labelText !== null) {
      const p = document.createElement('p');
      p.classList.add('external-url');
      parentElem.append(p);

      const span = document.createElement('span');
      span.classList.add('url-label');
      span.textContent = labelText;
      p.append(span);
      elem = p;
    }

    if (url === null) {
      const span = document.createElement('span');
      span.textContent = 'URLの読み込みに失敗しました。';
      span.className = 'data-load-error';

      elem.appendChild(span);
    } else {
      const a = document.createElement('a');
      a.href = url;
      a.target = '_blank';
      a.rel = 'external noopener noreferrer';

      const text = document.createElement('span');
      appendUrlTextWithBreaks(text, urlText);
      a.appendChild(text);
      elem.appendChild(a);
    }
  }

  function appendUrlTextWithBreaks(parentElem, urlText) {
    const parts = String(urlText).split('/');

    parentElem.textContent = '';

    parts.forEach((part, i) => {
      if (i !== 0) {
        parentElem.append('/');
        parentElem.append(document.createElement('wbr'));
      }
      parentElem.append(part);
    });
  }

  function analyzeUrl() {
    const params = new URLSearchParams(location.search);

    return {
      baseUrl: new URL('./', location.href),
      targetContestId: params.get('contest'),
      targetProblemId: params.get('task'),
    };
  }

  function loadAce() {
    const script = document.getElementById('detail-assets').content.querySelector('script');
    return new Promise((resolve) => {
      script.onload = () => resolve(window.loadKuinAce?.());
      script.onerror = () => resolve(null);
      document.head.appendChild(script);
    }).catch((error) => {
      console.error(error);
      return null;
    });
  }

  function createKuinEditor(ace, elem) {
    elem.classList.remove('code-plain');
    const editor = ace.edit(elem);
    editor.setTheme('ace/theme/kuin');
    editor.session.setMode('ace/mode/kuin');
    editor.setReadOnly(true);
    editor.setOptions({
      maxLines: 10000,
      autoScrollEditorIntoView: true,
      fontSize: '14px',
    });
    editor.resize();
    return editor;
  }

  function createInternalLink(url, text = url) {
    const a = document.createElement('a');

    a.href = url;
    a.textContent = text;

    return a;
  }

  function getContestUrl(contestId) {
    if (contestId === null) return null;

    return new URL(`contests/${contestId}/`, 'https://atcoder.jp/');
  }

  // 問題URLを取得
  function getProblemUrl(contestId, problemId) {
    if (contestId === null) return null;
    if (problemId === null) return null;

    return new URL(`contests/${contestId}/tasks/${problemId}`, 'https://atcoder.jp/');
  }

  function parseUrlFile(text) {
    const match = text.match(/^URL=(.+)$/m);
    if (match === null) return null;

    return match[1].trim();
  }

  async function getSubmissionUrl(baseUrl, contestId, problemId) {
    const res = await fetchText(new URL(`submissions/${contestId}/${problemId}.url`, baseUrl));

    if (res !== null) {
      return parseUrlFile(res);
    }

    return null;
  }

  async function getSubmissionsList(baseUrl) {
    return await fetchJson(new URL('submissions/kuinSubmissions.json', baseUrl));
  }

  async function getSrc(baseUrl, contestId, problemId) {
    return await fetchText(new URL(`submissions/${contestId}/${problemId}.kn`, baseUrl));
  }

  async function fetchResponse(url) {
    try {
      const response = await fetch(url, { cache: 'no-store' });

      if (response.ok) {
        return response;
      }

      console.error(`Fetch failed: ${response.status} ${response.statusText}`, String(url));
    } catch (error) {
      console.error(error);
    }

    return null;
  }

  async function fetchText(url) {
    const response = await fetchResponse(url);
    if (response === null) return null;

    try {
      return await response.text();
    } catch (error) {
      console.error(error);
      return null;
    }
  }

  async function fetchJson(url) {
    const response = await fetchResponse(url);
    if (response === null) return null;

    try {
      return await response.json();
    } catch (error) {
      console.error(error);
      return null;
    }
  }

  function bindCheckboxSetting(input, storageKey, onChange) {
    const saved = history.state?.[storageKey];
    if (typeof saved === 'boolean') {
      input.checked = saved;
    } else {
      try {
        input.checked = localStorage.getItem(storageKey) === 'true';
      } catch {
        // 保存済みの設定を読めない場合は未チェックのままにする。
      }
    }

    input.addEventListener('change', () => {
      saveHistoryValue(storageKey, input.checked);
      try {
        localStorage.setItem(storageKey, input.checked ? 'true' : 'false');
      } catch {
        // 設定を保存できなくても、この画面には反映する。
      }
      onChange();
    });
  }

  function appendContestNameOption(contentsElem) {
    const label = document.createElement('label');
    label.className = 'option-label';

    const input = document.createElement('input');
    input.id = 'show-contest-name-checkbox';
    input.type = 'checkbox';
    bindCheckboxSetting(input, 'showShortContestName', updateContestNameVisibility);

    label.appendChild(input);
    label.append('コンテスト名を省略');
    contentsElem.appendChild(label);

    return updateContestNameVisibility;

    function updateContestNameVisibility() {
      const checked = input.checked;
      for (const a of document.querySelectorAll('a.contest-link')) {
        const contestNameLong = a.dataset.contestNameLong;
        const contestNameShort = a.dataset.contestNameShort;
        a.textContent = checked ? contestNameShort : contestNameLong;
      }
    }
  }

  function appendProblemNameOption(contentsElem) {
    const label = document.createElement('label');
    label.className = 'option-label';

    const input = document.createElement('input');
    input.id = 'show-problem-name-checkbox';
    input.type = 'checkbox';
    bindCheckboxSetting(input, 'showProblemName', updateProblemNameVisibility);

    label.appendChild(input);
    label.append('問題名を表示');
    contentsElem.appendChild(label);

    return updateProblemNameVisibility;

    function updateProblemNameVisibility() {
      const checked = input.checked;
      for (const a of document.querySelectorAll('a.submit-link')) {
        const problemIndex = a.dataset.problemIndex;
        const problemName = a.dataset.problemName;
        a.textContent = checked ? `${problemIndex}: ${problemName}` : problemIndex;
      }
    }
  }

  function getContestNameShort(contestId, contestName = contestId) {
    {
      const m = contestId.match(/^(abc|arc|agc|awc)(\d+)$/);
      if (m) {
        return `${m[1].toUpperCase()}${m[2]}`;
      }
    }
    {
      const m = contestName.match(/^AtCoder Daily Training (.+)$/);
      if (m) {
        return `ADT ${m[1]}`;
      }
    }
    return contestName;
  }

  function getTaskPageUrl(contestId, problemId = null) {
    const params = new URLSearchParams();

    params.set('contest', contestId);

    if (problemId !== null) {
      params.set('task', problemId);
    }

    return `?${params.toString()}`;
  }
})();
