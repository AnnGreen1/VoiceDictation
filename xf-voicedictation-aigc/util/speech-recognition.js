class SpeechRecognition {
  constructor(options = {}) {
    this.appId = options.appId || '';
    this.apiKey = options.apiKey || '';
    this.apiSecret = options.apiSecret || '';
    this.processorPath = options.processorPath || '/dist';
    this.recorder = null;
    this.ws = null;
    this.resultText = '';
    this.resultTextTemp = '';
    this.status = 'UNDEFINED';
    this.onResult = options.onResult || (() => {});
    this.onError = options.onError || (() => {});
    this.onStatusChange = options.onStatusChange || (() => {});
    this.language = options.language || 'zh_cn';
    this.domain = options.domain || 'iat';
    this.accent = options.accent || 'mandarin';
    this.vadEos = options.vadEos || 5000;
    this.dwa = options.dwa || 'wpgs';
  }

  setConfig(options) {
    this.appId = options.appId || this.appId;
    this.apiKey = options.apiKey || this.apiKey;
    this.apiSecret = options.apiSecret || this.apiSecret;
    this.processorPath = options.processorPath || this.processorPath;
    this.language = options.language || this.language;
    this.domain = options.domain || this.domain;
    this.accent = options.accent || this.accent;
    this.vadEos = options.vadEos || this.vadEos;
    this.dwa = options.dwa || this.dwa;
  }

  getWebSocketUrl() {
    const url = 'wss://iat-api.xfyun.cn/v2/iat';
    const host = 'iat-api.xfyun.cn';
    const date = new Date().toGMTString();
    const algorithm = 'hmac-sha256';
    const headers = 'host date request-line';
    const signatureOrigin = `host: ${host}\ndate: ${date}\nGET /v2/iat HTTP/1.1`;
    const signatureSha = CryptoJS.HmacSHA256(signatureOrigin, this.apiSecret);
    const signature = CryptoJS.enc.Base64.stringify(signatureSha);
    const authorizationOrigin = `api_key="${this.apiKey}", algorithm="${algorithm}", headers="${headers}", signature="${signature}"`;
    const authorization = btoa(authorizationOrigin);
    return `${url}?authorization=${authorization}&date=${date}&host=${host}`;
  }

  toBase64(buffer) {
    let binary = '';
    const bytes = new Uint8Array(buffer);
    const len = bytes.byteLength;
    for (let i = 0; i < len; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    return window.btoa(binary);
  }

  changeStatus(status) {
    this.status = status;
    this.onStatusChange(status);
  }

  parseResult(resultData) {
    try {
      const jsonData = JSON.parse(resultData);
      if (jsonData.data && jsonData.data.result) {
        const data = jsonData.data.result;
        let str = '';
        const ws = data.ws;
        for (let i = 0; i < ws.length; i++) {
          str += ws[i].cw[0].w;
        }
        if (data.pgs) {
          if (data.pgs === 'apd') {
            this.resultText = this.resultTextTemp;
          }
          this.resultTextTemp = this.resultText + str;
        } else {
          this.resultText = this.resultText + str;
        }
        this.onResult({
          text: this.resultTextTemp || this.resultText || '',
          isFinal: jsonData.code === 0 && jsonData.data.status === 2,
          raw: jsonData
        });
      }
      if (jsonData.code === 0 && jsonData.data.status === 2) {
        this.close();
      }
      if (jsonData.code !== 0) {
        this.onError(new Error(`Error ${jsonData.code}: ${jsonData.message}`));
        this.close();
      }
    } catch (error) {
      this.onError(error);
    }
  }

  connectWebSocket() {
    const websocketUrl = this.getWebSocketUrl();
    if ('WebSocket' in window) {
      this.ws = new WebSocket(websocketUrl);
    } else if ('MozWebSocket' in window) {
      this.ws = new MozWebSocket(websocketUrl);
    } else {
      this.onError(new Error('浏览器不支持WebSocket'));
      return;
    }

    this.changeStatus('CONNECTING');

    this.ws.onopen = () => {
      this.recorder.start({
        sampleRate: 16000,
        frameSize: 1280,
      });

      const params = {
        common: {
          app_id: this.appId,
        },
        business: {
          language: this.language,
          domain: this.domain,
          accent: this.accent,
          vad_eos: this.vadEos,
          dwa: this.dwa,
        },
        data: {
          status: 0,
          format: 'audio/L16;rate=16000',
          encoding: 'raw',
        },
      };
      this.ws.send(JSON.stringify(params));
    };

    this.ws.onmessage = (e) => {
      this.parseResult(e.data);
    };

    this.ws.onerror = (e) => {
      this.onError(e);
      this.stop();
    };

    this.ws.onclose = () => {
      if (this.recorder) {
        this.recorder.stop();
      }
      this.changeStatus('CLOSED');
    };
  }

  start() {
    if (this.status !== 'UNDEFINED' && this.status !== 'CLOSED') {
      return;
    }

    if (!this.appId || !this.apiKey || !this.apiSecret) {
      this.onError(new Error('请先配置APPID、API_KEY和API_SECRET'));
      return;
    }

    if (typeof RecorderManager === 'undefined') {
      this.onError(new Error('请先引入RecorderManager'));
      return;
    }

    this.resultText = '';
    this.resultTextTemp = '';

    this.recorder = new RecorderManager(this.processorPath);
    this.recorder.onStart = () => {
      this.changeStatus('OPEN');
    };

    this.recorder.onFrameRecorded = ({ isLastFrame, frameBuffer }) => {
      if (this.ws && this.ws.readyState === this.ws.OPEN) {
        this.ws.send(
          JSON.stringify({
            data: {
              status: isLastFrame ? 2 : 1,
              format: 'audio/L16;rate=16000',
              encoding: 'raw',
              audio: this.toBase64(frameBuffer),
            },
          })
        );
        if (isLastFrame) {
          this.changeStatus('CLOSING');
        }
      }
    };

    this.recorder.onStop = () => {};

    this.connectWebSocket();
  }

  stop() {
    if (this.recorder) {
      this.recorder.stop();
    }
  }

  close() {
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    this.changeStatus('CLOSED');
  }

  getStatus() {
    return this.status;
  }

  getResult() {
    return this.resultTextTemp || this.resultText || '';
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = SpeechRecognition;
}
if (typeof window !== 'undefined') {
  window.SpeechRecognition = SpeechRecognition;
}