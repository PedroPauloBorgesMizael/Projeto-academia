/**
 * Cronômetro Inteligente com Timestamps Absolutos (Seção 17)
 * Imune ao congelamento de aba no iOS Safari e Android ao alternar apps.
 */

export class RestTimer {
  constructor(onTick, onComplete) {
    this.onTick = onTick; // callback(remainingSeconds, totalSeconds)
    this.onComplete = onComplete; // callback()
    this.totalSeconds = 0;
    this.targetEndTime = null;
    this.intervalId = null;
    this.isPaused = false;
    this.pausedRemainingSeconds = 0;
  }

  /**
   * Inicia cronômetro com duração em segundos
   * @param {number} seconds
   */
  start(seconds) {
    this.stop();
    this.totalSeconds = Math.max(1, Math.round(seconds));
    this.targetEndTime = Date.now() + this.totalSeconds * 1000;
    this.isPaused = false;

    this._tick();
    this.intervalId = setInterval(() => this._tick(), 250);
  }

  /**
   * Pausa o cronômetro
   */
  pause() {
    if (!this.targetEndTime || this.isPaused) return;
    this.pausedRemainingSeconds = this.getRemainingSeconds();
    this.isPaused = true;
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }
    if (this.onTick) {
      this.onTick(this.pausedRemainingSeconds, this.totalSeconds);
    }
  }

  /**
   * Retoma cronômetro pausado
   */
  resume() {
    if (!this.isPaused || this.pausedRemainingSeconds <= 0) return;
    this.targetEndTime = Date.now() + this.pausedRemainingSeconds * 1000;
    this.isPaused = false;
    this._tick();
    this.intervalId = setInterval(() => this._tick(), 250);
  }

  /**
   * Adiciona tempo (+15s, +30s)
   * @param {number} secondsToAdd
   */
  addSeconds(secondsToAdd) {
    if (this.isPaused) {
      this.pausedRemainingSeconds += secondsToAdd;
      this.totalSeconds += secondsToAdd;
      if (this.onTick) this.onTick(this.pausedRemainingSeconds, this.totalSeconds);
    } else if (this.targetEndTime) {
      this.targetEndTime += secondsToAdd * 1000;
      this.totalSeconds += secondsToAdd;
      this._tick();
    } else {
      this.start(secondsToAdd);
    }
  }

  /**
   * Calcula segundos restantes a partir do timestamp absoluto
   * @returns {number}
   */
  getRemainingSeconds() {
    if (this.isPaused) return Math.max(0, this.pausedRemainingSeconds);
    if (!this.targetEndTime) return 0;
    const diffMs = this.targetEndTime - Date.now();
    return Math.max(0, Math.ceil(diffMs / 1000));
  }

  _tick() {
    const remaining = this.getRemainingSeconds();
    if (this.onTick) {
      this.onTick(remaining, this.totalSeconds);
    }

    if (remaining <= 0) {
      this.stop();
      this.playBeep();
      this.vibrate();
      if (this.onComplete) {
        this.onComplete();
      }
    }
  }

  stop() {
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }
    this.targetEndTime = null;
    this.isPaused = false;
    this.pausedRemainingSeconds = 0;
  }

  /**
   * Emite sinal sonoro suave sintetizado via Web Audio API (sem dependência de arquivos)
   */
  playBeep() {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(880, ctx.currentTime); // Nota Lá (A5)
      osc.frequency.exponentialRampToValueAtTime(440, ctx.currentTime + 0.3);

      gain.gain.setValueAtTime(0.3, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.3);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start();
      osc.stop(ctx.currentTime + 0.3);
    } catch {
      // AudioContext pode ser bloqueado sem gesto de usuário prévio no browser
    }
  }

  /**
   * Dispara vibração tátil se suportada pelo dispositivo móvel
   */
  vibrate() {
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate([200, 100, 200]);
      }
    } catch {
      // Ignora silenciosamente caso não permitido
    }
  }
}
