/* desktop app: browser speech recognition is unavailable, so record the system mic and transcribe with Groq Whisper */
(function () {
  if (!/Electron/.test(navigator.userAgent) && !window.Capacitor) return;
  const send = window.fetch.bind(window);
  let own = ''; try { own = (c => c && c.id === 'groq' ? c.key : '')(JSON.parse(localStorage.getItem('starkApi') || '{}').chat); } catch (_) {}
  const key = own || (window.STARK_CONFIG || {}).groqKey || '';
  class SystemMic {
    start() { if (this.on) throw new DOMException('already started', 'InvalidStateError'); this.on = true; this.results = []; this.run(); }
    stop() { this.on = false; if (this.rec && this.rec.state === 'recording') this.rec.stop(); }
    abort() { this.dropped = true; this.stop(); }
    emit(n, e) { if (this['on' + n]) this['on' + n](e || {}); }
    async run() {
      let stream, ctx; this.dropped = false;
      try {
        if (!key) { this.emit('error', { error: 'service-not-allowed', message: 'Add a Groq key in Settings' }); if (window.addMsg) window.addMsg('Voice input in this app needs a Groq key: Settings, then API keys.'); return; }
        stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        ctx = new AudioContext(); await ctx.resume(); const an = ctx.createAnalyser(); ctx.createMediaStreamSource(stream).connect(an);
        const d = new Float32Array(an.fftSize = 2048); this.emit('start'); this.emit('audiostart');
        do {
          const parts = []; let heard = false, quiet = 0; const t0 = Date.now();
          this.rec = new MediaRecorder(stream); this.rec.ondataavailable = e => parts.push(e.data);
          const done = new Promise(r => this.rec.onstop = r); this.rec.start();
          const timer = setInterval(() => {
            an.getFloatTimeDomainData(d);
            if (d.some(v => Math.abs(v) > 0.025)) { heard = true; quiet = Date.now(); }
            const now = Date.now();
            if ((heard && now - quiet > 1200) || now - t0 > (heard ? 20000 : 8000)) if (this.rec.state === 'recording') this.rec.stop();
          }, 80);
          await done; clearInterval(timer);
          if (heard && !this.dropped) {
            const f = new FormData(); f.append('file', new Blob(parts, { type: this.rec.mimeType }), 'speech.webm'); f.append('model', 'whisper-large-v3-turbo');
            if (this.lang) f.append('language', this.lang.slice(0, 2));
            const r = await send('https://api.groq.com/openai/v1/audio/transcriptions', { method: 'POST', headers: { Authorization: 'Bearer ' + key }, body: f });
            if (!r.ok) throw { error: 'network' };
            const text = ((await r.json()).text || '').trim();
            if (text && !this.dropped) { const res = [{ transcript: text, confidence: 0.9 }]; res.isFinal = true; this.results.push(res); this.emit('result', { resultIndex: this.results.length - 1, results: this.results }); }
          } else if (!heard && !this.continuous) this.emit('error', { error: 'no-speech' });
        } while (this.on && this.continuous);
      } catch (e) { this.emit('error', { error: e.error || (e.name === 'NotAllowedError' ? 'not-allowed' : 'audio-capture') }); }
      finally { if (stream) stream.getTracks().forEach(t => t.stop()); if (ctx) ctx.close(); this.on = false; this.emit('end'); }
    }
  }
  window.SpeechRecognition = window.webkitSpeechRecognition = SystemMic;
})();
