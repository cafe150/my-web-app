document.addEventListener('DOMContentLoaded', () => {
    const criteriaList = document.getElementById('criteria-list');
    const addCriterionBtn = document.getElementById('add-criterion-btn');
    const addGaugeBtn = document.getElementById('add-gauge-btn');
    const addGoodBtn = document.getElementById('add-good-btn');
    const addOkBtn = document.getElementById('add-ok-btn');
    const addBadBtn = document.getElementById('add-bad-btn');
    const addScoreBtn = document.getElementById('add-score-btn');
    const addRollBtn = document.getElementById('add-roll-btn');
    const addHitBtn = document.getElementById('add-hit-btn');
    const addMaxComboBtn = document.getElementById('add-maxcombo-btn');
    const totalGoodEl = document.getElementById('total-good');
    const totalOkEl = document.getElementById('total-ok');
    const totalBadEl = document.getElementById('total-bad');
    const totalRollEl = document.getElementById('total-roll');
    const totalHitEl = document.getElementById('total-hit');
    const totalGaugeInput = document.getElementById('total-gauge-input');
    const totalScoreInput = document.getElementById('total-score-input');
    const totalMaxComboInput = document.getElementById('total-maxcombo-input');
    const judgmentBanner = document.getElementById('judgment-banner');
    const judgmentFrameBadge = document.getElementById('judgment-frame-badge');
    const judgmentSubtext = document.getElementById('judgment-subtext');
    const conditionsStatusList = document.getElementById('conditions-status-list');
    const comboErrorAlert = document.getElementById('combo-error-alert');
    const comboErrorMessage = document.getElementById('combo-error-message');
    const criteriaLimitBadge = document.getElementById('criteria-limit-badge');
    const saveRecordBtn = document.getElementById('save-record-btn');
    const resetRecordBtn = document.getElementById('reset-record-btn');
    const bestRecordBadge = document.getElementById('best-record-badge');
    const priorityTrack = document.getElementById('priority-track');

    let criterionIdCounter = 0;

    // 合格条件の上限（ニジイロVer.仕様：魂ゲージ最大1 + その他最大3）
    const MAX_GAUGE_CRITERIA = 1;
    const MAX_OTHER_CRITERIA = 3;
    const RECORD_STORAGE_KEY = 'taiko_dan_records_v2';

    const FRAME_INFO = {
        clear: { label: 'クリア', shortLabel: '銀枠', className: 'frame-silver', subtext: '' },
        fullcombo: { label: 'フルコンボ', shortLabel: '金枠', className: 'frame-gold', subtext: 'フルコンボ!!' },
        dondaful: { label: 'ドンダフルコンボ', shortLabel: '虹枠', className: 'frame-rainbow', subtext: 'ドンダフルコンボ!!' }
    };

    // 優先順位: 銀枠赤(1) < 金枠赤(2) < 虹枠赤(3) < 銀枠金(4) < 金枠金(5) < 虹枠金(6)
    const RANK_META = {
        1: { label: '銀枠・赤合格', passClass: 'normal-pass', frameClass: 'frame-silver' },
        2: { label: '金枠・赤合格', passClass: 'normal-pass', frameClass: 'frame-gold' },
        3: { label: '虹枠・赤合格', passClass: 'normal-pass', frameClass: 'frame-rainbow' },
        4: { label: '銀枠・金合格', passClass: 'gold-pass', frameClass: 'frame-silver' },
        5: { label: '金枠・金合格', passClass: 'gold-pass', frameClass: 'frame-gold' },
        6: { label: '虹枠・金合格', passClass: 'gold-pass', frameClass: 'frame-rainbow' }
    };

    let savedRecord = loadSavedRecord();
    let lastJudgmentSnapshot = null;

    // 条件の項目名日本語マッピング
    const targetMap = {
        total: '3曲合計',
        each: '各曲ごと',
        song1: '1曲目',
        song2: '2曲目',
        song3: '3曲目'
    };

    const typeMap = {
        gauge: '魂ゲージ',
        good: '良の数',
        ok: '可の数',
        bad: '不可の数',
        score: 'スコア',
        roll: '連打数',
        hit: 'たたけた数',
        maxCombo: '最大コンボ数'
    };

    const opMap = {
        ge: '以上',
        le: '以下',
        lt: '未満'
    };

    const unitMap = {
        gauge: '%',
        score: '点'
    };

    // 3曲通して（トータル）のみで判定する項目
    const TOTAL_ONLY_TYPES = new Set(['gauge', 'score', 'maxCombo']);

    // デフォルト条件の追加（魂ゲージは3曲合計でトータル計算に設定）
    const defaultCriteria = [
        { target: 'total', type: 'gauge', operator: 'ge', normal: 80, gold: 100 },
        { target: 'total', type: 'bad', operator: 'lt', normal: 10, gold: 3 }
    ];

    // 初期化
    defaultCriteria.forEach(crit => addCriterion(crit));
    setupEventListeners();
    renderBestRecordUI();
    calculateAndJudge();

    // 記録の読み込み・保存
    function loadSavedRecord() {
        try {
            const raw = localStorage.getItem(RECORD_STORAGE_KEY);
            if (!raw) return { bestRank: 0, bestCriteria: {} };
            const parsed = JSON.parse(raw);
            return {
                bestRank: Number.isInteger(parsed.bestRank) ? parsed.bestRank : 0,
                bestCriteria: parsed.bestCriteria && typeof parsed.bestCriteria === 'object' ? parsed.bestCriteria : {}
            };
        } catch {
            return { bestRank: 0, bestCriteria: {} };
        }
    }

    function persistSavedRecord() {
        try {
            localStorage.setItem(RECORD_STORAGE_KEY, JSON.stringify(savedRecord));
        } catch {
            // ストレージ利用不可環境ではメモリ上のみ保持
        }
    }

    function renderBestRecordUI() {
        const rank = savedRecord.bestRank || 0;
        if (rank > 0 && RANK_META[rank]) {
            const meta = RANK_META[rank];
            bestRecordBadge.textContent = meta.label;
            bestRecordBadge.className = `best-record-badge ${meta.passClass} ${meta.frameClass}`;
        } else {
            bestRecordBadge.textContent = '未記録';
            bestRecordBadge.className = 'best-record-badge unrecorded';
        }

        priorityTrack.querySelectorAll('.priority-step').forEach(step => {
            const stepRank = parseInt(step.dataset.rank, 10);
            step.classList.toggle('achieved', rank > 0 && stepRank <= rank);
            step.classList.toggle('current', stepRank === rank);
        });
    }

    // 現在の条件数カウント（魂ゲージ / その他）
    function getCriteriaCounts() {
        const rows = criteriaList.querySelectorAll('.criterion-row');
        let gaugeCount = 0;
        let otherCount = 0;
        rows.forEach(row => {
            const type = row.querySelector('.crit-type').value;
            if (type === 'gauge') {
                gaugeCount++;
            } else {
                otherCount++;
            }
        });
        return { gaugeCount, otherCount };
    }

    function canAddCriterionType(type) {
        const { gaugeCount, otherCount } = getCriteriaCounts();
        if (type === 'gauge') return gaugeCount < MAX_GAUGE_CRITERIA;
        return otherCount < MAX_OTHER_CRITERIA;
    }

    function updateCriteriaLimitUI() {
        const { gaugeCount, otherCount } = getCriteriaCounts();
        criteriaLimitBadge.textContent = `魂ゲージ ${gaugeCount}/${MAX_GAUGE_CRITERIA} ・ その他 ${otherCount}/${MAX_OTHER_CRITERIA}`;

        const gaugeFull = gaugeCount >= MAX_GAUGE_CRITERIA;
        const otherFull = otherCount >= MAX_OTHER_CRITERIA;

        addGaugeBtn.disabled = gaugeFull;
        [addGoodBtn, addOkBtn, addBadBtn, addScoreBtn, addRollBtn, addHitBtn, addMaxComboBtn].forEach(btn => {
            btn.disabled = otherFull;
        });
        addCriterionBtn.disabled = gaugeFull && otherFull;
    }

    // 課題曲「? ? ?」表示制御
    function setSongSecretState(songIndex, isSecret) {
        const cb = document.getElementById(`song${songIndex}-secret`);
        const input = document.getElementById(`song${songIndex}-name`);
        if (!cb || !input) return;

        cb.checked = isSecret;
        if (isSecret) {
            if (input.dataset.isHidden !== 'true') {
                input.dataset.realName = input.value;
            }
            input.dataset.isHidden = 'true';
            input.value = '? ? ?';
            input.readOnly = true;
            input.classList.add('is-secret');
        } else {
            if (input.dataset.isHidden === 'true') {
                input.value = input.dataset.realName || '';
                delete input.dataset.isHidden;
            }
            input.readOnly = false;
            input.classList.remove('is-secret');
        }
    }

    // 条件を追加する関数
    function addCriterion(data = { target: 'total', type: 'good', operator: 'ge', normal: '', gold: '' }) {
        if (!canAddCriterionType(data.type)) {
            return;
        }
        const id = criterionIdCounter++;
        const row = document.createElement('div');
        row.className = 'criterion-row';
        row.dataset.id = id;
        row.dataset.prevType = data.type;

        // 3曲トータル固定項目の場合は対象を「3曲合計」に固定
        const isTotalOnly = TOTAL_ONLY_TYPES.has(data.type);

        row.innerHTML = `
            <div class="form-group">
                <label for="crit-${id}-target">対象</label>
                <select id="crit-${id}-target" class="select-field crit-target" ${isTotalOnly ? 'disabled' : ''}>
                    <option value="total" ${data.target === 'total' || isTotalOnly ? 'selected' : ''}>3曲合計</option>
                    <option value="each" ${data.target === 'each' && !isTotalOnly ? 'selected' : ''}>各曲ごと</option>
                    <option value="song1" ${data.target === 'song1' && !isTotalOnly ? 'selected' : ''}>1曲目</option>
                    <option value="song2" ${data.target === 'song2' && !isTotalOnly ? 'selected' : ''}>2曲目</option>
                    <option value="song3" ${data.target === 'song3' && !isTotalOnly ? 'selected' : ''}>3曲目</option>
                </select>
            </div>
            <div class="form-group">
                <label for="crit-${id}-type">項目</label>
                <select id="crit-${id}-type" class="select-field crit-type">
                    <option value="gauge" ${data.type === 'gauge' ? 'selected' : ''}>魂ゲージ (%)</option>
                    <option value="good" ${data.type === 'good' ? 'selected' : ''}>良の数</option>
                    <option value="ok" ${data.type === 'ok' ? 'selected' : ''}>可の数</option>
                    <option value="bad" ${data.type === 'bad' ? 'selected' : ''}>不可の数</option>
                    <option value="score" ${data.type === 'score' ? 'selected' : ''}>スコア</option>
                    <option value="roll" ${data.type === 'roll' ? 'selected' : ''}>連打数</option>
                    <option value="hit" ${data.type === 'hit' ? 'selected' : ''}>たたけた数</option>
                    <option value="maxCombo" ${data.type === 'maxCombo' ? 'selected' : ''}>最大コンボ数</option>
                </select>
            </div>
            <div class="form-group">
                <label for="crit-${id}-operator">条件</label>
                <select id="crit-${id}-operator" class="select-field crit-operator">
                    <option value="ge" ${data.operator === 'ge' ? 'selected' : ''}>以上</option>
                    <option value="le" ${data.operator === 'le' ? 'selected' : ''}>以下</option>
                    <option value="lt" ${data.operator === 'lt' ? 'selected' : ''}>未満</option>
                </select>
            </div>
            <div class="form-group">
                <label for="crit-${id}-normal" class="criterion-badge normal">通常合格値</label>
                <input id="crit-${id}-normal" type="number" inputmode="numeric" class="input-field number-input crit-val-normal" min="0" placeholder="0">
            </div>
            <div class="form-group">
                <label for="crit-${id}-gold" class="criterion-badge gold">金合格値</label>
                <input id="crit-${id}-gold" type="number" inputmode="numeric" class="input-field number-input crit-val-gold" min="0" placeholder="0">
            </div>
            <button type="button" class="btn btn-danger delete-crit-btn" title="削除" aria-label="この条件を削除">
                <i class="fa-solid fa-trash-can" aria-hidden="true"></i>
            </button>
        `;

        row.querySelector('.crit-val-normal').value = data.normal ?? '';
        row.querySelector('.crit-val-gold').value = data.gold ?? '';

        const targetSelect = row.querySelector('.crit-target');
        const typeSelect = row.querySelector('.crit-type');
        const operatorSelect = row.querySelector('.crit-operator');

        // 項目変更時の処理（上限チェック・3曲トータル固定・以上/未満の自動切替）
        typeSelect.addEventListener('change', () => {
            const val = typeSelect.value;
            const prevType = row.dataset.prevType || 'good';
            const { gaugeCount, otherCount } = getCriteriaCounts();

            // 上限超過時は元の種別へ戻す
            if ((val === 'gauge' && gaugeCount > MAX_GAUGE_CRITERIA) ||
                (val !== 'gauge' && otherCount > MAX_OTHER_CRITERIA)) {
                typeSelect.value = prevType;
                return;
            }
            row.dataset.prevType = val;

            if (TOTAL_ONLY_TYPES.has(val)) {
                targetSelect.value = 'total';
                targetSelect.disabled = true;
            } else {
                targetSelect.disabled = false;
            }

            // 「以上」「未満」の自動切替
            if (val === 'ok' || val === 'bad') {
                operatorSelect.value = 'lt'; // 未満
            } else {
                operatorSelect.value = 'ge'; // 以上
            }

            updateCriteriaLimitUI();
            calculateAndJudge();
        });

        // 削除ボタンのイベント
        row.querySelector('.delete-crit-btn').addEventListener('click', () => {
            row.remove();
            updateCriteriaLimitUI();
            calculateAndJudge();
        });

        // 変更監視のイベント (入力変更時はその場で判定)
        row.querySelectorAll('select, input').forEach(elem => {
            elem.addEventListener('input', calculateAndJudge);
        });

        criteriaList.appendChild(row);
        updateCriteriaLimitUI();
        calculateAndJudge();
    }

    // コンボ数自動逆算ロジック
    function autoFillCombo(songIndex) {
        const comboInput = document.getElementById(`song${songIndex}-combo`);
        const combo = parseInt(comboInput.value);
        if (isNaN(combo) || combo <= 0) return;

        const goodInput = document.getElementById(`result${songIndex}-good`);
        const okInput = document.getElementById(`result${songIndex}-ok`);
        const badInput = document.getElementById(`result${songIndex}-bad`);

        const goodVal = goodInput.value;
        const okVal = okInput.value;
        const badVal = badInput.value;

        const filled = [];
        if (goodVal !== '') filled.push({ name: 'good', el: goodInput, val: parseInt(goodVal) || 0 });
        if (okVal !== '') filled.push({ name: 'ok', el: okInput, val: parseInt(okVal) || 0 });
        if (badVal !== '') filled.push({ name: 'bad', el: badInput, val: parseInt(badVal) || 0 });

        // 3つのうち2つに入力があるとき、残りの1つを逆算して自動入力
        if (filled.length === 2) {
            const sum = filled[0].val + filled[1].val;
            const remain = Math.max(0, combo - sum);

            if (goodVal === '') {
                goodInput.value = remain;
            } else if (okVal === '') {
                okInput.value = remain;
            } else if (badVal === '') {
                badInput.value = remain;
            }
        }
    }

    // イベントリスナー設定
    function setupEventListeners() {
        // 通常の条件追加ボタン（空き枠に応じて追加）
        addCriterionBtn.addEventListener('click', () => {
            if (canAddCriterionType('good')) {
                addCriterion({ target: 'total', type: 'good', operator: 'ge', normal: '', gold: '' });
            } else if (canAddCriterionType('gauge')) {
                addCriterion({ target: 'total', type: 'gauge', operator: 'ge', normal: '', gold: '' });
            }
        });

        // 課題曲「? ? ?」トグル
        document.querySelectorAll('.song-secret-cb').forEach(cb => {
            cb.addEventListener('change', () => {
                const songIndex = parseInt(cb.dataset.songIndex, 10);
                setSongSecretState(songIndex, cb.checked);
            });
        });

        // 記録の保存（優先順位に従い上書き＆各お題ベスト更新）
        saveRecordBtn.addEventListener('click', () => {
            if (!lastJudgmentSnapshot || !lastJudgmentSnapshot.canSave) return;

            if (lastJudgmentSnapshot.rank > (savedRecord.bestRank || 0)) {
                savedRecord.bestRank = lastJudgmentSnapshot.rank;
            }

            lastJudgmentSnapshot.criteriaSnapshots.forEach(snap => {
                const prev = savedRecord.bestCriteria[snap.key];
                const isBetter = (curr, old, op) => {
                    if (old === undefined || old === null) return true;
                    return op === 'ge' ? curr > old : curr < old;
                };

                if (Array.isArray(snap.value)) {
                    const prevArr = Array.isArray(prev) ? prev : [null, null, null];
                    savedRecord.bestCriteria[snap.key] = snap.value.map((v, idx) =>
                        isBetter(v, prevArr[idx], snap.operator) ? v : prevArr[idx]
                    );
                } else if (isBetter(snap.value, prev, snap.operator)) {
                    savedRecord.bestCriteria[snap.key] = snap.value;
                }
            });

            persistSavedRecord();
            renderBestRecordUI();
            calculateAndJudge();
        });

        // 記録のリセット（誤操作防止の確認あり）
        resetRecordBtn.addEventListener('click', () => {
            if (!window.confirm('保存されたベスト記録をリセットしますか？')) return;
            savedRecord = { bestRank: 0, bestCriteria: {} };
            persistSavedRecord();
            renderBestRecordUI();
            calculateAndJudge();
        });

        // 各種クイック追加ボタン
        addGaugeBtn.addEventListener('click', () => {
            addCriterion({ target: 'total', type: 'gauge', operator: 'ge', normal: '', gold: '' });
        });
        addGoodBtn.addEventListener('click', () => {
            addCriterion({ target: 'total', type: 'good', operator: 'ge', normal: '', gold: '' });
        });
        addOkBtn.addEventListener('click', () => {
            addCriterion({ target: 'total', type: 'ok', operator: 'lt', normal: '', gold: '' });
        });
        addBadBtn.addEventListener('click', () => {
            addCriterion({ target: 'total', type: 'bad', operator: 'lt', normal: '', gold: '' });
        });
        addScoreBtn.addEventListener('click', () => {
            addCriterion({ target: 'total', type: 'score', operator: 'ge', normal: '', gold: '' });
        });
        addRollBtn.addEventListener('click', () => {
            addCriterion({ target: 'total', type: 'roll', operator: 'ge', normal: '', gold: '' });
        });
        addHitBtn.addEventListener('click', () => {
            addCriterion({ target: 'total', type: 'hit', operator: 'ge', normal: '', gold: '' });
        });
        addMaxComboBtn.addEventListener('click', () => {
            addCriterion({ target: 'total', type: 'maxCombo', operator: 'ge', normal: '', gold: '' });
        });

        // 実績入力フィールドの変更監視（入力中は即時判定、確定時にコンボ自動逆算も実行）
        const resultInputs = document.querySelectorAll('.result-input');
        resultInputs.forEach(input => {
            input.addEventListener('input', () => {
                calculateAndJudge();
            });
            input.addEventListener('change', (e) => {
                const row = e.target.closest('.result-row');
                if (row) {
                    const songIndex = parseInt(row.dataset.songIndex, 10);
                    if (songIndex) {
                        autoFillCombo(songIndex);
                    }
                }
                calculateAndJudge();
            });
        });

        // 楽曲設定（コンボ数など）の変更監視 (こちらも確定時に計算)
        const songCombos = [
            document.getElementById('song1-combo'),
            document.getElementById('song2-combo'),
            document.getElementById('song3-combo')
        ];
        songCombos.forEach((input, index) => {
            input.addEventListener('change', () => {
                autoFillCombo(index + 1);
                calculateAndJudge();
            });
        });

        // Enterキーによる次の項目へのフォーカス遷移 ＆ そのタイミングでの計算実行
        const focusableElements = [
            document.getElementById('result1-good'),
            document.getElementById('result1-ok'),
            document.getElementById('result1-bad'),
            document.getElementById('result1-roll'),
            document.getElementById('result2-good'),
            document.getElementById('result2-ok'),
            document.getElementById('result2-bad'),
            document.getElementById('result2-roll'),
            document.getElementById('result3-good'),
            document.getElementById('result3-ok'),
            document.getElementById('result3-bad'),
            document.getElementById('result3-roll'),
            totalGaugeInput,
            totalScoreInput,
            totalMaxComboInput
        ];

        focusableElements.forEach((el, index) => {
            if (!el) return;
            el.addEventListener('keydown', (e) => {
                if (e.key === 'Enter') {
                    e.preventDefault();

                    // Enterが押された時点で逆算と合格計算を即座に実行する
                    const row = el.closest('.result-row');
                    if (row) {
                        const songIndex = parseInt(row.dataset.songIndex);
                        if (songIndex) {
                            autoFillCombo(songIndex);
                        }
                    }
                    calculateAndJudge();

                    // 次の要素へフォーカス移動
                    const nextIndex = (index + 1) % focusableElements.length;
                    focusableElements[nextIndex].focus();
                    focusableElements[nextIndex].select();
                }
            });
        });
    }

    // 合計の計算と合格判定
    function calculateAndJudge() {
        // 1. 各曲の入力値の取得
        const results = [];
        let hasAnyInput = false;
        let allSongsHaveJudgement = true;

        for (let i = 1; i <= 3; i++) {
            const goodVal = document.getElementById(`result${i}-good`).value;
            const okVal = document.getElementById(`result${i}-ok`).value;
            const badVal = document.getElementById(`result${i}-bad`).value;
            const rollVal = document.getElementById(`result${i}-roll`).value;

            if (goodVal === '' && okVal === '' && badVal === '') {
                allSongsHaveJudgement = false;
            }

            if (goodVal !== '' || okVal !== '' || badVal !== '' || rollVal !== '') {
                hasAnyInput = true;
                // 実績入力（初到達）により「? ? ?」課題曲を自動開示
                const secretCb = document.getElementById(`song${i}-secret`);
                if (secretCb && secretCb.checked) {
                    setSongSecretState(i, false);
                }
            }

            const good = parseInt(goodVal, 10) || 0;
            const ok = parseInt(okVal, 10) || 0;
            const bad = parseInt(badVal, 10) || 0;
            const roll = parseInt(rollVal, 10) || 0;

            results.push({
                good,
                ok,
                bad,
                roll,
                hit: good + ok + roll
            });
        }

        const totalGaugeVal = totalGaugeInput.value;
        const totalScoreVal = totalScoreInput.value;
        const totalMaxComboVal = totalMaxComboInput.value;
        if (totalGaugeVal !== '' || totalScoreVal !== '' || totalMaxComboVal !== '') {
            hasAnyInput = true;
        }
        const totalGauge = parseInt(totalGaugeVal, 10) || 0;
        const totalScore = parseInt(totalScoreVal, 10) || 0;
        const totalMaxCombo = parseInt(totalMaxComboVal, 10) || 0;

        // 2. 合計値の計算とUI更新
        const total = {
            good: results.reduce((sum, r) => sum + r.good, 0),
            ok: results.reduce((sum, r) => sum + r.ok, 0),
            bad: results.reduce((sum, r) => sum + r.bad, 0),
            roll: results.reduce((sum, r) => sum + r.roll, 0),
            hit: results.reduce((sum, r) => sum + r.hit, 0),
            gauge: totalGauge,
            score: totalScore,
            maxCombo: totalMaxCombo
        };

        totalGoodEl.textContent = total.good;
        totalOkEl.textContent = total.ok;
        totalBadEl.textContent = total.bad;
        totalRollEl.textContent = total.roll;
        totalHitEl.textContent = total.hit;

        // 3. コンボ数不一致エラーチェック
        let comboError = false;
        let comboErrorMessageText = '';

        for (let i = 1; i <= 3; i++) {
            const comboInputVal = document.getElementById(`song${i}-combo`).value;
            if (comboInputVal === '') continue; // 最大コンボ数が未設定なら無視

            const comboVal = parseInt(comboInputVal);
            const goodStr = document.getElementById(`result${i}-good`).value;
            const okStr = document.getElementById(`result${i}-ok`).value;
            const badStr = document.getElementById(`result${i}-bad`).value;

            // 未入力の途中はチェックから外すため、3つとも入力された時のみ合計チェックを行う。
            // ただし、入力途中でもすでに合計がコンボ数を超えていればその場でエラー
            const good = parseInt(goodStr) || 0;
            const ok = parseInt(okStr) || 0;
            const bad = parseInt(badStr) || 0;
            const sum = good + ok + bad;

            const isAllFilled = (goodStr !== '' && okStr !== '' && badStr !== '');
            if ((isAllFilled && sum !== comboVal) || (sum > comboVal)) {
                comboError = true;
                comboErrorMessageText = `${i}曲目のコンボ数が一致しません（最大コンボ数: ${comboVal}, 良・可・不可の合計: ${sum}）`;
                break;
            }
        }

        if (comboError) {
            // エラー表示
            lastJudgmentSnapshot = null;
            saveRecordBtn.disabled = true;
            comboErrorMessage.textContent = comboErrorMessageText;
            comboErrorAlert.classList.remove('hidden');
            setJudgmentBanner('fail-pass', '入力エラー', 'fa-circle-exclamation');
            conditionsStatusList.innerHTML = '<li class="condition-status-item"><span class="condition-status-text" style="color: var(--status-red-fg)">実績のコンボ数エラーのため判定を中断しています。実績の数値を確認してください。</span></li>';
            return;
        } else {
            // エラー非表示
            comboErrorAlert.classList.add('hidden');
        }

        // 入力が何もない場合は「未入力」とする
        if (!hasAnyInput) {
            lastJudgmentSnapshot = null;
            saveRecordBtn.disabled = true;
            setJudgmentBanner('uncalculated', '未入力', 'fa-circle-question');
            conditionsStatusList.innerHTML = '<li class="condition-status-item"><span class="condition-status-text" style="color: var(--text-secondary)">実績を入力するとここに判定の詳細が表示されます。</span></li>';
            return;
        }

        // 4. 設定された判定条件の読み込み
        const criteriaRows = criteriaList.querySelectorAll('.criterion-row');
        const criteria = Array.from(criteriaRows).map(row => {
            const type = row.querySelector('.crit-type').value;
            const isTotalOnly = TOTAL_ONLY_TYPES.has(type);
            return {
                target: isTotalOnly ? 'total' : row.querySelector('.crit-target').value,
                type,
                operator: row.querySelector('.crit-operator').value,
                normal: parseInt(row.querySelector('.crit-val-normal').value, 10),
                gold: parseInt(row.querySelector('.crit-val-gold').value, 10)
            };
        });

        // 5. 合格判定
        let status = 'gold-pass';
        const report = [];
        const criteriaSnapshots = [];

        criteria.forEach(crit => {
            const hasNormal = !isNaN(crit.normal);
            const hasGold = !isNaN(crit.gold);
            if (!hasNormal && !hasGold) return;

            const isTotalOnly = TOTAL_ONLY_TYPES.has(crit.type);
            const unit = unitMap[crit.type] || '';
            const critKey = `${crit.target}_${crit.type}_${crit.operator}`;

            // 実績値の抽出
            let actualValue;
            let displayActual;

            if (isTotalOnly || crit.target === 'total') {
                actualValue = total[crit.type];
                displayActual = `${actualValue}${unit}`;
            } else if (crit.target === 'each') {
                actualValue = results.map(r => r[crit.type]);
                displayActual = actualValue.map(v => `${v}${unit}`).join(' / ');
            } else {
                const idx = parseInt(crit.target.replace('song', ''), 10) - 1;
                actualValue = results[idx][crit.type];
                displayActual = `${actualValue}${unit}`;
            }

            // 比較関数
            const check = (val, targetVal, op) => {
                if (op === 'ge') return val >= targetVal;
                if (op === 'le') return val <= targetVal;
                if (op === 'lt') return val < targetVal;
                return false;
            };

            // 条件チェック
            let normalClear = true;
            let goldClear = true;

            if (!isTotalOnly && crit.target === 'each') {
                if (hasNormal) normalClear = actualValue.every(v => check(v, crit.normal, crit.operator));
                if (hasGold) goldClear = actualValue.every(v => check(v, crit.gold, crit.operator));
            } else {
                if (hasNormal) normalClear = check(actualValue, crit.normal, crit.operator);
                if (hasGold) goldClear = check(actualValue, crit.gold, crit.operator);
            }

            // 過去ベスト成績のテキスト化
            const bestVal = savedRecord.bestCriteria[critKey];
            let bestText = '';
            if (bestVal !== undefined && bestVal !== null) {
                if (Array.isArray(bestVal)) {
                    bestText = bestVal.map(v => `${v}${unit}`).join(' / ');
                } else {
                    bestText = `${bestVal}${unit}`;
                }
            }

            // レポート用テキスト構築
            const targetText = isTotalOnly ? 'トータル' : targetMap[crit.target];
            const typeText = typeMap[crit.type];
            const opText = opMap[crit.operator];

            let conditionDesc = `[${targetText}] ${typeText} が `;
            if (hasNormal && hasGold) {
                conditionDesc += `通常:${crit.normal}${unit}${opText} / 金:${crit.gold}${unit}${opText}`;
            } else if (hasNormal) {
                conditionDesc += `通常:${crit.normal}${unit}${opText}`;
            } else {
                conditionDesc += `金:${crit.gold}${unit}${opText}`;
            }
            conditionDesc += ` (実績: ${displayActual})`;

            let resultStatus = 'gold-ok';
            if (!goldClear) {
                resultStatus = normalClear ? 'ok' : 'ng';
            }

            criteriaSnapshots.push({
                key: critKey,
                value: actualValue,
                operator: crit.operator
            });

            report.push({
                desc: conditionDesc,
                bestText,
                status: resultStatus,
                normalClear,
                goldClear
            });

            if (!normalClear) {
                status = 'fail-pass';
            } else if (!goldClear && status !== 'fail-pass') {
                status = 'normal-pass';
            }
        });

        if (report.length === 0) {
            lastJudgmentSnapshot = null;
            saveRecordBtn.disabled = true;
            setJudgmentBanner('uncalculated', '条件未設定', 'fa-circle-question');
            conditionsStatusList.innerHTML = '<li class="condition-status-item"><span class="condition-status-text" style="color: var(--text-secondary)">設定された有効な合格条件がありません。</span></li>';
            return;
        }

        // 枠種別と優先順位ランクの算出（合格時のみ枠付与、3曲すべてに判定入力がある場合のみフルコンボ以上を判定）
        const frameType = getFrameType(total, allSongsHaveJudgement);
        const rank = getResultRank(status, frameType);

        lastJudgmentSnapshot = {
            canSave: true,
            status,
            frameType,
            rank,
            criteriaSnapshots
        };
        saveRecordBtn.disabled = false;

        // 6. 判定結果のUI反映
        updateResultUI(status, frameType, rank, report);
    }

    // 枠種別の判定（ドンダフルコンボ=虹枠 / フルコンボ=金枠 / クリア=銀枠）
    function getFrameType(total, allSongsHaveJudgement) {
        if (!allSongsHaveJudgement) {
            return 'clear';
        }
        if (total.bad === 0 && total.ok === 0 && total.good > 0) {
            return 'dondaful';
        }
        if (total.bad === 0 && (total.good + total.ok) > 0) {
            return 'fullcombo';
        }
        return 'clear';
    }

    // 優先順位ランク (0:不合格, 1:銀赤, 2:金赤, 3:虹赤, 4:銀金, 5:金金, 6:虹金)
    function getResultRank(status, frameType) {
        if (status !== 'normal-pass' && status !== 'gold-pass') return 0;
        const frameOffset = frameType === 'dondaful' ? 3 : frameType === 'fullcombo' ? 2 : 1;
        return status === 'gold-pass' ? 3 + frameOffset : frameOffset;
    }

    // 判定結果表示バナーの更新
    function setJudgmentBanner(className, text, iconName, options = {}) {
        const frameClass = options.frameClass ? ` ${options.frameClass}` : '';
        judgmentBanner.className = `judgment-display ${className}${frameClass}`;
        judgmentBanner.querySelector('.status-icon').innerHTML = `<i class="fa-solid ${iconName}" aria-hidden="true"></i>`;
        judgmentBanner.querySelector('.status-text').textContent = text;

        if (options.frameBadge) {
            judgmentFrameBadge.textContent = options.frameBadge;
            judgmentFrameBadge.className = `judgment-frame-badge ${options.frameClass || ''}`;
        } else {
            judgmentFrameBadge.textContent = '';
            judgmentFrameBadge.className = 'judgment-frame-badge hidden';
        }

        if (options.subtext) {
            judgmentSubtext.textContent = options.subtext;
            judgmentSubtext.className = `status-subtext ${options.frameClass || ''}`;
        } else {
            judgmentSubtext.textContent = '';
            judgmentSubtext.className = 'status-subtext hidden';
        }
    }

    // 判定結果UI全体の更新（ニジイロVer.表示仕様）
    function updateResultUI(status, frameType, rank, report) {
        const frameInfo = FRAME_INFO[frameType];
        const rankMeta = RANK_META[rank];

        if (status === 'gold-pass') {
            setJudgmentBanner('gold-pass', '[ 合 格 ]', 'fa-medal', {
                frameClass: frameInfo.className,
                frameBadge: rankMeta ? rankMeta.label : '金合格',
                subtext: frameInfo.subtext
            });
        } else if (status === 'normal-pass') {
            setJudgmentBanner('normal-pass', '[ 合 格 ]', 'fa-circle-check', {
                frameClass: frameInfo.className,
                frameBadge: rankMeta ? rankMeta.label : '赤合格',
                subtext: frameInfo.subtext
            });
        } else {
            setJudgmentBanner('fail-pass', '[ 不 合 格 ]', 'fa-circle-xmark');
        }

        conditionsStatusList.innerHTML = '';

        if (report.length === 0) {
            conditionsStatusList.innerHTML = '<li class="condition-status-item"><span class="condition-status-text" style="color: var(--text-secondary)">設定された有効な合格条件がありません。</span></li>';
            return;
        }

        report.forEach(item => {
            const li = document.createElement('li');
            li.className = 'condition-status-item';

            let badgeHtml = '';
            if (item.status === 'gold-ok') {
                badgeHtml = '<span class="badge-clear gold-ok"><i class="fa-solid fa-medal" aria-hidden="true"></i> 金条件クリア</span>';
            } else if (item.status === 'ok') {
                badgeHtml = '<span class="badge-clear ok"><i class="fa-solid fa-check" aria-hidden="true"></i> 通常クリア</span>';
            } else {
                badgeHtml = '<span class="badge-clear ng"><i class="fa-solid fa-xmark" aria-hidden="true"></i> 未達成</span>';
            }

            const textWrap = document.createElement('div');
            textWrap.className = 'condition-status-main';

            const textSpan = document.createElement('span');
            textSpan.className = 'condition-status-text';
            textSpan.textContent = item.desc;
            textWrap.appendChild(textSpan);

            if (item.bestText) {
                const bestSpan = document.createElement('span');
                bestSpan.className = 'condition-best-text';
                bestSpan.textContent = `過去ベスト: ${item.bestText}`;
                textWrap.appendChild(bestSpan);
            }

            const resultDiv = document.createElement('div');
            resultDiv.className = 'condition-status-result';
            resultDiv.innerHTML = badgeHtml;

            li.appendChild(textWrap);
            li.appendChild(resultDiv);
            conditionsStatusList.appendChild(li);
        });
    }
});
