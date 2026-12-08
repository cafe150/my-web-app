/**
 * Jewel Drop Timer
 * - 1回4列組キャリア (Four-Slot Carrier)
 * - キューブの有無 (ランダム欠け)
 * - 3パターン限定:
 *     A: 右から4連組進入 → 先頭が箱中心で静止 → 中心で垂直落下 ＆ 次のキューブへ左スライド → 左へ退出
 *     B: 左から4連組進入 → 先頭が箱中心で静止 → 中心で垂直落下 ＆ 次のキューブへ右スライド → 右へ退出
 *     C: 左右から2スロットずつ来て中央合流（合計4列組）→ ぎゅっと固まり移動なしで順次落下 → 2・2で左右別れ退出 (低確率)
 * - タイマー設定時間に連動して進捗・ジュエル数を同期
 * - フラット液面ゲージ & 淡色から濃色への変化
 */

// ==========================================================================
// 1. サウンドシステム (Web Audio API)
// ==========================================================================
class SoundSystem {
  constructor() {
    this.ctx = null;
    this.enabled = true;
  }

  init() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
  }

  playDrop() {
    if (!this.enabled || !this.ctx) return;
    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      const baseFreq = 480 + (Math.random() * 80 - 40);
      osc.type = 'sine';
      osc.frequency.setValueAtTime(baseFreq * 1.35, now);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.8, now + 0.11);

      gain.gain.setValueAtTime(0.3, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);

      osc.connect(gain);
      gain.connect(this.ctx.destination);

      osc.start(now);
      osc.stop(now + 0.14);
    } catch (e) {
      console.warn(e);
    }
  }

  playClick() {
    if (!this.enabled || !this.ctx) return;
    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(1600, now);
      osc.frequency.exponentialRampToValueAtTime(900, now + 0.035);

      gain.gain.setValueAtTime(0.1, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.04);

      osc.connect(gain);
      gain.connect(this.ctx.destination);

      osc.start(now);
      osc.stop(now + 0.045);
    } catch (e) {
      console.warn(e);
    }
  }

  playComplete() {
    if (!this.enabled || !this.ctx) return;
    try {
      const notes = [523.25, 659.25, 783.99, 1046.50];
      notes.forEach((freq, idx) => {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        const startTime = this.ctx.currentTime + idx * 0.11;

        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, startTime);

        gain.gain.setValueAtTime(0.25, startTime);
        gain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.35);

        osc.connect(gain);
        gain.connect(this.ctx.destination);

        osc.start(startTime);
        osc.stop(startTime + 0.38);
      });
    } catch (e) {
      console.warn(e);
    }
  }
}

// ==========================================================================
// 2. メインタイマーアプリ
// ==========================================================================
class JewelDropTimer {
  constructor() {
    this.appScreen = document.getElementById('appScreen');
    this.jewelsLayer = document.getElementById('jewelsLayer');
    this.timerBox = document.getElementById('timerBox');
    this.liquidFill = document.getElementById('liquidFill');
    this.progressBarFill = document.getElementById('progressBarFill');
    this.remainingBlocksEl = document.getElementById('remainingBlocks');
    this.totalBlocksEl = document.getElementById('totalBlocks');
    this.percentageDisplay = document.getElementById('percentageDisplay');
    this.completeBanner = document.getElementById('completeBanner');
    this.completeDesc = this.completeBanner.querySelector('.complete-desc');
    this.hudText = document.getElementById('hudText');
    this.hudTimer = document.getElementById('hudTimer');

    // UIボタン（タイマー・一時停止・停止・PiP・音声）
    this.soundToggleBtn = document.getElementById('soundToggleBtn');
    this.soundIcon = document.getElementById('soundIcon');
    this.soundLabel = document.getElementById('soundLabel');
    this.timerBtn = document.getElementById('timerBtn');
    this.timerBtnLabel = document.getElementById('timerBtnLabel');
    this.pauseBtn = document.getElementById('pauseBtn');
    this.pauseIcon = document.getElementById('pauseIcon');
    this.pauseLabel = document.getElementById('pauseLabel');
    this.stopBtn = document.getElementById('stopBtn');
    this.pipBtn = document.getElementById('pipBtn');
    this.pipIcon = document.getElementById('pipIcon');
    this.pipLabel = document.getElementById('pipLabel');
    this.restartBtn = document.getElementById('restartBtn');

    // タイマー設定モーダルUI
    this.timerModal = document.getElementById('timerModal');
    this.timerMinutesInput = document.getElementById('timerMinutesInput');
    this.timerSecondsInput = document.getElementById('timerSecondsInput');
    this.timerPresetBtns = document.querySelectorAll('.preset-btn');
    this.timerError = document.getElementById('timerError');
    this.timerStartBtn = document.getElementById('timerStartBtn');
    this.timerDisableBtn = document.getElementById('timerDisableBtn');
    this.timerCloseBtn = document.getElementById('timerCloseBtn');

    this.sound = new SoundSystem();

    this.blocksPerSecond = 16;
    this.totalBlocks = 0;
    this.remainingBlocks = 0;
    this.progress = 0;
    this.isPaused = false;
    this.isCompleted = false;

    // タイマー状態
    this.isTimerMode = false;
    this.timerDurationMs = 0;
    this.timerElapsedMs = 0;
    this.lastFrameTime = null;
    this.cycleToken = 0;

    // PiP状態
    this.pipWindow = null;
    this.pipPlaceholder = null;
    this.pipCanvas = null;
    this.pipCtx = null;
    this.pipVideo = null;
    this.isVideoPipActive = false;

    this.speedMode = 1.0;
    this.speedLevels = [
      { mode: 0.65, label: '速度: ゆっくり' },
      { mode: 1.0,  label: '速度: 普通' },
      { mode: 1.6,  label: '速度: はやい' }
    ];
    this.currentSpeedIdx = 1;

    this.pastelColors = [
      'jewel-cyan',
      'jewel-pink',
      'jewel-purple',
      'jewel-orange',
      'jewel-mint',
      'jewel-yellow',
      'jewel-magenta',
      'jewel-blue'
    ];

    this.activeCarriers = [];
    this.fallingCubes = [];
    this.isBusy = false;

    this.init();
  }

  init() {
    this.setupEvents();
    this.updateHUD();
    this.updateLiquidColor(0);
    this.updateTimerUI();

    // タイマー開始まではアニメーションを動かさず待機
    requestAnimationFrame((now) => this.loop(now));
  }

  setupEvents() {
    const unlockAudio = () => {
      this.sound.init();
      window.removeEventListener('click', unlockAudio);
      window.removeEventListener('touchstart', unlockAudio);
    };
    window.addEventListener('click', unlockAudio);
    window.addEventListener('touchstart', unlockAudio);

    this.soundToggleBtn.addEventListener('click', () => {
      this.sound.init();
      this.sound.enabled = !this.sound.enabled;
      this.soundIcon.textContent = this.sound.enabled ? '🔊' : '🔇';
      this.soundLabel.textContent = this.sound.enabled ? 'サウンド ON' : 'サウンド OFF';
    });

    this.timerBtn.addEventListener('click', () => this.openTimerModal());
    this.pauseBtn.addEventListener('click', () => {
      if (!this.isTimerMode || this.isCompleted) return;
      this.isPaused = !this.isPaused;
      this.updateTimerUI();
    });
    this.stopBtn.addEventListener('click', () => this.stopTimer());
    this.pipBtn.addEventListener('click', () => this.togglePiP());

    this.timerCloseBtn.addEventListener('click', () => this.closeTimerModal());
    this.timerModal.addEventListener('click', (e) => {
      if (e.target === this.timerModal) this.closeTimerModal();
    });

    this.timerPresetBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        const totalSec = Number(btn.dataset.seconds) || 0;
        this.timerMinutesInput.value = Math.floor(totalSec / 60);
        this.timerSecondsInput.value = totalSec % 60;
        this.timerError.hidden = true;
      });
    });

    this.timerStartBtn.addEventListener('click', () => this.applyTimerSettings());
    this.timerDisableBtn.addEventListener('click', () => {
      this.closeTimerModal();
      this.stopTimer();
    });

    [this.timerMinutesInput, this.timerSecondsInput].forEach((input) => {
      input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') this.applyTimerSettings();
      });
    });

    this.restartBtn.addEventListener('click', () => {
      this.completeBanner.classList.remove('show');
      this.stopTimer();
    });
  }

  openTimerModal() {
    this.timerError.hidden = true;
    this.timerDisableBtn.hidden = !this.isTimerMode;
    if (this.isTimerMode && this.timerDurationMs > 0) {
      const totalSec = Math.round(this.timerDurationMs / 1000);
      this.timerMinutesInput.value = Math.floor(totalSec / 60);
      this.timerSecondsInput.value = totalSec % 60;
    }
    this.timerModal.classList.add('show');
    this.timerModal.setAttribute('aria-hidden', 'false');
    this.timerMinutesInput.focus();
  }

  closeTimerModal() {
    this.timerModal.classList.remove('show');
    this.timerModal.setAttribute('aria-hidden', 'true');
  }

  applyTimerSettings() {
    const minutes = Math.floor(Number(this.timerMinutesInput.value));
    const seconds = Math.floor(Number(this.timerSecondsInput.value));

    if (
      !Number.isFinite(minutes) ||
      !Number.isFinite(seconds) ||
      minutes < 0 ||
      seconds < 0 ||
      minutes > 999 ||
      seconds > 59
    ) {
      this.timerError.textContent = '正しい時間（分: 0〜999、秒: 0〜59）を入力してください';
      this.timerError.hidden = false;
      return;
    }

    const totalSec = minutes * 60 + seconds;
    if (totalSec < 1) {
      this.timerError.textContent = '1秒以上の時間を設定してください';
      this.timerError.hidden = false;
      return;
    }

    this.sound.init();
    this.isTimerMode = true;
    this.timerDurationMs = totalSec * 1000;
    this.timerElapsedMs = 0;
    this.closeTimerModal();
    this.reset();
  }

  formatTime(ms) {
    const totalSec = Math.max(0, Math.ceil(ms / 1000));
    const hours = Math.floor(totalSec / 3600);
    const minutes = Math.floor((totalSec % 3600) / 60);
    const seconds = totalSec % 60;
    const pad = (n) => String(n).padStart(2, '0');
    return hours > 0
      ? `${hours}:${pad(minutes)}:${pad(seconds)}`
      : `${pad(minutes)}:${pad(seconds)}`;
  }

  stopTimer() {
    this.isTimerMode = false;
    this.timerDurationMs = 0;
    this.timerElapsedMs = 0;
    this.reset();
  }

  updateTimerUI() {
    if (this.isTimerMode) {
      const remainingMs = Math.max(0, this.timerDurationMs - this.timerElapsedMs);
      this.hudText.textContent = this.isCompleted
        ? 'タイムアップ！'
        : (this.isPaused ? '一時停止中...' : 'カウント中...');
      this.hudTimer.textContent = `⏱️ ${this.formatTime(remainingMs)}`;
      this.hudTimer.hidden = false;

      // タイマー動作中はタイマーボタンの代わりに「一時停止」「停止」を表示
      const isRunning = !this.isCompleted;
      this.timerBtn.hidden = isRunning;
      this.pauseBtn.hidden = !isRunning;
      this.stopBtn.hidden = !isRunning;
      this.pauseIcon.textContent = this.isPaused ? '▶️' : '⏸️';
      this.pauseLabel.textContent = this.isPaused ? '再開' : '一時停止';
      this.timerBtn.classList.toggle('active', isRunning);
    } else {
      this.hudText.textContent = 'タイマー待機中...';
      this.hudTimer.hidden = true;
      this.timerBtn.hidden = false;
      this.pauseBtn.hidden = true;
      this.stopBtn.hidden = true;
      this.timerBtn.classList.remove('active');
      this.timerBtnLabel.textContent = 'タイマー';
    }
  }

  // ==========================================================================
  // 2.5. Picture-in-Picture (PiP) 小窓表示
  // ==========================================================================

  getScreenWidth() {
    return (this.appScreen && this.appScreen.clientWidth) || window.innerWidth;
  }

  updatePipButtonUI() {
    const active = Boolean(this.pipWindow || this.isVideoPipActive);
    this.pipBtn.classList.toggle('active', active);
    this.pipIcon.textContent = active ? '↩️' : '🪟';
    this.pipLabel.textContent = active ? '戻す' : 'PiP';
  }

  async togglePiP() {
    if (this.pipWindow) {
      this.pipWindow.close();
      return;
    }
    if (document.pictureInPictureElement) {
      try {
        await document.exitPictureInPicture();
      } catch (e) {
        console.warn(e);
      }
      return;
    }

    if ('documentPictureInPicture' in window) {
      try {
        await this.openDocumentPiP();
        return;
      } catch (e) {
        console.warn('Document PiP failed, falling back to Video PiP:', e);
      }
    }

    if (document.pictureInPictureEnabled) {
      await this.openVideoPiP();
    } else {
      alert('お使いのブラウザは Picture-in-Picture (PiP) に対応していません。');
    }
  }

  async openDocumentPiP() {
    const pipWin = await window.documentPictureInPicture.requestWindow({
      width: 320,
      height: 340
    });

    // スタイルシートを小窓へ複製
    document.querySelectorAll('link[rel="stylesheet"]').forEach((link) => {
      const cloned = pipWin.document.createElement('link');
      cloned.rel = 'stylesheet';
      cloned.href = new URL(link.getAttribute('href'), window.location.href).href;
      pipWin.document.head.appendChild(cloned);
    });
    pipWin.document.title = 'Jewel Drop Timer (PiP)';

    // 元ウィンドウに案内プレースホルダーを表示
    const placeholder = document.createElement('div');
    placeholder.className = 'pip-placeholder';
    const msg = document.createElement('div');
    msg.textContent = '小窓 (PiP) で表示中...';
    const returnBtn = document.createElement('button');
    returnBtn.type = 'button';
    returnBtn.className = 'pip-return-btn';
    returnBtn.textContent = '元の画面に戻す';
    returnBtn.addEventListener('click', () => pipWin.close());
    placeholder.append(msg, returnBtn);

    this.appScreen.classList.add('pip-mode');
    pipWin.document.body.append(this.appScreen);
    document.body.prepend(placeholder);

    this.pipWindow = pipWin;
    this.pipPlaceholder = placeholder;
    this.updatePipButtonUI();

    pipWin.addEventListener('pagehide', () => this.closeDocumentPiP(), { once: true });
  }

  closeDocumentPiP() {
    if (!this.pipWindow) return;
    this.appScreen.classList.remove('pip-mode');
    if (this.pipPlaceholder) {
      this.pipPlaceholder.remove();
      this.pipPlaceholder = null;
    }
    document.body.prepend(this.appScreen);
    this.pipWindow = null;
    this.updatePipButtonUI();
  }

  async openVideoPiP() {
    try {
      if (!this.pipCanvas) {
        this.pipCanvas = document.createElement('canvas');
        this.pipCanvas.width = 360;
        this.pipCanvas.height = 360;
        this.pipCtx = this.pipCanvas.getContext('2d');
      }
      if (!this.pipVideo) {
        const video = document.createElement('video');
        video.muted = true;
        video.playsInline = true;
        video.style.position = 'fixed';
        video.style.width = '1px';
        video.style.height = '1px';
        video.style.opacity = '0';
        video.style.pointerEvents = 'none';
        video.srcObject = this.pipCanvas.captureStream(30);
        video.addEventListener('leavepictureinpicture', () => {
          this.isVideoPipActive = false;
          this.updatePipButtonUI();
        });
        document.body.appendChild(video);
        this.pipVideo = video;
      }

      this.renderPipCanvas();
      await this.pipVideo.play();
      await this.pipVideo.requestPictureInPicture();
      this.isVideoPipActive = true;
      this.updatePipButtonUI();
    } catch (e) {
      console.warn('Video PiP failed:', e);
    }
  }

  renderPipCanvas() {
    if (!this.pipCtx || !this.pipCanvas) return;
    const ctx = this.pipCtx;
    const w = this.pipCanvas.width;
    const h = this.pipCanvas.height;

    // 背景オレンジグラデーション
    const bg = ctx.createRadialGradient(w / 2, h * 0.35, 20, w / 2, h / 2, w * 0.75);
    bg.addColorStop(0, '#ffca66');
    bg.addColorStop(0.7, '#f79d20');
    bg.addColorStop(1, '#ee7d06');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // 上部HUDカード
    ctx.fillStyle = 'rgba(255, 248, 235, 0.92)';
    this.drawRoundRect(ctx, 20, 18, w - 40, 72, 16);
    ctx.fill();

    const remainingMs = Math.max(0, this.timerDurationMs - this.timerElapsedMs);
    const timeLabel = this.isTimerMode ? this.formatTime(remainingMs) : '--:--';
    const percent = this.isTimerMode
      ? (this.progress >= 1 ? 100 : Math.min(99, Math.floor(this.progress * 100)))
      : 0;

    ctx.fillStyle = '#7a3e00';
    ctx.font = 'bold 20px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(this.hudText.textContent, 34, 48);

    ctx.fillStyle = '#c84b00';
    ctx.font = 'bold 24px sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(timeLabel, w - 34, 49);

    // プログレスバー
    ctx.fillStyle = '#f0deb8';
    this.drawRoundRect(ctx, 34, 62, w - 68, 14, 7);
    ctx.fill();
    if (this.progress > 0) {
      const barGrad = ctx.createLinearGradient(34, 0, w - 34, 0);
      barGrad.addColorStop(0, '#ffca3a');
      barGrad.addColorStop(1, '#e63946');
      ctx.fillStyle = barGrad;
      this.drawRoundRect(ctx, 34, 62, Math.max(12, (w - 68) * this.progress), 14, 7);
      ctx.fill();
    }

    // 中央タイマーボックス
    const boxSize = 156;
    const boxX = (w - boxSize) / 2;
    const boxY = 136;

    ctx.save();
    this.drawRoundRect(ctx, boxX, boxY, boxSize, boxSize, 32);
    ctx.clip();

    // 箱背面（鮮やかな明方向オレンジ）
    const boxBg = ctx.createRadialGradient(w / 2, boxY + 46, 10, w / 2, boxY + boxSize / 2, boxSize);
    boxBg.addColorStop(0, '#ff9500');
    boxBg.addColorStop(0.6, '#ff6a00');
    boxBg.addColorStop(1, '#f05500');
    ctx.fillStyle = boxBg;
    ctx.fillRect(boxX, boxY, boxSize, boxSize);

    // 液面ゲージ
    const fillH = boxSize * Math.min(1, Math.max(0, this.progress));
    if (fillH > 0) {
      const liqGrad = ctx.createLinearGradient(0, boxY + boxSize, 0, boxY + boxSize - fillH);
      liqGrad.addColorStop(0, '#ff9234');
      liqGrad.addColorStop(1, '#ffeaa7');
      ctx.fillStyle = liqGrad;
      ctx.fillRect(boxX, boxY + boxSize - fillH, boxSize, fillH);
    }
    ctx.restore();

    // 中央の白枠＋パーセント表示
    const frameSize = 92;
    const frameX = (w - frameSize) / 2;
    const frameY = boxY + (boxSize - frameSize) / 2;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.95)';
    this.drawRoundRect(ctx, frameX, frameY, frameSize, frameSize, 18);
    ctx.fill();

    ctx.fillStyle = '#ff6f00';
    ctx.font = 'bold 30px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`${percent}%`, w / 2, frameY + 56);

    // 下部ジュエル残数
    ctx.fillStyle = '#5c3800';
    ctx.font = 'bold 18px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`残りジュエル: ${this.remainingBlocks} / ${this.totalBlocks}`, w / 2, h - 24);
  }

  drawRoundRect(ctx, x, y, w, h, r) {
    const radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + w, y, x + w, y + h, radius);
    ctx.arcTo(x + w, y + h, x, y + h, radius);
    ctx.arcTo(x, y + h, x, y, radius);
    ctx.arcTo(x, y, x + w, y, radius);
    ctx.closePath();
  }

  reset() {
    this.cycleToken++;
    this.activeCarriers.forEach(c => c.element.remove());
    this.fallingCubes.forEach(f => f.element.remove());
    this.activeCarriers = [];
    this.fallingCubes = [];
    this.isBusy = false;

    this.totalBlocks = this.isTimerMode
      ? Math.max(this.blocksPerSecond, Math.round((this.timerDurationMs / 1000) * this.blocksPerSecond))
      : 0;
    this.remainingBlocks = this.totalBlocks;
    this.progress = 0;
    this.isCompleted = false;
    this.isPaused = false;
    this.completeBanner.classList.remove('show');

    this.timerElapsedMs = 0;
    this.lastFrameTime = null;

    this.liquidFill.style.height = '0%';
    this.progressBarFill.style.width = '0%';
    this.updateLiquidColor(0);
    this.updateHUD();
    this.updateTimerUI();

    if (this.isTimerMode) {
      const token = this.cycleToken;
      setTimeout(() => {
        if (token === this.cycleToken) this.nextCycle();
      }, 300);
    }
  }

  // ==========================================================================
  // 3. キャリア生成 (スロット数可変対応: 4連組 または 2連組)
  // ==========================================================================

  createCarrier(startX, slotCount = 4, hasCubesConfig = null) {
    const carrierEl = document.createElement('div');
    carrierEl.className = 'four-carrier';
    const carrierWidth = slotCount * 38;
    carrierEl.style.width = `${carrierWidth}px`;

    const slots = [];
    let config = hasCubesConfig;
    if (!config) {
      config = [];
      for (let i = 0; i < slotCount; i++) {
        config.push(Math.random() < 0.8);
      }
      if (!config.some(v => v)) {
        config[Math.floor(Math.random() * slotCount)] = true;
      }
    }

    for (let i = 0; i < slotCount; i++) {
      const slotEl = document.createElement('div');
      slotEl.className = 'carrier-slot';

      const beadEl = document.createElement('div');
      beadEl.className = 'jewel-bead';

      const chainEl = document.createElement('div');
      chainEl.className = 'jewel-chain';

      slotEl.appendChild(beadEl);
      slotEl.appendChild(chainEl);

      let cubeEl = null;
      let colorClass = null;
      if (config[i]) {
        colorClass = this.pastelColors[Math.floor(Math.random() * this.pastelColors.length)];
        cubeEl = document.createElement('div');
        cubeEl.className = `jewel-cube ${colorClass}`;
        slotEl.appendChild(cubeEl);
      }

      carrierEl.appendChild(slotEl);

      slots.push({
        index: i,
        slotEl: slotEl,
        cubeEl: cubeEl,
        colorClass: colorClass,
        hasCube: !!cubeEl,
        localCenterX: i * 38 + 19
      });
    }

    this.jewelsLayer.appendChild(carrierEl);
    carrierEl.style.transform = `translate3d(${startX}px, 0, 0)`;

    return {
      element: carrierEl,
      slots: slots,
      x: startX,
      width: carrierWidth
    };
  }

  // ==========================================================================
  // 4. 3パターン限定シーケンサー
  // ==========================================================================

  nextCycle() {
    if (!this.isTimerMode || this.isCompleted || this.isPaused || this.isBusy) return;
    this.isBusy = true;

    // パターンの選定（A: 約42.5%, B: 約42.5%, C: 約15% 低確率）
    const rand = Math.random();
    let pattern;
    if (rand < 0.425) {
      pattern = 'A';
    } else if (rand < 0.85) {
      pattern = 'B';
    } else {
      pattern = 'C';
    }

    if (pattern === 'A') {
      this.runPatternA();
    } else if (pattern === 'B') {
      this.runPatternB();
    } else {
      this.runPatternC();
    }
  }

  // --------------------------------------------------------------------------
  // パターンA: 4連組が右から進入 → 全4スロットを中心に合わせて順次実行 → 左へ退出
  // --------------------------------------------------------------------------
  runPatternA() {
    const screenW = this.getScreenWidth();
    const centerX = screenW / 2;
    const carrierW = 152;
    const startX = screenW + 60;
    const exitTargetX = -carrierW - 60;

    const carrier = this.createCarrier(startX, 4);
    this.activeCarriers.push(carrier);

    // 全4スロットを左から順（インデックス 0, 1, 2, 3）に必ず実行
    const allSlots = carrier.slots;
    const firstSlot = allSlots[0];
    const initialTargetX = centerX - firstSlot.localCenterX;

    this.animateMove(carrier, startX, initialTargetX, 320 / this.speedMode, 'easeOut', () => {
      this.sound.playClick();

      this.runDropAndSlideSequence(allSlots, carrier, 'left', () => {
        setTimeout(() => {
          this.animateMove(carrier, carrier.x, exitTargetX, 260 / this.speedMode, 'easeIn', () => {
            carrier.element.remove();
            this.activeCarriers = this.activeCarriers.filter(c => c !== carrier);
            this.onCycleEnd();
          });
        }, 40 / this.speedMode);
      });
    });
  }

  // --------------------------------------------------------------------------
  // パターンB: 4連組が左から進入 → 全4スロットを中心に合わせて順次実行 → 右へ退出
  // --------------------------------------------------------------------------
  runPatternB() {
    const screenW = this.getScreenWidth();
    const centerX = screenW / 2;
    const carrierW = 152;
    const startX = -carrierW - 60;
    const exitTargetX = screenW + 60;

    const carrier = this.createCarrier(startX, 4);
    this.activeCarriers.push(carrier);

    // 全4スロットを右から順（インデックス 3, 2, 1, 0）に必ず実行
    const allSlots = [...carrier.slots].reverse();
    const firstSlot = allSlots[0];
    const initialTargetX = centerX - firstSlot.localCenterX;

    this.animateMove(carrier, startX, initialTargetX, 320 / this.speedMode, 'easeOut', () => {
      this.sound.playClick();

      this.runDropAndSlideSequence(allSlots, carrier, 'right', () => {
        setTimeout(() => {
          this.animateMove(carrier, carrier.x, exitTargetX, 260 / this.speedMode, 'easeIn', () => {
            carrier.element.remove();
            this.activeCarriers = this.activeCarriers.filter(c => c !== carrier);
            this.onCycleEnd();
          });
        }, 40 / this.speedMode);
      });
    });
  }

  // パターンA / B 共通：全4スロットの中心垂直落下 ＆ 高速ステップスライド移動
  runDropAndSlideSequence(allSlots, carrier, slideDirection, onComplete) {
    let idx = 0;
    const centerX = this.getScreenWidth() / 2;

    const dropStep = () => {
      if (idx >= allSlots.length) {
        if (onComplete) onComplete();
        return;
      }
      if (this.isPaused) {
        setTimeout(dropStep, 80);
        return;
      }

      const currentSlot = allSlots[idx];

      const advanceToNext = () => {
        idx++;
        if (idx < allSlots.length) {
          const nextSlot = allSlots[idx];
          const nextTargetX = centerX - nextSlot.localCenterX;

          // キューブ落下（または空振り）直後に高速スライド移動 (約75ms)
          setTimeout(() => {
            this.animateMove(carrier, carrier.x, nextTargetX, 75 / this.speedMode, 'easeInOut', () => {
              // スライド完了後、素早く次のスロットのアクションへ
              setTimeout(dropStep, 35 / this.speedMode);
            });
          }, 30 / this.speedMode);
        } else {
          setTimeout(dropStep, 40 / this.speedMode);
        }
      };

      if (currentSlot.hasCube) {
        // ブロックあり：たるみ揺れを経て真下に垂直落下
        this.triggerVerticalDropFromSlot(currentSlot, centerX, advanceToNext);
      } else {
        // ブロックなし（空スロット）：金具がカチッと一拍揺れる空振り動作
        currentSlot.slotEl.classList.remove('empty-tick');
        void currentSlot.slotEl.offsetWidth;
        currentSlot.slotEl.classList.add('empty-tick');
        this.sound.playClick();
        setTimeout(advanceToNext, 85 / this.speedMode);
      }
    };

    setTimeout(dropStep, 45 / this.speedMode);
  }

  // --------------------------------------------------------------------------
  // パターンC: 左右から2スロットずつ来て中央合流（合計4列組）
  // ぎゅっと固まり移動なしで全4スロット実行 → 2・2で左右別れ退出
  // --------------------------------------------------------------------------
  runPatternC() {
    const screenW = this.getScreenWidth();
    const centerX = screenW / 2;
    const carrierW = 76;

    const leftTargetX = centerX - carrierW;
    const rightTargetX = centerX;
    const leftStartX = -carrierW - 60;
    const rightStartX = screenW + 60;

    const leftCarrier = this.createCarrier(leftStartX, 2);
    const rightCarrier = this.createCarrier(rightStartX, 2);
    this.activeCarriers.push(leftCarrier, rightCarrier);

    let enteredCount = 0;
    const onEnter = () => {
      enteredCount++;
      if (enteredCount === 2) {
        this.sound.playClick();

        // 2・2で合流した合計4スロット全てを左から順に実行
        const combined = [...leftCarrier.slots, ...rightCarrier.slots];

        this.runStaticDropSequence(combined, () => {
          // 全部落ちたら0.3秒待機してから左右へ離れる
          setTimeout(() => {
            let exitedCount = 0;
            const onExit = (c) => {
              c.element.remove();
              this.activeCarriers = this.activeCarriers.filter(item => item !== c);
              exitedCount++;
              if (exitedCount === 2) {
                this.onCycleEnd();
              }
            };
            this.animateMove(leftCarrier, leftCarrier.x, leftStartX, 260 / this.speedMode, 'easeIn', () => onExit(leftCarrier));
            this.animateMove(rightCarrier, rightCarrier.x, rightStartX, 260 / this.speedMode, 'easeIn', () => onExit(rightCarrier));
          }, 300 / this.speedMode);
        });
      }
    };

    this.animateMove(leftCarrier, leftStartX, leftTargetX, 320 / this.speedMode, 'easeOut', onEnter);
    this.animateMove(rightCarrier, rightStartX, rightTargetX, 320 / this.speedMode, 'easeOut', onEnter);
  }

  // パターンC用：全4スロットを移動なしでその場で順次実行
  runStaticDropSequence(combinedList, onComplete) {
    if (combinedList.length === 0) {
      if (onComplete) onComplete();
      return;
    }

    let idx = 0;
    const dropNext = () => {
      if (idx >= combinedList.length) {
        if (onComplete) onComplete();
        return;
      }
      if (this.isPaused) {
        setTimeout(dropNext, 80);
        return;
      }

      const slot = combinedList[idx];
      const slotRect = slot.slotEl.getBoundingClientRect();
      const slotCenterX = slotRect.left + slotRect.width / 2;

      const advance = () => {
        idx++;
        if (idx < combinedList.length) {
          setTimeout(dropNext, 70 / this.speedMode);
        } else if (onComplete) {
          onComplete();
        }
      };

      if (slot.hasCube) {
        this.triggerVerticalDropFromSlot(slot, slotCenterX, advance);
      } else {
        slot.slotEl.classList.remove('empty-tick');
        void slot.slotEl.offsetWidth;
        slot.slotEl.classList.add('empty-tick');
        this.sound.playClick();
        setTimeout(advance, 85 / this.speedMode);
      }
    };

    // 合流してから0.5秒待機後に落下開始
    setTimeout(dropNext, 500 / this.speedMode);
  }

  // 指定されたX座標で垂直落下（高速たるみ揺れ版）
  triggerVerticalDropFromSlot(slot, dropX, onDroppedCallback = null) {
    if (!slot.cubeEl) {
      if (onDroppedCallback) onDroppedCallback();
      return;
    }

    // 1. スロットに「上下たるみ揺れ（sag-bounce）」アニメーションを発動！
    slot.slotEl.classList.remove('sag-bounce', 'release-snap');
    void slot.slotEl.offsetWidth; // リフロー強制
    slot.slotEl.classList.add('sag-bounce');

    // 2. 下へたるんで反動で上へポヨンと弾むピーク（約85ms）でキューブを切り離し！
    setTimeout(() => {
      if (!slot.cubeEl) {
        if (onDroppedCallback) onDroppedCallback();
        return;
      }

      // スロットの画面上の絶対位置
      const slotRect = slot.slotEl.getBoundingClientRect();
      const cubeY = slotRect.top + 22;

      // 金具（留め具）に解放リバウンド（ピョンッと跳ね返る微振動）を付与
      slot.slotEl.classList.remove('sag-bounce');
      slot.slotEl.classList.add('release-snap');

      // スロットからキューブ本体を切り離し
      slot.cubeEl.remove();
      slot.cubeEl = null;
      slot.hasCube = false;

      // 落下専用キューブ生成
      const dropEl = document.createElement('div');
      dropEl.className = `jewel-cube dropping-cube ${slot.colorClass}`;
      this.jewelsLayer.appendChild(dropEl);

      const exactX = dropX - 17;

      // ポヨンと弾んで外れた直後、真下にストンと垂直重力落下
      const fallingCube = {
        element: dropEl,
        x: exactX,
        y: cubeY,
        vy: -1.2, // たるみ反動による一瞬のポヨンとした浮き上がり
        ay: 0.72 * this.speedMode // 重力加速度
      };

      this.fallingCubes.push(fallingCube);

      if (onDroppedCallback) onDroppedCallback();
    }, 85 / this.speedMode);
  }

  // 滑らかなイージング移動アニメーション
  animateMove(carrier, fromX, toX, durationMs, easeType, onComplete) {
    const token = this.cycleToken;
    const startTime = performance.now();
    const update = (now) => {
      if (token !== this.cycleToken) return;
      if (this.isPaused) {
        requestAnimationFrame(update);
        return;
      }
      const elapsed = now - startTime;
      const p = Math.min(1, elapsed / durationMs);

      let ease;
      if (easeType === 'easeOut') {
        ease = 1 - Math.pow(1 - p, 3);
      } else if (easeType === 'easeIn') {
        ease = Math.pow(p, 2.5);
      } else {
        ease = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
      }

      carrier.x = fromX + (toX - fromX) * ease;
      carrier.element.style.transform = `translate3d(${carrier.x}px, 0, 0)`;

      if (p < 1) {
        requestAnimationFrame(update);
      } else {
        carrier.x = toX;
        carrier.element.style.transform = `translate3d(${carrier.x}px, 0, 0)`;
        if (onComplete) onComplete();
      }
    };
    requestAnimationFrame(update);
  }

  onCycleEnd() {
    this.isBusy = false;
    if (this.isCompleted) return;

    const token = this.cycleToken;
    const nextInterval = 110 / this.speedMode;
    setTimeout(() => {
      if (token === this.cycleToken) this.nextCycle();
    }, nextInterval);
  }

  // ==========================================================================
  // 5. 落下キューブの垂直物理ループ & タイマー同期
  // ==========================================================================

  loop(now = performance.now()) {
    const dt = this.lastFrameTime !== null ? Math.max(0, now - this.lastFrameTime) : 0;
    this.lastFrameTime = now;

    if (!this.isPaused) {
      if (this.isTimerMode && !this.isCompleted) {
        this.syncTimerProgress(dt);
      }

      const boxRect = this.timerBox.getBoundingClientRect();
      const targetY = boxRect.top + 28;

      for (let i = this.fallingCubes.length - 1; i >= 0; i--) {
        const c = this.fallingCubes[i];
        c.vy += c.ay;
        c.y += c.vy * this.speedMode;

        if (c.y >= targetY) {
          c.element.remove();
          this.fallingCubes.splice(i, 1);
          this.onCubeEnterBox();
          continue;
        }

        c.element.style.transform = `translate3d(${c.x}px, ${c.y}px, 0)`;
      }
    }

    if (this.isVideoPipActive) {
      this.renderPipCanvas();
    }

    requestAnimationFrame((t) => this.loop(t));
  }

  syncTimerProgress(dt) {
    this.timerElapsedMs = Math.min(this.timerDurationMs, this.timerElapsedMs + dt);
    this.updateTimerUI();

    if (this.timerElapsedMs >= this.timerDurationMs && !this.isCompleted) {
      this.applyTimerProgress(1);
      this.onComplete();
    }
  }

  applyTimerProgress(ratio) {
    const clamped = Math.max(this.progress, Math.min(1, ratio));
    this.progress = clamped;
    this.remainingBlocks = clamped >= 1
      ? 0
      : Math.max(1, Math.ceil(this.totalBlocks * (1 - clamped)));

    const exactPercent = (clamped * 100).toFixed(2);
    this.liquidFill.style.height = `${exactPercent}%`;
    this.progressBarFill.style.width = `${exactPercent}%`;

    this.updateLiquidColor(this.progress);
    this.updateHUD();
  }

  // ==========================================================================
  // 6. 箱への着水・液面上昇・色変化
  // ==========================================================================

  onCubeEnterBox() {
    this.sound.playDrop();

    this.timerBox.classList.add('bounce');
    setTimeout(() => {
      this.timerBox.classList.remove('bounce');
    }, 110);

    // タイマーモード時はブロック着水時のみ、その時点のタイマー経過率で減衰・進捗更新
    if (this.isTimerMode) {
      if (this.isCompleted) return;
      const ratio = this.timerDurationMs > 0
        ? Math.min(1, this.timerElapsedMs / this.timerDurationMs)
        : 1;
      this.applyTimerProgress(ratio);
      if (ratio >= 1) {
        this.onComplete();
      }
      return;
    }

    const blocksPerCube = 8;
    this.remainingBlocks = Math.max(0, this.remainingBlocks - blocksPerCube);
    this.progress = (this.totalBlocks - this.remainingBlocks) / this.totalBlocks;

    const percent = Math.min(100, Math.round(this.progress * 100));
    this.liquidFill.style.height = `${percent}%`;
    this.progressBarFill.style.width = `${percent}%`;

    this.updateLiquidColor(this.progress);
    this.updateHUD();

    if (this.remainingBlocks <= 0 && !this.isCompleted) {
      this.onComplete();
    }
  }

  updateLiquidColor(p) {
    let topR, topG, topB;
    let botR, botG, botB;

    if (p < 0.5) {
      const t = p / 0.5;
      topR = Math.round(255 + (255 - 255) * t);
      topG = Math.round(234 + (179 - 234) * t);
      topB = Math.round(167 + (71 - 167) * t);

      botR = Math.round(255 + (255 - 255) * t);
      botG = Math.round(208 + (146 - 208) * t);
      botB = Math.round(116 + (52 - 116) * t);
    } else {
      const t = (p - 0.5) / 0.5;
      topR = Math.round(255 + (255 - 255) * t);
      topG = Math.round(179 + (111 - 179) * t);
      topB = Math.round(71 + (0 - 71) * t);

      botR = Math.round(255 + (216 - 255) * t);
      botG = Math.round(146 + (67 - 146) * t);
      botB = Math.round(52 + (21 - 52) * t);
    }

    const grad = `linear-gradient(to top, rgb(${botR}, ${botG}, ${botB}) 0%, rgb(${topR}, ${topG}, ${topB}) 100%)`;
    this.liquidFill.style.background = grad;
  }

  updateHUD() {
    this.remainingBlocksEl.textContent = this.remainingBlocks;
    this.totalBlocksEl.textContent = this.totalBlocks;
    const percent = this.isTimerMode
      ? (this.progress >= 1 ? 100 : Math.min(99, Math.floor(this.progress * 100)))
      : Math.min(100, Math.round(this.progress * 100));
    this.percentageDisplay.textContent = `${percent}%`;
  }

  onComplete() {
    this.isCompleted = true;
    this.updateTimerUI();
    this.sound.playComplete();
    if (this.completeDesc) {
      this.completeDesc.textContent = this.isTimerMode
        ? 'タイマーが終了しました。箱がいっぱいになりました。'
        : '箱がいっぱいになりました。';
    }
    const token = this.cycleToken;
    setTimeout(() => {
      if (token === this.cycleToken && this.isCompleted) {
        this.completeBanner.classList.add('show');
      }
    }, 500);
  }
}

// 起動
window.addEventListener('DOMContentLoaded', () => {
  window.timerApp = new JewelDropTimer();
});
