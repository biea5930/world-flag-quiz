import { COUNTRIES } from './data/countries.js';

const STORAGE_KEY = 'flag_quiz_progress_v1';
const TOTAL_COUNTRIES = COUNTRIES.length; // 197
const MAX_QUESTIONS = 10;
const MAX_LIVES = 3;
const MAX_HINTS = 3;

const COUNTRY_BY_CODE = new Map(COUNTRIES.map((c) => [c.code, c]));

// ============================================================================
// Storage Layer
// ============================================================================

function loadProgress() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { unlocked: [], stats: {} };
    const parsed = JSON.parse(raw);
    const unlocked = Array.isArray(parsed.unlocked)
      ? parsed.unlocked.filter((code) => COUNTRY_BY_CODE.has(code))
      : [];
    const stats = parsed.stats && typeof parsed.stats === 'object' ? parsed.stats : {};
    return { unlocked: Array.from(new Set(unlocked)), stats };
  } catch {
    return { unlocked: [], stats: {} };
  }
}

function saveProgress(progress) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // Ignore quota/private-mode storage errors cleanly
  }
}

// ============================================================================
// App State
// ============================================================================

const state = {
  screen: 'start', // 'start' | 'play' | 'result' | 'dex'
  progress: loadProgress(),

  // Start screen selections
  config: {
    mode: 'flag-to-name', // 'flag-to-name' | 'name-to-flag' | 'mixed'
    region: '전 세계',
    tier: 1 // 1 | 2 | 3
  },

  // Active quiz session
  session: null,

  // Encyclopedia filters
  dex: {
    region: '전체',
    status: 'all', // 'all' | 'unlocked' | 'locked' | 'wrong'
    query: ''
  }
};

let autoAdvanceTimer = null;

// ============================================================================
// DOM References
// ============================================================================

const $ = (id) => document.getElementById(id);

const screens = {
  start: $('screen-start'),
  play: $('screen-play'),
  result: $('screen-result'),
  dex: $('screen-dex')
};

const dom = {
  // Start
  startDexCount: $('start-dex-count'),
  modeSelector: $('mode-selector'),
  regionSelector: $('region-selector'),
  tierSelector: $('tier-selector'),
  tierCount1: $('tier-count-1'),
  tierCount2: $('tier-count-2'),
  tierCount3: $('tier-count-3'),
  poolFallbackNotice: $('pool-fallback-notice'),
  btnStartGame: $('btn-start-game'),
  startBtnSub: $('start-btn-sub'),
  btnStartReview: $('btn-start-review'),
  reviewCountPill: $('review-count-pill'),
  btnOpenDex: $('btn-open-dex'),

  // Play
  btnQuitGame: $('btn-quit-game'),
  playReviewBadge: $('play-review-badge'),
  playProgressText: $('play-progress-text'),
  playProgressFill: $('play-progress-fill'),
  playHearts: $('play-hearts'),
  btnUseHint: $('btn-use-hint'),
  hintCountText: $('hint-count-text'),
  questionFlagMode: $('question-flag-mode'),
  questionFlagImg: $('question-flag-img'),
  questionNameMode: $('question-name-mode'),
  questionRegionBadge: $('question-region-badge'),
  questionCountryName: $('question-country-name'),
  hintBanner: $('hint-banner'),
  hintBannerText: $('hint-banner-text'),
  choicesContainer: $('choices-container'),

  // Wrong modal
  wrongModal: $('wrong-modal'),
  wrongModalTitle: $('wrong-modal-title'),
  wrongChosenImg: $('wrong-chosen-img'),
  wrongChosenName: $('wrong-chosen-name'),
  wrongCorrectImg: $('wrong-correct-img'),
  wrongCorrectName: $('wrong-correct-name'),
  wrongSimilarAlert: $('wrong-similar-alert'),
  wrongSimilarText: $('wrong-similar-text'),
  wrongMetaTag: $('wrong-meta-tag'),
  wrongTipText: $('wrong-tip-text'),
  btnNextQuestion: $('btn-next-question'),

  // Result
  resultScore: $('result-score'),
  resultStatusBadge: $('result-status-badge'),
  resultHearts: $('result-hearts'),
  resultUnlockPill: $('result-unlock-pill'),
  resultReviewHeading: $('result-review-heading'),
  resultWrongList: $('result-wrong-list'),
  resultDexStat: $('result-dex-stat'),
  resultDexFill: $('result-dex-fill'),
  btnRetryWrong: $('btn-retry-wrong'),
  btnPlayAgain: $('btn-play-again'),
  btnGoHome: $('btn-go-home'),

  // Dex
  btnDexBack: $('btn-dex-back'),
  dexHeaderStat: $('dex-header-stat'),
  dexProgressFill: $('dex-progress-fill'),
  dexProgressPct: $('dex-progress-pct'),
  dexSearchInput: $('dex-search-input'),
  btnDexSearchClear: $('btn-dex-search-clear'),
  dexRegionTabs: $('dex-region-tabs'),
  dexStatusFilters: $('dex-status-filters'),
  dexGrid: $('dex-grid'),
  dexEmpty: $('dex-empty'),

  // Dex Detail Modal
  dexDetailModal: $('dex-detail-modal'),
  btnCloseDexDetail: $('btn-close-dex-detail'),
  dexDetailImg: $('dex-detail-img'),
  dexDetailName: $('dex-detail-name'),
  dexDetailRegion: $('dex-detail-region'),
  dexDetailCapital: $('dex-detail-capital'),
  dexDetailTip: $('dex-detail-tip'),
  dexDetailClueGeo: $('dex-detail-clue-geo'),
  dexDetailClueFlag: $('dex-detail-clue-flag'),
  dexStatCorrect: $('dex-stat-correct'),
  dexStatWrong: $('dex-stat-wrong'),
  dexStatRate: $('dex-stat-rate'),
  dexDetailSimilarSection: $('dex-detail-similar-section'),
  dexDetailSimilarList: $('dex-detail-similar-list')
};

// ============================================================================
// Helpers
// ============================================================================

function flagUrl(code) {
  return `https://flagcdn.com/w320/${code}.png`;
}

function setFlagImage(imgEl, code, altText) {
  if (!imgEl) return;
  let attempt = 0;
  imgEl.onerror = () => {
    attempt += 1;
    if (attempt === 1) {
      imgEl.src = `https://flagcdn.com/w320/${code}.png?r=1`;
    } else if (attempt === 2) {
      imgEl.src = `https://flagcdn.com/h240/${code}.png`;
    } else {
      imgEl.onerror = null;
    }
  };
  imgEl.alt = altText || '국기 이미지';
  imgEl.src = flagUrl(code);
}

function shuffle(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function renderHeartsHtml(lives, max = MAX_LIVES) {
  let html = '';
  for (let i = 0; i < max; i++) {
    const lost = i >= lives ? ' is-lost' : '';
    html += `<svg class="heart-icon${lost}" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/>
    </svg>`;
  }
  return html;
}

function getRegionPool(region) {
  if (region === '전 세계') return COUNTRIES;
  return COUNTRIES.filter((c) => c.region === region);
}

function getEligiblePool(region, tier) {
  const regionPool = getRegionPool(region);
  const filtered = regionPool.filter((c) => c.tier <= tier);
  const fallbackUsed = filtered.length < MAX_QUESTIONS;
  return {
    pool: fallbackUsed ? regionPool : filtered,
    rawCount: filtered.length,
    regionCount: regionPool.length,
    fallbackUsed
  };
}

function getReviewCountries() {
  const stats = state.progress.stats || {};
  const list = [];
  for (const [code, stat] of Object.entries(stats)) {
    const wrong = Number(stat?.wrong || 0);
    const correct = Number(stat?.correct || 0);
    if (wrong > 0 && COUNTRY_BY_CODE.has(code)) {
      const total = wrong + correct;
      list.push({
        country: COUNTRY_BY_CODE.get(code),
        wrong,
        correct,
        errorRate: total > 0 ? wrong / total : 1
      });
    }
  }
  list.sort((a, b) => {
    if (b.errorRate !== a.errorRate) return b.errorRate - a.errorRate;
    if (b.wrong !== a.wrong) return b.wrong - a.wrong;
    return a.correct - b.correct;
  });
  return list.map((item) => item.country);
}

function preloadImages(codes) {
  for (const code of codes) {
    const img = new Image();
    img.src = flagUrl(code);
  }
}

function showScreen(name) {
  clearTimeout(autoAdvanceTimer);
  state.screen = name;
  Object.entries(screens).forEach(([key, el]) => {
    el.classList.toggle('is-active', key === name);
  });
  window.scrollTo({ top: 0, behavior: 'instant' });
}

// ============================================================================
// 01. Start Screen Logic
// ============================================================================

function updateStartScreen() {
  const unlockedCount = state.progress.unlocked.length;
  dom.startDexCount.textContent = `${unlockedCount}/${TOTAL_COUNTRIES}`;

  // Mode buttons
  dom.modeSelector.querySelectorAll('.segment-btn').forEach((btn) => {
    const selected = btn.dataset.mode === state.config.mode;
    btn.classList.toggle('is-selected', selected);
    btn.setAttribute('aria-checked', String(selected));
  });

  // Region chips
  dom.regionSelector.querySelectorAll('.chip-btn').forEach((btn) => {
    const selected = btn.dataset.region === state.config.region;
    btn.classList.toggle('is-selected', selected);
    btn.setAttribute('aria-checked', String(selected));
  });

  // Tier counts for active region
  const regionPool = getRegionPool(state.config.region);
  const c1 = regionPool.filter((c) => c.tier <= 1).length;
  const c2 = regionPool.filter((c) => c.tier <= 2).length;
  const c3 = regionPool.length;

  dom.tierCount1.textContent = state.config.region === '전 세계' ? `주요 ${c1}개국` : `${c1}개국`;
  dom.tierCount2.textContent = `${c2}개국`;
  dom.tierCount3.textContent = `${c3}개국`;

  dom.tierSelector.querySelectorAll('.tier-card').forEach((btn) => {
    const selected = Number(btn.dataset.tier) === state.config.tier;
    btn.classList.toggle('is-selected', selected);
    btn.setAttribute('aria-checked', String(selected));
  });

  // Fallback notice
  const { fallbackUsed, regionCount } = getEligiblePool(state.config.region, state.config.tier);
  if (fallbackUsed) {
    dom.poolFallbackNotice.textContent = `10개 미만 → ${state.config.region} 전체(${regionCount}개국) 자동 출제`;
    dom.poolFallbackNotice.classList.remove('is-hidden');
  } else {
    dom.poolFallbackNotice.classList.add('is-hidden');
  }

  dom.startBtnSub.textContent = `(${MAX_QUESTIONS}문제 · 목숨 ${MAX_LIVES}개)`;

  // Review mode CTA
  const reviewList = getReviewCountries();
  if (reviewList.length > 0) {
    dom.btnStartReview.classList.remove('is-hidden');
    dom.reviewCountPill.textContent = `${reviewList.length}개국`;
  } else {
    dom.btnStartReview.classList.add('is-hidden');
  }
}

// ============================================================================
// 02. Quiz Session & Distractor Algorithm
// ============================================================================

function pickDistractors(answer, effectiveTier, isReview) {
  const chosen = [];
  const used = new Set([answer.code]);

  const addCandidate = (country) => {
    if (!country || used.has(country.code) || chosen.length >= 3) return false;
    used.add(country.code);
    chosen.push(country);
    return true;
  };

  const useSimilar = isReview || effectiveTier >= 2;

  if (useSimilar && Array.isArray(answer.similar) && answer.similar.length > 0) {
    const similarCandidates = shuffle(
      answer.similar.map((code) => COUNTRY_BY_CODE.get(code)).filter(Boolean)
    );
    const targetSimilarCount = Math.min(similarCandidates.length, Math.random() < 0.55 ? 2 : 1);
    for (let i = 0; i < targetSimilarCount; i++) {
      addCandidate(similarCandidates[i]);
    }
  }

  // Fill remaining from same region first
  const sameRegion = shuffle(COUNTRIES.filter((c) => c.region === answer.region && !used.has(c.code)));
  if (effectiveTier === 1 && !isReview) {
    // Easy mode: mix same region and worldwide pool for natural variety
    const easySameRegion = sameRegion.filter((c) => c.tier <= 2);
    const easyWorld = shuffle(COUNTRIES.filter((c) => c.tier <= 2 && !used.has(c.code)));
    for (const c of easySameRegion.slice(0, 2)) addCandidate(c);
    for (const c of easyWorld) {
      if (chosen.length >= 3) break;
      addCandidate(c);
    }
  } else {
    for (const c of sameRegion) {
      if (chosen.length >= 3) break;
      addCandidate(c);
    }
  }

  // Ultimate fallback from full 197 list
  if (chosen.length < 3) {
    for (const c of shuffle(COUNTRIES)) {
      if (chosen.length >= 3) break;
      addCandidate(c);
    }
  }

  return shuffle([answer, ...chosen]);
}

function resolveQuestionMode(configMode) {
  if (configMode === 'mixed') {
    return Math.random() < 0.5 ? 'flag-to-name' : 'name-to-flag';
  }
  return configMode;
}

function startQuizSession({ kind = 'normal', customCountries = null } = {}) {
  let targets = [];
  let effectiveTier = state.config.tier;
  const isReview = kind === 'review' || kind === 'retry-wrong';

  if (kind === 'retry-wrong' && Array.isArray(customCountries)) {
    targets = shuffle(customCountries).slice(0, MAX_QUESTIONS);
  } else if (kind === 'review') {
    targets = getReviewCountries().slice(0, MAX_QUESTIONS);
    if (targets.length === 0) return;
  } else {
    const { pool, fallbackUsed } = getEligiblePool(state.config.region, state.config.tier);
    if (fallbackUsed) effectiveTier = 3;
    targets = shuffle(pool).slice(0, Math.min(MAX_QUESTIONS, pool.length));
  }

  const questions = targets.map((country) => {
    const qMode = resolveQuestionMode(state.config.mode);
    const choices = pickDistractors(country, effectiveTier, isReview);
    return {
      country,
      qMode,
      choices
    };
  });

  state.session = {
    kind,
    questions,
    currentIndex: 0,
    score: 0,
    lives: MAX_LIVES,
    hintsLeft: MAX_HINTS,
    hintUsedOnCurrent: false,
    locked: false,
    wrongModalOpen: false,
    newUnlocks: 0,
    wrongList: []
  };

  // Preload all session flag images upfront for instant transitions
  const allSessionCodes = new Set();
  for (const q of questions) {
    allSessionCodes.add(q.country.code);
    for (const c of q.choices) allSessionCodes.add(c.code);
  }
  preloadImages(allSessionCodes);

  dom.wrongModal.classList.add('is-hidden');
  showScreen('play');
  renderCurrentQuestion();
}

function renderCurrentQuestion() {
  const s = state.session;
  if (!s) return;

  if (document.activeElement && typeof document.activeElement.blur === 'function') {
    document.activeElement.blur();
  }

  const q = s.questions[s.currentIndex];
  const total = s.questions.length;

  s.locked = false;
  s.hintUsedOnCurrent = false;

  // Topbar
  dom.playReviewBadge.classList.toggle('is-hidden', s.kind === 'normal');
  dom.playReviewBadge.textContent = s.kind === 'retry-wrong' ? '오답 재도전' : '오답 복습';
  dom.playProgressText.textContent = `${s.currentIndex + 1} / ${total}`;
  dom.playProgressFill.style.width = `${((s.currentIndex + 1) / total) * 100}%`;
  dom.playHearts.innerHTML = renderHeartsHtml(s.lives);
  dom.hintCountText.textContent = String(s.hintsLeft);
  dom.btnUseHint.disabled = s.hintsLeft <= 0;

  // Hide hint banner
  dom.hintBanner.classList.add('is-hidden');
  dom.hintBannerText.textContent = '';

  // Question card
  if (q.qMode === 'flag-to-name') {
    dom.questionFlagMode.classList.remove('is-hidden');
    dom.questionNameMode.classList.add('is-hidden');
    setFlagImage(dom.questionFlagImg, q.country.code, '퀴즈 국기 이미지');
  } else {
    dom.questionFlagMode.classList.add('is-hidden');
    dom.questionNameMode.classList.remove('is-hidden');
    dom.questionRegionBadge.textContent = q.country.region;
    dom.questionCountryName.textContent = q.country.name;
  }

  // Choices
  dom.choicesContainer.innerHTML = '';
  dom.choicesContainer.className = `choices-container mode-${q.qMode}`;

  q.choices.forEach((choice, idx) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.dataset.code = choice.code;
    btn.dataset.index = String(idx);

    if (q.qMode === 'flag-to-name') {
      btn.className = 'choice-btn choice-text-btn';
      btn.innerHTML = `
        <span class="choice-key tabular">${idx + 1}</span>
        <span class="choice-label">${choice.name}</span>
      `;
    } else {
      btn.className = 'choice-btn choice-flag-btn';
      btn.setAttribute('aria-label', `${idx + 1}번 국기 보기`);
      btn.innerHTML = `
        <div class="choice-flag-head">
          <span class="choice-key tabular">${idx + 1}</span>
        </div>
        <div class="flag-slot">
          <img class="flag-img" src="" alt="국기 보기 ${idx + 1}" />
        </div>
      `;
      setFlagImage(btn.querySelector('img'), choice.code, `국기 보기 ${idx + 1}`);
    }

    btn.addEventListener('click', () => handleChoiceSelect(choice.code));
    dom.choicesContainer.appendChild(btn);
  });

  // Preload upcoming question images
  const nextQ = s.questions[s.currentIndex + 1];
  if (nextQ) {
    const codes = [nextQ.country.code, ...nextQ.choices.map((c) => c.code)];
    preloadImages(codes);
  }
}

function handleUseHint() {
  const s = state.session;
  if (!s || s.locked || s.wrongModalOpen || s.hintUsedOnCurrent || s.hintsLeft <= 0) return;

  const q = s.questions[s.currentIndex];
  s.hintsLeft -= 1;
  s.hintUsedOnCurrent = true;

  dom.hintCountText.textContent = String(s.hintsLeft);
  dom.btnUseHint.disabled = true;

  const clueText = q.qMode === 'flag-to-name' ? q.country.clueGeo : q.country.clueFlag;
  dom.hintBannerText.textContent = clueText;
  dom.hintBanner.classList.remove('is-hidden');
}

function recordAnswer(code, isCorrect) {
  const stats = state.progress.stats;
  if (!stats[code]) {
    stats[code] = { correct: 0, wrong: 0 };
  }
  if (isCorrect) {
    stats[code].correct += 1;
    if (!state.progress.unlocked.includes(code)) {
      state.progress.unlocked.push(code);
      if (state.session) state.session.newUnlocks += 1;
    }
  } else {
    stats[code].wrong += 1;
  }
  saveProgress(state.progress);
}

function handleChoiceSelect(selectedCode) {
  const s = state.session;
  if (!s || s.locked || s.wrongModalOpen) return;

  s.locked = true;
  const q = s.questions[s.currentIndex];
  const answer = q.country;
  const isCorrect = selectedCode === answer.code;

  // Disable hint while transitioning
  dom.btnUseHint.disabled = true;

  // Visual highlight on all buttons
  const buttons = dom.choicesContainer.querySelectorAll('.choice-btn');
  buttons.forEach((btn) => {
    btn.disabled = true;
    const code = btn.dataset.code;
    if (code === answer.code) {
      btn.classList.add('is-correct');
    } else if (code === selectedCode && !isCorrect) {
      btn.classList.add('is-wrong');
    } else {
      btn.classList.add('is-dimmed');
    }
  });

  if (isCorrect) {
    s.score += 1;
    recordAnswer(answer.code, true);
    autoAdvanceTimer = setTimeout(() => {
      advanceOrFinish();
    }, 800);
  } else {
    s.lives = Math.max(0, s.lives - 1);
    dom.playHearts.innerHTML = renderHeartsHtml(s.lives);
    recordAnswer(answer.code, false);

    const chosenCountry = COUNTRY_BY_CODE.get(selectedCode);
    s.wrongList.push({
      country: answer,
      chosen: chosenCountry
    });

    autoAdvanceTimer = setTimeout(() => {
      openWrongModal(chosenCountry, answer);
    }, 280);
  }
}

// ============================================================================
// 03. Wrong Answer Sheet / Modal
// ============================================================================

function openWrongModal(chosen, answer) {
  const s = state.session;
  if (!s) return;
  s.wrongModalOpen = true;

  if (s.lives <= 0) {
    dom.wrongModalTitle.textContent = '게임 오버 💔';
  } else {
    dom.wrongModalTitle.textContent = `앗, 틀렸어요! 💔 (남은 목숨 ${s.lives})`;
  }

  setFlagImage(dom.wrongChosenImg, chosen.code, `${chosen.name} 국기`);
  dom.wrongChosenName.textContent = chosen.name;

  setFlagImage(dom.wrongCorrectImg, answer.code, `${answer.name} 국기`);
  dom.wrongCorrectName.textContent = answer.name;

  const isSimilarPair =
    (Array.isArray(answer.similar) && answer.similar.includes(chosen.code)) ||
    (Array.isArray(chosen.similar) && chosen.similar.includes(answer.code));

  if (isSimilarPair) {
    dom.wrongSimilarText.textContent = '자주 헷갈리는 닮은꼴 국기예요! 색상과 문양 차이를 비교해 보세요.';
    dom.wrongSimilarAlert.classList.remove('is-hidden');
  } else {
    dom.wrongSimilarAlert.classList.add('is-hidden');
  }

  dom.wrongMetaTag.textContent = `${answer.region} · 수도 ${answer.capital}`;
  dom.wrongTipText.textContent = answer.tip;

  const isEnd = s.lives <= 0 || s.currentIndex >= s.questions.length - 1;
  dom.btnNextQuestion.textContent = isEnd ? '결과 보기 →' : '다음 문제로 →';

  dom.wrongModal.classList.remove('is-hidden');
  dom.btnNextQuestion.focus();
}

function closeWrongModalAndAdvance() {
  const s = state.session;
  if (!s || !s.wrongModalOpen) return;
  s.wrongModalOpen = false;
  dom.wrongModal.classList.add('is-hidden');
  advanceOrFinish();
}

function advanceOrFinish() {
  const s = state.session;
  if (!s) return;

  if (s.lives <= 0 || s.currentIndex >= s.questions.length - 1) {
    renderResultScreen();
    showScreen('result');
    return;
  }

  s.currentIndex += 1;
  renderCurrentQuestion();
}

// ============================================================================
// 04. Result Screen
// ============================================================================

function renderResultScreen() {
  const s = state.session;
  if (!s) return;

  const total = s.questions.length;
  const isGameOver = s.lives <= 0;
  const isPerfect = !isGameOver && s.score === total;

  dom.resultScore.textContent = `${s.score} / ${total}`;

  dom.resultStatusBadge.classList.toggle('is-gameover', isGameOver);
  if (isGameOver) {
    dom.resultStatusBadge.textContent = '💔 게임 오버';
  } else if (isPerfect) {
    dom.resultStatusBadge.textContent = '🏆 완벽 클리어!';
  } else {
    dom.resultStatusBadge.textContent = `🎉 ${s.score}개국 클리어!`;
  }

  dom.resultHearts.innerHTML = renderHeartsHtml(s.lives);
  dom.resultUnlockPill.textContent =
    s.newUnlocks > 0 ? `+${s.newUnlocks} 신규 도감 해금` : '신규 도감 해금 없음';

  // Wrong list
  dom.resultWrongList.innerHTML = '';
  if (s.wrongList.length === 0) {
    dom.resultReviewHeading.textContent = '이번 판 기록';
    dom.resultWrongList.innerHTML = `
      <div class="perfect-card">
        <div class="perfect-card-title">모든 문제를 한 번에 맞혔어요!</div>
        <div class="perfect-card-sub">다른 대륙이나 더 높은 난이도에도 도전해 보세요.</div>
      </div>
    `;
    dom.btnRetryWrong.classList.add('is-hidden');
  } else {
    dom.resultReviewHeading.textContent = `이번 판 오답 복습 (${s.wrongList.length})`;
    s.wrongList.forEach(({ country, chosen }) => {
      const item = document.createElement('div');
      item.className = 'wrong-review-item';
      item.innerHTML = `
        <div class="wrong-review-top">
          <div class="flag-slot flag-slot-xs">
            <img class="flag-img" src="${flagUrl(country.code)}" alt="${country.name} 국기" loading="lazy" />
          </div>
          <div class="wrong-review-info">
            <span class="wrong-review-name">${country.name}</span>
            <span class="wrong-review-sub">정답 · 내 선택: <strong>${chosen.name}</strong></span>
          </div>
        </div>
        <div class="wrong-review-tip">💡 ${country.tip}</div>
      `;
      dom.resultWrongList.appendChild(item);
    });
    dom.btnRetryWrong.classList.remove('is-hidden');
    dom.btnRetryWrong.textContent = `틀린 문제만 다시 풀기 (${s.wrongList.length}문제)`;
  }

  // Dex progress
  const unlockedCount = state.progress.unlocked.length;
  const pct = Math.round((unlockedCount / TOTAL_COUNTRIES) * 100);
  dom.resultDexStat.textContent = `${unlockedCount} / ${TOTAL_COUNTRIES} (${pct}%)`;
  dom.resultDexFill.style.width = `${pct}%`;
}

// ============================================================================
// 05. Encyclopedia (Dex) Screen
// ============================================================================

function openDexScreen() {
  showScreen('dex');
  renderDex();
}

function renderDex() {
  const unlockedSet = new Set(state.progress.unlocked);
  const stats = state.progress.stats || {};
  const unlockedCount = unlockedSet.size;
  const pct = Math.round((unlockedCount / TOTAL_COUNTRIES) * 100);

  dom.dexHeaderStat.textContent = `${unlockedCount} / ${TOTAL_COUNTRIES}`;
  dom.dexProgressFill.style.width = `${pct}%`;
  dom.dexProgressPct.textContent = `${pct}%`;

  // Sync tab UI
  dom.dexRegionTabs.querySelectorAll('.dex-tab').forEach((tab) => {
    const selected = tab.dataset.region === state.dex.region;
    tab.classList.toggle('is-selected', selected);
    tab.setAttribute('aria-selected', String(selected));
  });

  dom.dexStatusFilters.querySelectorAll('.status-pill').forEach((pill) => {
    pill.classList.toggle('is-selected', pill.dataset.status === state.dex.status);
  });

  const query = state.dex.query.trim().toLowerCase();
  dom.btnDexSearchClear.classList.toggle('is-hidden', query.length === 0);

  let list = COUNTRIES.filter((c) => {
    if (state.dex.region !== '전체' && c.region !== state.dex.region) return false;

    const isUnlocked = unlockedSet.has(c.code);
    const wrongCount = Number(stats[c.code]?.wrong || 0);

    if (state.dex.status === 'unlocked' && !isUnlocked) return false;
    if (state.dex.status === 'locked' && isUnlocked) return false;
    if (state.dex.status === 'wrong' && wrongCount <= 0) return false;

    if (query.length > 0) {
      if (!isUnlocked) return false;
      const hay = `${c.name} ${c.capital}`.toLowerCase();
      if (!hay.includes(query)) return false;
    }

    return true;
  });

  if (state.dex.status === 'wrong') {
    list = [...list].sort((a, b) => {
      const wa = Number(stats[a.code]?.wrong || 0);
      const wb = Number(stats[b.code]?.wrong || 0);
      return wb - wa;
    });
  }

  dom.dexGrid.innerHTML = '';
  if (list.length === 0) {
    dom.dexEmpty.classList.remove('is-hidden');
    return;
  }

  dom.dexEmpty.classList.add('is-hidden');
  const fragment = document.createDocumentFragment();

  for (const country of list) {
    const isUnlocked = unlockedSet.has(country.code);
    const wrongCount = Number(stats[country.code]?.wrong || 0);

    const card = document.createElement('button');
    card.type = 'button';
    card.setAttribute('role', 'listitem');
    card.className = `dex-card ${isUnlocked ? 'is-unlocked' : 'is-locked'}`;

    const wrongBadgeHtml =
      wrongCount > 0 ? `<span class="dex-wrong-badge tabular">오답 ${wrongCount}</span>` : '';

    if (isUnlocked) {
      card.innerHTML = `
        ${wrongBadgeHtml}
        <div class="flag-slot">
          <img class="flag-img" src="${flagUrl(country.code)}" alt="${country.name} 국기" loading="lazy" />
        </div>
        <span class="dex-card-name">${country.name}</span>
      `;
      card.addEventListener('click', () => openDexDetailModal(country.code));
    } else {
      card.disabled = true;
      card.setAttribute('aria-label', '미수집 국가');
      card.innerHTML = `
        ${wrongBadgeHtml}
        <div class="dex-locked-slot" aria-hidden="true">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect>
            <path d="M7 11V7a5 5 0 0 1 10 0v4"></path>
          </svg>
        </div>
        <span class="dex-card-name">???</span>
      `;
    }

    fragment.appendChild(card);
  }

  dom.dexGrid.appendChild(fragment);
}

function openDexDetailModal(code) {
  const country = COUNTRY_BY_CODE.get(code);
  if (!country) return;

  const unlockedSet = new Set(state.progress.unlocked);
  const stat = state.progress.stats[code] || { correct: 0, wrong: 0 };
  const correct = Number(stat.correct || 0);
  const wrong = Number(stat.wrong || 0);
  const total = correct + wrong;
  const rate = total > 0 ? `${Math.round((correct / total) * 100)}%` : '-';

  setFlagImage(dom.dexDetailImg, country.code, `${country.name} 국기`);
  dom.dexDetailName.textContent = country.name;
  dom.dexDetailRegion.textContent = country.region;
  dom.dexDetailCapital.textContent = `수도: ${country.capital}`;
  dom.dexDetailTip.textContent = country.tip;
  dom.dexDetailClueGeo.textContent = country.clueGeo;
  dom.dexDetailClueFlag.textContent = country.clueFlag;

  dom.dexStatCorrect.textContent = `${correct}회`;
  dom.dexStatWrong.textContent = `${wrong}회`;
  dom.dexStatRate.textContent = rate;

  // Similar countries
  dom.dexDetailSimilarList.innerHTML = '';
  const similarList = (country.similar || [])
    .map((simCode) => COUNTRY_BY_CODE.get(simCode))
    .filter(Boolean);

  if (similarList.length === 0) {
    dom.dexDetailSimilarSection.classList.add('is-hidden');
  } else {
    dom.dexDetailSimilarSection.classList.remove('is-hidden');
    for (const sim of similarList) {
      const simUnlocked = unlockedSet.has(sim.code);
      const chip = document.createElement('button');
      chip.type = 'button';
      if (simUnlocked) {
        chip.className = 'similar-chip is-clickable';
        chip.innerHTML = `
          <img class="similar-chip-flag" src="${flagUrl(sim.code)}" alt="" />
          <span>${sim.name}</span>
        `;
        chip.addEventListener('click', () => openDexDetailModal(sim.code));
      } else {
        chip.className = 'similar-chip is-locked';
        chip.disabled = true;
        chip.textContent = '🔒 미수집 국가';
      }
      dom.dexDetailSimilarList.appendChild(chip);
    }
  }

  dom.dexDetailModal.classList.remove('is-hidden');
}

function closeDexDetailModal() {
  dom.dexDetailModal.classList.add('is-hidden');
}

// ============================================================================
// Event Bindings & Keyboard Shortcuts
// ============================================================================

function bindEvents() {
  // Start screen
  dom.modeSelector.addEventListener('click', (e) => {
    const btn = e.target.closest('.segment-btn');
    if (!btn) return;
    state.config.mode = btn.dataset.mode;
    updateStartScreen();
  });

  dom.regionSelector.addEventListener('click', (e) => {
    const btn = e.target.closest('.chip-btn');
    if (!btn) return;
    state.config.region = btn.dataset.region;
    updateStartScreen();
  });

  dom.tierSelector.addEventListener('click', (e) => {
    const btn = e.target.closest('.tier-card');
    if (!btn) return;
    state.config.tier = Number(btn.dataset.tier);
    updateStartScreen();
  });

  dom.btnStartGame.addEventListener('click', () => {
    startQuizSession({ kind: 'normal' });
  });

  dom.btnStartReview.addEventListener('click', () => {
    startQuizSession({ kind: 'review' });
  });

  dom.btnOpenDex.addEventListener('click', openDexScreen);

  // Play screen
  dom.btnQuitGame.addEventListener('click', () => {
    clearTimeout(autoAdvanceTimer);
    dom.wrongModal.classList.add('is-hidden');
    state.session = null;
    updateStartScreen();
    showScreen('start');
  });

  dom.btnUseHint.addEventListener('click', handleUseHint);

  // Wrong modal
  dom.btnNextQuestion.addEventListener('click', closeWrongModalAndAdvance);

  // Result screen
  dom.btnRetryWrong.addEventListener('click', () => {
    if (!state.session || state.session.wrongList.length === 0) return;
    const missedCountries = state.session.wrongList.map((item) => item.country);
    startQuizSession({ kind: 'retry-wrong', customCountries: missedCountries });
  });

  dom.btnPlayAgain.addEventListener('click', () => {
    const prevKind = state.session?.kind === 'review' ? 'review' : 'normal';
    if (prevKind === 'review' && getReviewCountries().length === 0) {
      startQuizSession({ kind: 'normal' });
    } else {
      startQuizSession({ kind: prevKind });
    }
  });

  dom.btnGoHome.addEventListener('click', () => {
    state.session = null;
    updateStartScreen();
    showScreen('start');
  });

  // Dex screen
  dom.btnDexBack.addEventListener('click', () => {
    updateStartScreen();
    showScreen('start');
  });

  dom.dexRegionTabs.addEventListener('click', (e) => {
    const tab = e.target.closest('.dex-tab');
    if (!tab) return;
    state.dex.region = tab.dataset.region;
    renderDex();
  });

  dom.dexStatusFilters.addEventListener('click', (e) => {
    const pill = e.target.closest('.status-pill');
    if (!pill) return;
    state.dex.status = pill.dataset.status;
    renderDex();
  });

  dom.dexSearchInput.addEventListener('input', (e) => {
    state.dex.query = e.target.value;
    renderDex();
  });

  dom.btnDexSearchClear.addEventListener('click', () => {
    state.dex.query = '';
    dom.dexSearchInput.value = '';
    renderDex();
    dom.dexSearchInput.focus();
  });

  // Dex detail modal
  dom.btnCloseDexDetail.addEventListener('click', closeDexDetailModal);
  dom.dexDetailModal.addEventListener('click', (e) => {
    if (e.target === dom.dexDetailModal) closeDexDetailModal();
  });

  // Keyboard shortcuts
  document.addEventListener('keydown', (e) => {
    // Escape closes dex detail modal
    if (e.key === 'Escape' && !dom.dexDetailModal.classList.contains('is-hidden')) {
      closeDexDetailModal();
      return;
    }

    if (state.screen !== 'play' || !state.session) return;
    const s = state.session;

    if (s.wrongModalOpen) {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        closeWrongModalAndAdvance();
      }
      return;
    }

    if (s.locked) return;

    if (['1', '2', '3', '4'].includes(e.key)) {
      const idx = Number(e.key) - 1;
      const q = s.questions[s.currentIndex];
      if (q && q.choices[idx]) {
        e.preventDefault();
        handleChoiceSelect(q.choices[idx].code);
      }
      return;
    }

    if (e.key === 'h' || e.key === 'H') {
      e.preventDefault();
      handleUseHint();
    }
  });
}

// ============================================================================
// Init
// ============================================================================

function init() {
  bindEvents();
  updateStartScreen();
  showScreen('start');
}

init();
