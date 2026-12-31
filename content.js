// GitLab keeps the "Viewed" state in localStorage as a list of code_review_ids.
// The file tree only exposes each file's file_hash, so diffs_metadata.json is
// used to translate between the two.
(() => {
  const POLL_MS = 400;
  const RETRY_MS = 10000;
  const VIEWED_ATTR = 'data-glvf-viewed';

  let files = [];
  let filesKey = null;
  let retryAt = 0;

  let tree = null;
  let lastStored = null;
  let viewedHashes = new Set();

  const mrPath = () => location.pathname.match(/^.*\/-\/merge_requests\/\d+/)?.[0];

  function readStored() {
    return localStorage.getItem(`code-review-${mrPath()}`) ?? '[]';
  }

  function updateViewed() {
    let ids = [];
    try {
      ids = JSON.parse(lastStored);
    } catch {
      // Unreadable state is treated as nothing viewed.
    }
    const viewedIds = new Set(ids);
    viewedHashes = new Set(
      files.filter((f) => viewedIds.has(f.code_review_id)).map((f) => f.file_hash),
    );
  }

  // Rendered rows from top to bottom. DOM order is arbitrary in the virtual list,
  // and spare rows are parked far above the visible area.
  function rowsInVisualOrder() {
    const rows = [...tree.querySelectorAll('.diff-file-row')].map((element) => {
      const button = element.querySelector('.file-row');
      return {
        element,
        hash: element.dataset.fileRow,
        level: Number(button?.dataset.level),
        folderName: button?.classList.contains('folder')
          ? element.querySelector('[data-qa-file-name]')?.dataset.qaFileName.replace(/\/$/, '')
          : null,
        top: element.getBoundingClientRect().top,
      };
    });
    const listTop =
      tree.querySelector('.vue-recycle-scroller__item-wrapper')?.getBoundingClientRect().top ??
      -Infinity;
    return rows.filter((row) => row.top >= listTop - 1).sort((a, b) => a.top - b.top);
  }

  // Folder rows only expose their own name, so the path is built from the rows
  // above. If a parent is scrolled out of the DOM the path is incomplete and may
  // match several folders; the tick is then shown only if all of them are viewed.
  function isFolderViewed(rows, index) {
    let { level, folderName: path } = rows[index];
    for (let i = index - 1; i >= 0 && level > 0; i -= 1) {
      if (rows[i].folderName && rows[i].level < level) {
        path = `${rows[i].folderName}/${path}`;
        level = rows[i].level;
      }
    }
    const children = files.filter(
      (f) =>
        f.new_path.startsWith(`${path}/`) || (level > 0 && f.new_path.includes(`/${path}/`)),
    );
    return children.length > 0 && children.every((f) => viewedHashes.has(f.file_hash));
  }

  function render() {
    if (!tree) return;
    const rows = rowsInVisualOrder();
    const viewed = rows.map((row, index) =>
      row.folderName ? isFolderViewed(rows, index) : viewedHashes.has(row.hash),
    );
    rows.forEach((row, index) => row.element.toggleAttribute(VIEWED_ATTR, viewed[index]));
  }

  // The tree is a virtual list that recycles rows while scrolling, so a row can
  // start showing a different file at any time.
  const observer = new MutationObserver(render);

  function attachToTree() {
    const current = document.querySelector('.mr-tree-list');
    if (current === tree) return;
    observer.disconnect();
    tree = current;
    if (!tree) return;
    observer.observe(tree, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ['data-file-row', 'data-level', 'data-qa-file-name', 'style'],
    });
    render();
  }

  async function loadFiles() {
    const key = mrPath() + location.search;
    if (key === filesKey || Date.now() < retryAt) return;
    // Also blocks further attempts while this request is in flight.
    retryAt = Date.now() + RETRY_MS;
    try {
      const response = await fetch(`${mrPath()}/diffs_metadata.json${location.search}`);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      files = (await response.json()).diff_files;
      filesKey = key;
      retryAt = 0;
      updateViewed();
      render();
    } catch (error) {
      console.warn('[GitLab Viewed Files] Could not load the file list:', error);
    }
  }

  // localStorage writes made by the page itself fire no event, and the page can
  // swap the tree in and out (tab switches, hiding the file browser), so poll.
  function tick() {
    if (!mrPath()) return;
    attachToTree();
    if (!tree) return;
    loadFiles();
    const stored = readStored();
    if (stored !== lastStored) {
      lastStored = stored;
      updateViewed();
      render();
    }
  }

  tick();
  setInterval(tick, POLL_MS);
})();
