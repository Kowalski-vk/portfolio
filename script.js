(function () {
  'use strict';

  const PDFJS_WORKER_SRC = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
  const MOBILE_BREAKPOINT = 768;
  const THEME_STORAGE_KEY = 'grid-formula-theme';
  const THEME_COLORS = {
    light: '#F3F0E8',
    dark: '#0F1D30',
  };

  const TYPE_LABELS = {
    pdf: 'PDF',
    compare: 'До / После',
    image: 'Изображение',
  };

  const TYPE_ACTION_TEXT = {
    pdf: 'Открыть просмотр PDF →',
    compare: 'Сравнить до / после →',
    image: 'Смотреть в крупном размере →',
  };

  const state = {
    projects: [],
    activeFilter: 'all',
    lastFocusedElement: null,
    activeViewerCleanup: null,
  };

  const elements = {
    year: document.getElementById('current-year'),
    themeToggle: document.getElementById('theme-toggle'),
    themeColorMeta: document.getElementById('theme-color-meta'),
    navToggle: document.getElementById('nav-toggle'),
    siteNav: document.getElementById('site-nav'),
    filterButtons: Array.from(document.querySelectorAll('.filter-btn')),
    projectsGrid: document.getElementById('projects-grid'),
    projectsStatus: document.getElementById('projects-status'),
    modal: document.getElementById('project-modal'),
    modalDialog: document.querySelector('.modal-dialog'),
    modalCategory: document.getElementById('modal-category'),
    modalTitle: document.getElementById('modal-title'),
    modalClose: document.getElementById('modal-close'),
    modalBody: document.getElementById('modal-body'),
    modalDescription: document.getElementById('modal-description'),
    modalMeta: document.getElementById('modal-meta'),
  };

  /* ------------------------------------------------------------------------
     Переключатель светлой / глубокой синей темы
     ------------------------------------------------------------------------ */

  function applyTheme(theme) {
    const isDark = theme === 'dark';

    if (isDark) {
      document.documentElement.setAttribute('data-theme', 'dark');
    } else {
      document.documentElement.removeAttribute('data-theme');
    }

    if (elements.themeColorMeta) {
      elements.themeColorMeta.setAttribute(
        'content',
        isDark ? THEME_COLORS.dark : THEME_COLORS.light
      );
    }

    if (elements.themeToggle) {
      elements.themeToggle.setAttribute('aria-pressed', String(isDark));
      elements.themeToggle.setAttribute(
        'aria-label',
        isDark
          ? 'Переключить на светлую бумажную тему'
          : 'Переключить на тёмную тему (глубокий синий)'
      );
      elements.themeToggle.setAttribute(
        'title',
        isDark ? 'Включить светлую тему' : 'Включить глубокую синюю тему'
      );
    }
  }

  function initThemeToggle() {
    const currentTheme =
      document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
    applyTheme(currentTheme);

    if (!elements.themeToggle) return;

    elements.themeToggle.addEventListener('click', () => {
      const nextTheme =
        document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
      applyTheme(nextTheme);
      try {
        localStorage.setItem(THEME_STORAGE_KEY, nextTheme);
      } catch (_) {
        // Игнорируем ошибку при отключённом localStorage
      }
    });
  }

  function configurePdfWorker() {
    if (window.pdfjsLib && window.pdfjsLib.GlobalWorkerOptions) {
      window.pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS_WORKER_SRC;
    }
  }

  function escapeXml(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;');
  }

  function wrapText(text, maxChars, maxLines) {
    const words = String(text ?? '').trim().split(/\s+/).filter(Boolean);
    const lines = [];
    let current = '';

    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (candidate.length <= maxChars) {
        current = candidate;
      } else {
        if (current) lines.push(current);
        current = word;
        if (lines.length === maxLines - 1) break;
      }
    }

    if (current && lines.length < maxLines) {
      lines.push(current);
    }

    const joinedLength = lines.join(' ').length;
    if (words.join(' ').length > joinedLength && lines.length > 0) {
      lines[lines.length - 1] = lines[lines.length - 1].replace(/[.,;:!?-]*$/, '') + '…';
    }

    return lines;
  }

  function createCoverPlaceholder(project, filePathLabel) {
    const category = escapeXml(project.categoryLabel || 'Проект');
    const titleLines = wrapText(project.title || 'Без названия', 28, 2)
      .map((line, idx) => `<tspan x="56" dy="${idx === 0 ? 0 : 34}">${escapeXml(line)}</tspan>`)
      .join('');
    const pathNote = escapeXml(filePathLabel || project.cover || 'images/cover.jpg');

    const isBookLike = project.type === 'pdf';
    const isCover = project.type === 'image';

    const illustration = isCover
      ? `
        <rect x="275" y="108" width="250" height="340" fill="#FFFFFF" stroke="#C9C8C0" stroke-width="2"/>
        <rect x="275" y="108" width="250" height="12" fill="#1E3A5F"/>
        <rect x="303" y="148" width="140" height="10" fill="#1A1A1A"/>
        <rect x="303" y="168" width="194" height="6" fill="#B5B4AC"/>
        <circle cx="400" cy="296" r="62" fill="none" stroke="#1E3A5F" stroke-width="2"/>
        <circle cx="400" cy="296" r="34" fill="none" stroke="#1E3A5F" stroke-width="1.2" stroke-dasharray="5 5"/>
        <line x1="322" y1="296" x2="478" y2="296" stroke="#1E3A5F" stroke-width="1.2"/>
        <rect x="303" y="408" width="90" height="5" fill="#8A8982"/>
      `
      : isBookLike
      ? `
        <rect x="190" y="120" width="210" height="290" fill="#FFFFFF" stroke="#C9C8C0" stroke-width="1.5"/>
        <rect x="400" y="120" width="210" height="290" fill="#FFFFFF" stroke="#C9C8C0" stroke-width="1.5"/>
        <line x1="400" y1="120" x2="400" y2="410" stroke="#D8D7D0" stroke-width="2"/>
        <rect x="218" y="156" width="104" height="8" fill="#1E3A5F"/>
        <rect x="218" y="182" width="154" height="5" fill="#CBCAC2"/>
        <rect x="218" y="196" width="146" height="5" fill="#CBCAC2"/>
        <rect x="218" y="210" width="152" height="5" fill="#CBCAC2"/>
        <rect x="218" y="242" width="154" height="56" fill="#F2F2EE" stroke="#E0DFD8" stroke-width="1"/>
        <line x1="234" y1="270" x2="356" y2="270" stroke="#1E3A5F" stroke-width="1.5"/>
        <rect x="428" y="156" width="154" height="5" fill="#CBCAC2"/>
        <rect x="428" y="170" width="142" height="5" fill="#CBCAC2"/>
        <rect x="428" y="198" width="154" height="82" fill="none" stroke="#C9C8C0" stroke-width="1"/>
        <line x1="428" y1="224" x2="582" y2="224" stroke="#C9C8C0" stroke-width="1"/>
        <line x1="482" y1="198" x2="482" y2="280" stroke="#C9C8C0" stroke-width="1"/>
        <rect x="428" y="308" width="154" height="5" fill="#CBCAC2"/>
        <rect x="428" y="322" width="136" height="5" fill="#CBCAC2"/>
        <rect x="428" y="336" width="148" height="5" fill="#CBCAC2"/>
      `
      : `
        <rect x="170" y="128" width="460" height="270" fill="#FFFFFF" stroke="#C9C8C0" stroke-width="1.5"/>
        <polygon points="315,220 355,243 355,289 315,312 275,289 275,243" fill="none" stroke="#1E3A5F" stroke-width="2.5"/>
        <polygon points="315,233 344,249 344,283 315,299 286,283 286,249" fill="none" stroke="#1E3A5F" stroke-width="1" stroke-dasharray="4 3"/>
        <line x1="355" y1="243" x2="412" y2="210" stroke="#1E3A5F" stroke-width="2.5"/>
        <line x1="412" y1="210" x2="462" y2="239" stroke="#1E3A5F" stroke-width="2.5"/>
        <line x1="462" y1="239" x2="520" y2="205" stroke="#1E3A5F" stroke-width="2.5"/>
        <circle cx="412" cy="210" r="6" fill="#FFFFFF" stroke="#1E3A5F" stroke-width="2"/>
        <circle cx="462" cy="239" r="6" fill="#FFFFFF" stroke="#1E3A5F" stroke-width="2"/>
        <circle cx="520" cy="205" r="6" fill="#1E3A5F"/>
      `;

    const svg = `
      <svg xmlns="http://www.w3.org/2000/svg" width="800" height="600" viewBox="0 0 800 600">
        <rect width="800" height="600" fill="#F2F1EC"/>
        <rect x="28" y="28" width="744" height="544" fill="none" stroke="#DFDED7" stroke-width="1"/>
        <text x="56" y="76" font-family="Arial, sans-serif" font-size="16" font-weight="600" fill="#1E3A5F" letter-spacing="1.5">${category.toUpperCase()}</text>
        ${illustration}
        <text x="56" y="476" font-family="Georgia, serif" font-size="28" font-weight="700" fill="#1A1A1A">${titleLines}</text>
        <text x="56" y="544" font-family="monospace" font-size="14" fill="#666666">Заглушка · ${pathNote}</text>
      </svg>
    `.trim();

    return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
  }

  function createComparePlaceholder(mode, project) {
    const isBefore = mode === 'before';
    const pathNote = escapeXml(isBefore ? project.before : project.after);

    const svg = isBefore
      ? `
        <svg xmlns="http://www.w3.org/2000/svg" width="960" height="600" viewBox="0 0 960 600">
          <defs>
            <pattern id="grid" width="16" height="16" patternUnits="userSpaceOnUse">
              <path d="M 16 0 L 0 0 0 16" fill="none" stroke="#DCDAD1" stroke-width="0.7"/>
            </pattern>
          </defs>
          <rect width="960" height="600" fill="#ECEAE2"/>
          <rect width="960" height="600" fill="url(#grid)" opacity="0.65"/>
          <g transform="rotate(-1.2 480 300)" opacity="0.82">
            <rect x="92" y="102" width="776" height="396" fill="#F5F3EC" stroke="#B6B2A6" stroke-width="1.5" stroke-dasharray="6 4"/>
            <polygon points="222,226 286,262 286,336 222,374 156,336 156,262" fill="none" stroke="#5A5852" stroke-width="4.5" stroke-linejoin="bevel"/>
            <line x1="286" y1="262" x2="365" y2="230" stroke="#5A5852" stroke-width="3.2"/>
            <text x="372" y="236" font-family="Times New Roman, serif" font-size="30" fill="#4A4944">O</text>
            <line x1="222" y1="374" x2="222" y2="432" stroke="#5A5852" stroke-width="3"/>
            <text x="198" y="458" font-family="Courier New, monospace" font-size="26" fill="#4A4944">CH3</text>
            <line x1="422" y1="298" x2="546" y2="294" stroke="#66635C" stroke-width="2.5"/>
            <polygon points="552,294 532,284 534,304" fill="#66635C"/>
            <text x="434" y="276" font-family="Arial, sans-serif" font-size="18" font-style="italic" fill="#6D6A62">кат. H2SO4, 80°</text>
            <polygon points="682,222 748,262 748,334 682,372 616,334 616,262" fill="none" stroke="#5A5852" stroke-width="4"/>
            <line x1="636" y1="272" x2="636" y2="322" stroke="#5A5852" stroke-width="3"/>
            <line x1="684" y1="242" x2="730" y2="270" stroke="#5A5852" stroke-width="3"/>
            <line x1="684" y1="350" x2="730" y2="324" stroke="#5A5852" stroke-width="3"/>
            <line x1="748" y1="262" x2="808" y2="228" stroke="#5A5852" stroke-width="3.5"/>
            <text x="802" y="218" font-family="Comic Sans MS, Arial, sans-serif" font-size="24" fill="#4E4D48">OH</text>
            <text x="128" y="492" font-family="Courier New, monospace" font-size="16" fill="#77746C">Рис. 4.2 — исходный растр с разными шрифтами (${pathNote})</text>
          </g>
        </svg>
      `.trim()
      : `
        <svg xmlns="http://www.w3.org/2000/svg" width="960" height="600" viewBox="0 0 960 600">
          <rect width="960" height="600" fill="#FFFFFF"/>
          <rect x="78" y="96" width="804" height="408" fill="#FAFBF9" stroke="#E2E1DC" stroke-width="1"/>
          <g fill="none" stroke="#1E3A5F" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
            <polygon points="222,226 286,263 286,337 222,374 158,337 158,263"/>
            <line x1="172" y1="271" x2="172" y2="329"/>
            <line x1="222" y1="242" x2="272" y2="271"/>
            <line x1="222" y1="358" x2="272" y2="329"/>
            <line x1="286" y1="263" x2="350" y2="226"/>
            <line x1="222" y1="374" x2="222" y2="424"/>
            <polygon points="682,226 746,263 746,337 682,374 618,337 618,263"/>
            <line x1="632" y1="271" x2="632" y2="329"/>
            <line x1="682" y1="242" x2="732" y2="271"/>
            <line x1="682" y1="358" x2="732" y2="329"/>
            <line x1="746" y1="263" x2="804" y2="229"/>
          </g>
          <text x="358" y="233" font-family="Inter, Arial, sans-serif" font-size="25" font-weight="600" fill="#1A1A1A">NO<tspan dy="6" font-size="17">2</tspan></text>
          <text x="202" y="454" font-family="Inter, Arial, sans-serif" font-size="25" font-weight="600" fill="#1A1A1A">CH<tspan dy="6" font-size="17">3</tspan></text>
          <text x="810" y="235" font-family="Inter, Arial, sans-serif" font-size="25" font-weight="600" fill="#1A1A1A">OH</text>
          <line x1="422" y1="300" x2="546" y2="300" stroke="#1A1A1A" stroke-width="2"/>
          <polygon points="558,300 540,292 540,308" fill="#1A1A1A"/>
          <text x="484" y="280" text-anchor="middle" font-family="Inter, Arial, sans-serif" font-size="17" font-weight="500" fill="#1E3A5F">H<tspan dy="4" font-size="12">2</tspan><tspan dy="-4">SO</tspan><tspan dy="4" font-size="12">4</tspan><tspan dy="-4">, 80 °C</tspan></text>
          <text x="484" y="328" text-anchor="middle" font-family="Inter, Arial, sans-serif" font-size="15" fill="#555555">векторный вывод</text>
          <line x1="120" y1="472" x2="840" y2="472" stroke="#E2E1DC" stroke-width="1"/>
          <text x="120" y="494" font-family="Inter, Arial, sans-serif" font-size="14" font-weight="500" fill="#555555">Рис. 4.2. Очищенная векторная схема в едином стиле издания (${pathNote})</text>
        </svg>
      `.trim();

    return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
  }

  function attachImageFallback(img, buildFallback) {
    img.addEventListener('error', () => {
      if (img.dataset.fallbackApplied === 'true') return;
      img.dataset.fallbackApplied = 'true';
      img.src = buildFallback();
    });
  }

  function showStatus(messageHtml, isError) {
    elements.projectsStatus.innerHTML = messageHtml;
    elements.projectsStatus.classList.toggle('projects-status--error', Boolean(isError));
    elements.projectsStatus.hidden = false;
  }

  function hideStatus() {
    elements.projectsStatus.hidden = true;
    elements.projectsStatus.textContent = '';
    elements.projectsStatus.classList.remove('projects-status--error');
  }

  function createProjectCard(project) {
    const article = document.createElement('article');
    article.className = 'project-card';

    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'project-card-btn';
    button.setAttribute('aria-label', `Открыть проект: ${project.title}`);

    const coverWrap = document.createElement('div');
    coverWrap.className = 'card-cover-wrap';

    const img = document.createElement('img');
    img.className = 'card-cover';
    img.src = project.cover;
    img.alt = project.title;
    img.loading = 'lazy';
    attachImageFallback(img, () => createCoverPlaceholder(project, project.cover));
    coverWrap.appendChild(img);

    const typeBadge = document.createElement('span');
    typeBadge.className = 'card-type-badge';
    typeBadge.textContent = TYPE_LABELS[project.type] || 'Просмотр';
    coverWrap.appendChild(typeBadge);

    const body = document.createElement('div');
    body.className = 'card-body';

    const tag = document.createElement('span');
    tag.className = 'tag';
    tag.textContent = project.categoryLabel || project.category;

    const title = document.createElement('h3');
    title.className = 'card-title';
    title.textContent = project.title;

    const desc = document.createElement('p');
    desc.className = 'card-desc';
    desc.textContent = project.description;

    const hint = document.createElement('span');
    hint.className = 'card-action-hint';
    hint.textContent = TYPE_ACTION_TEXT[project.type] || 'Открыть проект →';

    body.append(tag, title, desc, hint);
    button.append(coverWrap, body);
    button.addEventListener('click', () => openModal(project, button));
    article.appendChild(button);

    return article;
  }

  function renderProjects(filter) {
    const filtered =
      filter === 'all'
        ? state.projects
        : state.projects.filter((project) => project.category === filter);

    elements.projectsGrid.innerHTML = '';

    if (filtered.length === 0) {
      showStatus('В выбранной категории пока нет опубликованных работ.', false);
      return;
    }

    hideStatus();
    const fragment = document.createDocumentFragment();
    for (const project of filtered) {
      fragment.appendChild(createProjectCard(project));
    }
    elements.projectsGrid.appendChild(fragment);
  }

  async function loadProjects() {
    showStatus('Загрузка проектов…', false);

    try {
      const response = await fetch('projects.json');
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const data = await response.json();
      if (!Array.isArray(data)) {
        throw new Error('Ожидался JSON-массив проектов');
      }

      state.projects = data;
      renderProjects(state.activeFilter);
    } catch (error) {
      const fileHint =
        window.location.protocol === 'file:'
          ? ' Похоже, страница открыта напрямую как файл (<code>file://</code>). Браузеры блокируют <code>fetch(\'projects.json\')</code> без локального сервера — запустите, например, <code>python -m http.server 8000</code>.'
          : '';
      showStatus(
        `<strong>Не удалось загрузить projects.json</strong> (${escapeXml(error.message)}).${fileHint}`,
        true
      );
    }
  }

  function initFilters() {
    for (const button of elements.filterButtons) {
      button.addEventListener('click', () => {
        const filter = button.dataset.filter || 'all';
        if (filter === state.activeFilter) return;

        state.activeFilter = filter;
        for (const btn of elements.filterButtons) {
          const isActive = btn === button;
          btn.classList.toggle('is-active', isActive);
          btn.setAttribute('aria-pressed', String(isActive));
        }

        renderProjects(filter);
      });
    }
  }

  function initMobileNav() {
    if (!elements.navToggle || !elements.siteNav) return;

    const closeNav = () => {
      elements.siteNav.classList.remove('is-open');
      elements.navToggle.setAttribute('aria-expanded', 'false');
      elements.navToggle.setAttribute('aria-label', 'Открыть меню');
    };

    elements.navToggle.addEventListener('click', () => {
      const isOpen = elements.siteNav.classList.toggle('is-open');
      elements.navToggle.setAttribute('aria-expanded', String(isOpen));
      elements.navToggle.setAttribute('aria-label', isOpen ? 'Закрыть меню' : 'Открыть меню');
    });

    elements.siteNav.querySelectorAll('a').forEach((link) => {
      link.addEventListener('click', closeNav);
    });

    window.addEventListener('resize', () => {
      if (window.innerWidth >= MOBILE_BREAKPOINT) {
        closeNav();
      }
    });

    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && elements.modal.hidden) {
        closeNav();
      }
    });
  }

  /* ------------------------------------------------------------------------
     Просмотрщик PDF (PDF.js)
     ------------------------------------------------------------------------ */

  function getSpreadPages(page, totalPages, isSpread) {
    if (!isSpread || totalPages <= 1 || page <= 1) {
      return [Math.min(Math.max(1, page), totalPages || 1)];
    }

    const leftPage = page % 2 === 0 ? page : page - 1;
    if (leftPage + 1 <= totalPages) {
      return [leftPage, leftPage + 1];
    }
    return [leftPage];
  }

  function mountPdfViewer(project, container) {
    configurePdfWorker();

    const viewer = document.createElement('div');
    viewer.className = 'pdf-viewer';

    const toolbar = document.createElement('div');
    toolbar.className = 'pdf-toolbar';

    // Навигация по страницам
    const navGroup = document.createElement('div');
    navGroup.className = 'pdf-group';

    const prevBtn = document.createElement('button');
    prevBtn.type = 'button';
    prevBtn.className = 'toolbar-btn';
    prevBtn.textContent = '← Назад';
    prevBtn.disabled = true;

    const counterEl = document.createElement('span');
    counterEl.className = 'pdf-counter';
    counterEl.textContent = 'Загрузка…';

    const nextBtn = document.createElement('button');
    nextBtn.type = 'button';
    nextBtn.className = 'toolbar-btn';
    nextBtn.textContent = 'Вперед →';
    nextBtn.disabled = true;

    navGroup.append(prevBtn, counterEl, nextBtn);

    // Масштаб
    const zoomGroup = document.createElement('div');
    zoomGroup.className = 'pdf-group';

    const zoomOutBtn = document.createElement('button');
    zoomOutBtn.type = 'button';
    zoomOutBtn.className = 'toolbar-btn toolbar-btn--icon';
    zoomOutBtn.textContent = '−';
    zoomOutBtn.setAttribute('aria-label', 'Уменьшить масштаб');
    zoomOutBtn.disabled = true;

    const zoomValueEl = document.createElement('span');
    zoomValueEl.className = 'pdf-zoom-value';
    zoomValueEl.textContent = '—';

    const zoomInBtn = document.createElement('button');
    zoomInBtn.type = 'button';
    zoomInBtn.className = 'toolbar-btn toolbar-btn--icon';
    zoomInBtn.textContent = '+';
    zoomInBtn.setAttribute('aria-label', 'Увеличить масштаб');
    zoomInBtn.disabled = true;

    const fitBtn = document.createElement('button');
    fitBtn.type = 'button';
    fitBtn.className = 'toolbar-btn';
    fitBtn.textContent = 'По ширине';
    fitBtn.disabled = true;

    zoomGroup.append(zoomOutBtn, zoomValueEl, zoomInBtn, fitBtn);

    // Переключатель режима отображения
    const modeSwitch = document.createElement('div');
    modeSwitch.className = 'mode-switch';
    modeSwitch.setAttribute('role', 'group');
    modeSwitch.setAttribute('aria-label', 'Режим просмотра страниц');

    const singleBtn = document.createElement('button');
    singleBtn.type = 'button';
    singleBtn.className = 'mode-btn';
    singleBtn.textContent = '1 стр.';

    const spreadBtn = document.createElement('button');
    spreadBtn.type = 'button';
    spreadBtn.className = 'mode-btn';
    spreadBtn.textContent = 'Разворот (2 стр.)';

    modeSwitch.append(singleBtn, spreadBtn);
    toolbar.append(navGroup, zoomGroup, modeSwitch);

    // Сцена и индикатор загрузки
    const stage = document.createElement('div');
    stage.className = 'pdf-stage';

    const pagesContainer = document.createElement('div');
    pagesContainer.className = 'pdf-pages';

    const loadingOverlay = document.createElement('div');
    loadingOverlay.className = 'pdf-loading';

    const spinner = document.createElement('div');
    spinner.className = 'spinner';
    spinner.setAttribute('aria-hidden', 'true');

    const loadingText = document.createElement('span');
    loadingText.textContent = 'Загрузка PDF…';

    loadingOverlay.append(spinner, loadingText);
    stage.append(pagesContainer, loadingOverlay);

    viewer.append(toolbar, stage);
    container.appendChild(viewer);

    const isInitiallyMobile = window.innerWidth < MOBILE_BREAKPOINT;

    const pdfState = {
      loadingTask: null,
      pdfDoc: null,
      currentPage: 1,
      totalPages: 0,
      isSpread: !isInitiallyMobile,
      lastIsMobile: isInitiallyMobile,
      scaleMode: 'fit',
      scale: 1,
      minScale: 0.4,
      maxScale: 3.0,
      renderTasks: [],
      renderId: 0,
      destroyed: false,
    };

    function showLoading(text) {
      loadingText.textContent = text;
      loadingOverlay.hidden = false;
    }

    function hideLoading() {
      loadingOverlay.hidden = true;
    }

    function showPdfError(titleText, detailHtml) {
      hideLoading();
      pagesContainer.innerHTML = '';
      const errorBox = document.createElement('div');
      errorBox.className = 'viewer-message';
      errorBox.innerHTML = `<strong>${escapeXml(titleText)}</strong>${detailHtml}`;
      pagesContainer.appendChild(errorBox);
    }

    function cancelActiveRenders() {
      for (const task of pdfState.renderTasks) {
        try {
          task.cancel();
        } catch (_) {
          // Игнорируем ошибку уже отмененной задачи
        }
      }
      pdfState.renderTasks = [];
    }

    function updateToolbar() {
      const hasDoc = Boolean(pdfState.pdfDoc && pdfState.totalPages > 0);
      const pages = hasDoc
        ? getSpreadPages(pdfState.currentPage, pdfState.totalPages, pdfState.isSpread)
        : [];
      const isMobile = window.innerWidth < MOBILE_BREAKPOINT;

      if (!hasDoc) {
        counterEl.textContent = 'Нет данных';
        prevBtn.disabled = true;
        nextBtn.disabled = true;
        zoomOutBtn.disabled = true;
        zoomInBtn.disabled = true;
        fitBtn.disabled = true;
        singleBtn.disabled = true;
        spreadBtn.disabled = true;
        zoomValueEl.textContent = '—';
        return;
      }

      const first = pages[0];
      const last = pages[pages.length - 1];

      counterEl.textContent =
        pages.length === 2
          ? `Стр. ${first}–${last} из ${pdfState.totalPages}`
          : `Стр. ${first} из ${pdfState.totalPages}`;

      prevBtn.disabled = first <= 1;
      nextBtn.disabled = last >= pdfState.totalPages;

      zoomOutBtn.disabled = pdfState.scale <= pdfState.minScale + 0.01;
      zoomInBtn.disabled = pdfState.scale >= pdfState.maxScale - 0.01;
      fitBtn.disabled = false;
      zoomValueEl.textContent = `${Math.round(pdfState.scale * 100)}%`;

      singleBtn.disabled = false;
      singleBtn.classList.toggle('is-active', !pdfState.isSpread);
      singleBtn.setAttribute('aria-pressed', String(!pdfState.isSpread));

      spreadBtn.disabled = isMobile || pdfState.totalPages <= 1;
      spreadBtn.classList.toggle('is-active', pdfState.isSpread);
      spreadBtn.setAttribute('aria-pressed', String(pdfState.isSpread));
      spreadBtn.title = isMobile
        ? 'На экранах уже 768px используется режим одной страницы'
        : 'Показать две страницы разворотом';
    }

    function computeFitScale(viewports) {
      const stageStyle = window.getComputedStyle(stage);
      const padX =
        (parseFloat(stageStyle.paddingLeft) || 0) +
        (parseFloat(stageStyle.paddingRight) || 0);
      const availableWidth = Math.max(240, (stage.clientWidth || container.clientWidth || 720) - padX);
      const gapWidth = viewports.length > 1 ? 2 : 0;
      const totalUnscaledWidth =
        viewports.reduce((sum, vp) => sum + vp.width, 0) + gapWidth;

      if (totalUnscaledWidth <= 0) return 1;
      const rawScale = availableWidth / totalUnscaledWidth;
      return Math.min(Math.max(rawScale, pdfState.minScale), 2.5);
    }

    async function renderCurrentView(scrollToTop) {
      if (!pdfState.pdfDoc || pdfState.destroyed) return;

      const currentRenderId = ++pdfState.renderId;
      cancelActiveRenders();
      showLoading('Рендеринг страниц…');

      const pagesToRender = getSpreadPages(
        pdfState.currentPage,
        pdfState.totalPages,
        pdfState.isSpread
      );
      pdfState.currentPage = pagesToRender[0];
      updateToolbar();

      try {
        const pageObjects = await Promise.all(
          pagesToRender.map((pageNum) => pdfState.pdfDoc.getPage(pageNum))
        );

        if (pdfState.destroyed || currentRenderId !== pdfState.renderId) return;

        const baseViewports = pageObjects.map((page) => page.getViewport({ scale: 1 }));
        if (pdfState.scaleMode === 'fit') {
          pdfState.scale = computeFitScale(baseViewports);
        }

        const effectiveScale = pdfState.scale;
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const fragment = document.createDocumentFragment();
        const tasks = [];

        pageObjects.forEach((page, index) => {
          const viewport = page.getViewport({ scale: effectiveScale });
          const canvas = document.createElement('canvas');
          canvas.className = 'pdf-page-canvas';
          canvas.width = Math.floor(viewport.width * dpr);
          canvas.height = Math.floor(viewport.height * dpr);
          canvas.style.width = `${Math.floor(viewport.width)}px`;
          canvas.style.height = `${Math.floor(viewport.height)}px`;
          canvas.setAttribute('aria-label', `Страница ${pagesToRender[index]}`);

          const context = canvas.getContext('2d');
          const task = page.render({
            canvasContext: context,
            viewport,
            transform: dpr !== 1 ? [dpr, 0, 0, dpr, 0, 0] : null,
          });
          tasks.push(task);
          fragment.appendChild(canvas);
        });

        pdfState.renderTasks = tasks;
        await Promise.all(tasks.map((task) => task.promise));

        if (pdfState.destroyed || currentRenderId !== pdfState.renderId) return;

        pagesContainer.innerHTML = '';
        pagesContainer.classList.toggle('is-spread', pagesToRender.length === 2);
        pagesContainer.appendChild(fragment);
        if (scrollToTop) {
          stage.scrollTop = 0;
        }
        hideLoading();
        updateToolbar();
      } catch (error) {
        if (error && error.name === 'RenderingCancelledException') return;
        if (!pdfState.destroyed && currentRenderId === pdfState.renderId) {
          showPdfError(
            'Ошибка при отрисовке страницы',
            `Не удалось отобразить страницу PDF (${escapeXml(error.message)}).`
          );
        }
      }
    }

    function goPrev() {
      if (!pdfState.pdfDoc) return;
      const pages = getSpreadPages(pdfState.currentPage, pdfState.totalPages, pdfState.isSpread);
      const first = pages[0];
      if (first <= 1) return;

      pdfState.currentPage = pdfState.isSpread
        ? first <= 2
          ? 1
          : first - 2
        : Math.max(1, first - 1);
      renderCurrentView(true);
    }

    function goNext() {
      if (!pdfState.pdfDoc) return;
      const pages = getSpreadPages(pdfState.currentPage, pdfState.totalPages, pdfState.isSpread);
      const last = pages[pages.length - 1];
      if (last >= pdfState.totalPages) return;

      pdfState.currentPage = last + 1;
      renderCurrentView(true);
    }

    function setSpreadMode(enableSpread) {
      if (!pdfState.pdfDoc) return;
      if (enableSpread && (window.innerWidth < MOBILE_BREAKPOINT || pdfState.totalPages <= 1)) {
        return;
      }
      if (pdfState.isSpread === enableSpread) return;

      pdfState.isSpread = enableSpread;
      pdfState.scaleMode = 'fit';
      const normalized = getSpreadPages(
        pdfState.currentPage,
        pdfState.totalPages,
        pdfState.isSpread
      );
      pdfState.currentPage = normalized[0];
      renderCurrentView(true);
    }

    prevBtn.addEventListener('click', goPrev);
    nextBtn.addEventListener('click', goNext);

    zoomOutBtn.addEventListener('click', () => {
      if (!pdfState.pdfDoc) return;
      pdfState.scaleMode = 'manual';
      pdfState.scale = Math.max(pdfState.minScale, +(pdfState.scale - 0.2).toFixed(2));
      renderCurrentView(false);
    });

    zoomInBtn.addEventListener('click', () => {
      if (!pdfState.pdfDoc) return;
      pdfState.scaleMode = 'manual';
      pdfState.scale = Math.min(pdfState.maxScale, +(pdfState.scale + 0.2).toFixed(2));
      renderCurrentView(false);
    });

    fitBtn.addEventListener('click', () => {
      if (!pdfState.pdfDoc) return;
      pdfState.scaleMode = 'fit';
      renderCurrentView(false);
    });

    singleBtn.addEventListener('click', () => setSpreadMode(false));
    spreadBtn.addEventListener('click', () => setSpreadMode(true));

    let resizeTimer = null;
    const handleResize = () => {
      window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(() => {
        if (pdfState.destroyed || !pdfState.pdfDoc) return;

        const isMobileNow = window.innerWidth < MOBILE_BREAKPOINT;
        let shouldRerender = pdfState.scaleMode === 'fit';

        if (isMobileNow && !pdfState.lastIsMobile) {
          pdfState.lastIsMobile = true;
          if (pdfState.isSpread) {
            pdfState.isSpread = false;
            pdfState.scaleMode = 'fit';
            shouldRerender = true;
          }
        } else if (!isMobileNow && pdfState.lastIsMobile) {
          pdfState.lastIsMobile = false;
          if (pdfState.totalPages > 1) {
            pdfState.isSpread = true;
            pdfState.scaleMode = 'fit';
            shouldRerender = true;
          }
        }

        if (shouldRerender) {
          renderCurrentView(false);
        } else {
          updateToolbar();
        }
      }, 150);
    };

    const handleKeydown = (event) => {
      if (pdfState.destroyed || !pdfState.pdfDoc) return;
      const tag = event.target && event.target.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;

      if (event.key === 'ArrowLeft') {
        goPrev();
      } else if (event.key === 'ArrowRight') {
        goNext();
      }
    };

    window.addEventListener('resize', handleResize);
    document.addEventListener('keydown', handleKeydown);

    if (!window.pdfjsLib) {
      updateToolbar();
      showPdfError(
        'Библиотека PDF.js не загрузилась',
        `Проверьте подключение к интернету для загрузки PDF.js с CDN и убедитесь, что файл <code>${escapeXml(project.pdf)}</code> доступен.`
      );
    } else if (!project.pdf) {
      updateToolbar();
      showPdfError(
        'Не указан путь к PDF',
        'Добавьте поле <code>"pdf": "pdfs/имя-файла.pdf"</code> в <code>projects.json</code>.'
      );
    } else {
      pdfState.loadingTask = window.pdfjsLib.getDocument(project.pdf);
      pdfState.loadingTask.promise
        .then((pdfDoc) => {
          if (pdfState.destroyed) {
            pdfDoc.destroy();
            return;
          }
          pdfState.pdfDoc = pdfDoc;
          pdfState.totalPages = pdfDoc.numPages;
          pdfState.currentPage = 1;
          if (pdfState.totalPages <= 1) {
            pdfState.isSpread = false;
          }
          renderCurrentView(true);
        })
        .catch(() => {
          if (pdfState.destroyed) return;
          updateToolbar();
          showPdfError(
            'PDF-файл не найден',
            `Поместите файл примера по пути <code>${escapeXml(project.pdf)}</code> (или измените путь в <code>projects.json</code>), чтобы просмотреть издание в читалке.`
          );
        });
    }

    return () => {
      pdfState.destroyed = true;
      window.clearTimeout(resizeTimer);
      window.removeEventListener('resize', handleResize);
      document.removeEventListener('keydown', handleKeydown);
      cancelActiveRenders();
      if (pdfState.loadingTask) {
        try {
          pdfState.loadingTask.destroy();
        } catch (_) {
          // Игнорируем ошибку при отмене загрузки
        }
      }
      if (pdfState.pdfDoc) {
        try {
          pdfState.pdfDoc.destroy();
        } catch (_) {
          // Игнорируем ошибку при закрытии документа
        }
      }
    };
  }

  /* ------------------------------------------------------------------------
     Слайдер сравнения «До / После»
     ------------------------------------------------------------------------ */

  function mountCompareViewer(project, container) {
    const wrapper = document.createElement('div');
    wrapper.className = 'compare-wrapper';

    const stage = document.createElement('div');
    stage.className = 'compare-stage';
    stage.style.setProperty('--position', '50%');

    const afterImg = document.createElement('img');
    afterImg.className = 'compare-after';
    afterImg.src = project.after || project.cover;
    afterImg.alt = `После обработки: ${project.title}`;
    afterImg.draggable = false;
    attachImageFallback(afterImg, () => createComparePlaceholder('after', project));

    const beforeLayer = document.createElement('div');
    beforeLayer.className = 'compare-before-layer';

    const beforeImg = document.createElement('img');
    beforeImg.className = 'compare-before';
    beforeImg.src = project.before || project.cover;
    beforeImg.alt = `Исходник: ${project.title}`;
    beforeImg.draggable = false;
    attachImageFallback(beforeImg, () => createComparePlaceholder('before', project));
    beforeLayer.appendChild(beforeImg);

    const labelBefore = document.createElement('span');
    labelBefore.className = 'compare-label compare-label--before';
    labelBefore.textContent = 'Исходник';

    const labelAfter = document.createElement('span');
    labelAfter.className = 'compare-label compare-label--after';
    labelAfter.textContent = 'После обработки';

    const divider = document.createElement('div');
    divider.className = 'compare-divider';

    const handle = document.createElement('button');
    handle.type = 'button';
    handle.className = 'compare-handle';
    handle.setAttribute('role', 'slider');
    handle.setAttribute('aria-label', 'Сравнение исходника и обработанной схемы');
    handle.setAttribute('aria-valuemin', '0');
    handle.setAttribute('aria-valuemax', '100');
    handle.setAttribute('aria-valuenow', '50');
    handle.innerHTML = `
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <polyline points="9 18 3 12 9 6"></polyline>
        <polyline points="15 6 21 12 15 18"></polyline>
      </svg>
    `;

    divider.appendChild(handle);
    stage.append(afterImg, beforeLayer, labelBefore, labelAfter, divider);

    const hint = document.createElement('p');
    hint.className = 'compare-hint';
    hint.textContent = 'Перетащите ползунок мышью или пальцем, чтобы сравнить исходник и результат обработки.';

    wrapper.append(stage, hint);
    container.appendChild(wrapper);

    let position = 50;
    let isDragging = false;

    function setPosition(nextPercent) {
      position = Math.min(100, Math.max(0, nextPercent));
      stage.style.setProperty('--position', `${position.toFixed(2)}%`);
      handle.setAttribute('aria-valuenow', String(Math.round(position)));
    }

    function updateFromClientX(clientX) {
      const rect = stage.getBoundingClientRect();
      if (rect.width <= 0) return;
      const percent = ((clientX - rect.left) / rect.width) * 100;
      setPosition(percent);
    }

    const onPointerDown = (event) => {
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      isDragging = true;
      stage.classList.add('is-dragging');
      if (stage.setPointerCapture) {
        try {
          stage.setPointerCapture(event.pointerId);
        } catch (_) {
          // Игнорируем в браузерах без захвата pointerId
        }
      }
      updateFromClientX(event.clientX);
    };

    const onPointerMove = (event) => {
      if (!isDragging) return;
      updateFromClientX(event.clientX);
    };

    const onPointerUp = (event) => {
      if (!isDragging) return;
      isDragging = false;
      stage.classList.remove('is-dragging');
      if (stage.hasPointerCapture && stage.hasPointerCapture(event.pointerId)) {
        try {
          stage.releasePointerCapture(event.pointerId);
        } catch (_) {
          // Игнорируем
        }
      }
    };

    const onHandleKeydown = (event) => {
      const step = event.shiftKey ? 10 : 5;
      if (event.key === 'ArrowLeft') {
        event.preventDefault();
        setPosition(position - step);
      } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        setPosition(position + step);
      } else if (event.key === 'Home') {
        event.preventDefault();
        setPosition(0);
      } else if (event.key === 'End') {
        event.preventDefault();
        setPosition(100);
      }
    };

    stage.addEventListener('pointerdown', onPointerDown);
    stage.addEventListener('pointermove', onPointerMove);
    stage.addEventListener('pointerup', onPointerUp);
    stage.addEventListener('pointercancel', onPointerUp);
    handle.addEventListener('keydown', onHandleKeydown);

    return () => {
      stage.removeEventListener('pointerdown', onPointerDown);
      stage.removeEventListener('pointermove', onPointerMove);
      stage.removeEventListener('pointerup', onPointerUp);
      stage.removeEventListener('pointercancel', onPointerUp);
      handle.removeEventListener('keydown', onHandleKeydown);
    };
  }

  /* ------------------------------------------------------------------------
     Просмотр увеличенного изображения (обложки)
     ------------------------------------------------------------------------ */

  function mountImageViewer(project, container) {
    const wrapper = document.createElement('div');
    wrapper.className = 'image-viewer';

    const figure = document.createElement('figure');
    figure.className = 'image-viewer-figure';

    const imgSrc = project.image || project.cover;
    const img = document.createElement('img');
    img.className = 'image-viewer-img';
    img.src = imgSrc;
    img.alt = project.title;
    attachImageFallback(img, () => createCoverPlaceholder(project, imgSrc));

    figure.appendChild(img);
    wrapper.appendChild(figure);
    container.appendChild(wrapper);

    return null;
  }

  /* ------------------------------------------------------------------------
     Управление модальным окном
     ------------------------------------------------------------------------ */

  function openModal(project, triggerElement) {
    if (state.activeViewerCleanup) {
      state.activeViewerCleanup();
      state.activeViewerCleanup = null;
    }

    state.lastFocusedElement = triggerElement || document.activeElement;
    elements.modalCategory.textContent = project.categoryLabel || project.category;
    elements.modalTitle.textContent = project.title;
    elements.modalDescription.textContent = project.description || '';

    elements.modalMeta.innerHTML = '';
    if (Array.isArray(project.meta) && project.meta.length > 0) {
      for (const item of project.meta) {
        const pill = document.createElement('span');
        pill.className = 'meta-pill';
        pill.textContent = item;
        elements.modalMeta.appendChild(pill);
      }
      elements.modalMeta.hidden = false;
    } else {
      elements.modalMeta.hidden = true;
    }

    elements.modalBody.innerHTML = '';
    elements.modal.hidden = false;
    document.body.classList.add('is-modal-open');

    if (project.type === 'pdf') {
      state.activeViewerCleanup = mountPdfViewer(project, elements.modalBody);
    } else if (project.type === 'compare') {
      state.activeViewerCleanup = mountCompareViewer(project, elements.modalBody);
    } else if (project.type === 'image') {
      state.activeViewerCleanup = mountImageViewer(project, elements.modalBody);
    } else {
      const msg = document.createElement('div');
      msg.className = 'viewer-message';
      msg.innerHTML = `<strong>Неизвестный тип проекта</strong>Проверьте поле <code>"type"</code> в <code>projects.json</code> (допустимо: <code>pdf</code>, <code>compare</code>, <code>image</code>).`;
      elements.modalBody.appendChild(msg);
    }

    elements.modalClose.focus({ preventScroll: true });
  }

  function closeModal() {
    if (elements.modal.hidden) return;

    if (state.activeViewerCleanup) {
      state.activeViewerCleanup();
      state.activeViewerCleanup = null;
    }

    elements.modalBody.innerHTML = '';
    elements.modal.hidden = true;
    document.body.classList.remove('is-modal-open');

    if (state.lastFocusedElement && typeof state.lastFocusedElement.focus === 'function') {
      state.lastFocusedElement.focus({ preventScroll: true });
      state.lastFocusedElement = null;
    }
  }

  function initModalEvents() {
    elements.modalClose.addEventListener('click', closeModal);

    elements.modal.addEventListener('click', (event) => {
      if (event.target === elements.modal) {
        closeModal();
      }
    });

    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && !elements.modal.hidden) {
        closeModal();
      }
    });
  }

  /* ------------------------------------------------------------------------
     Инициализация
     ------------------------------------------------------------------------ */

  if (elements.year) {
    elements.year.textContent = String(new Date().getFullYear());
  }

  initThemeToggle();
  configurePdfWorker();
  initMobileNav();
  initFilters();
  initModalEvents();
  loadProjects();
})();
