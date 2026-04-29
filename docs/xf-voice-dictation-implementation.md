# @muguilin/xf-voice-dictation 实现逻辑详解

## 一、项目概述

`@muguilin/xf-voice-dictation` 是一个基于科大讯飞语音听写 WebAPI 封装的浏览器端语音识别库，实现了**流式语音转文字**功能。该库通过 WebSocket 协议与讯飞服务器建立实时连接，支持边说话边识别的实时交互体验。

### 核心特性

| 特性 | 说明 |
|-----|------|
| 流式识别 | 支持实时返回识别结果，边上传音频边获取文本 |
| 多线程处理 | 使用 Web Worker 处理音频数据，避免阻塞主线程 |
| 自动关闭 | 支持无活动自动关闭，默认 3 秒 |
| 浏览器兼容 | 支持 Chrome、Firefox、Safari、Edge 等现代浏览器 |
| 多语言支持 | 支持中文、英文等多种语言及方言 |

---

## 二、技术架构

```
┌─────────────────────────────────────────────────────────────────┐
│                        应用层 (Application)                     │
│  ┌─────────────────────────────────────────────────────────┐    │
│  │  start() / stop() / destroy() / getResult()             │    │
│  └─────────────────────────────────────────────────────────┘    │
│                              ↓                                  │
├─────────────────────────────────────────────────────────────────┤
│                        核心控制层 (Core)                        │
│  ┌─────────────────────────────────────────────────────────┐    │
│  │  IatRecorder 类                                          │    │
│  │  - 状态管理 (status: null → init → ing → end)            │    │
│  │  - 配置管理 (APPID, APIKey, APISecret, language...)      │    │
│  │  - 生命周期管理 (start → stop → destroy)                  │    │
│  └─────────────────────────────────────────────────────────┘    │
│                              ↓                                  │
├─────────────────────────────────────────────────────────────────┤
│                       数据流层 (Data Flow)                      │
│  ┌──────────────┐    ┌──────────────┐    ┌──────────────┐     │
│  │  AudioInput  │───▶│ Web Worker   │───▶│  WebSocket   │     │
│  │  (麦克风)    │    │ (音频转码)   │    │ (流式上传)   │     │
│  └──────────────┘    └──────────────┘    └──────────────┘     │
│        │                   │                   │                │
│        ▼                   ▼                   ▼                │
│  getUserMedia         PCM 转码            鉴权连接              │
│  AudioContext         16kHz采样          帧数据发送            │
└─────────────────────────────────────────────────────────────────┘
                              ↓
┌─────────────────────────────────────────────────────────────────┐
│                    讯飞服务器 (XFyun Server)                     │
│  ┌─────────────────────────────────────────────────────────┐    │
│  │  WebSocket API: wss://iat-api.xfyun.cn/v2/iat           │    │
│  │  - 实时语音识别                                          │    │
│  │  - 动态修正 (wpgs)                                       │    │
│  │  - 结果反馈                                              │    │
│  └─────────────────────────────────────────────────────────┘    │
└─────────────────────────────────────────────────────────────────┘
```

---

## 三、核心实现逻辑

### 3.1 类结构与初始化

```javascript
class IatRecorder {
    constructor(opts = {}) {
        // 认证信息
        this.APPID = opts.APPID || '';
        this.APISecret = opts.APISecret || '';
        this.APIKey = opts.APIKey || '';
        
        // 连接配置
        this.url = "wss://iat-api.xfyun.cn/v2/iat";
        this.host = "iat-api.xfyun.cn";
        
        // 回调函数
        this.onTextChange = opts.onTextChange || Function();
        this.onWillStatusChange = opts.onWillStatusChange || Function();
        this.onError = opts.onError || Function();
        
        // 状态管理
        this.status = 'null';  // null → init → ing → end
        
        // 音频相关
        this.audioContext = null;
        this.scriptProcessor = null;
        this.mediaSource = null;
        this.streamRef = null;
        
        // 数据缓存
        this.audioData = [];
        this.resultText = '';
        this.resultTextTemp = '';
        
        // 多线程处理
        this.webWorker = null;
        
        // 自动关闭机制
        this.autoClose = true;
        this.autoCloseTime = 3000;
        this.autoCloseTimer = null;
        
        this.init();  // 初始化 Web Worker
    }
}
```

### 3.2 鉴权机制 (HMAC-SHA256)

讯飞 WebSocket API 需要进行身份认证，核心流程如下：

```javascript
generateAuthParams(url, host, APISecret, APIKey) {
    const date = new Date().toUTCString();
    const algorithm = 'hmac-sha256';
    const headers = 'host date request-line';
    
    // 构建签名原始字符串
    const signatureOrigin = `host: ${host}\ndate: ${date}\nGET /v2/iat HTTP/1.1`;
    
    // HMAC-SHA256 签名
    const signatureSha = CryptoJS.HmacSHA256(signatureOrigin, APISecret);
    const signature = CryptoJS.enc.Base64.stringify(signatureSha);
    
    // 构建 authorization
    const authorizationOrigin = `api_key="${APIKey}", algorithm="${algorithm}", headers="${headers}", signature="${signature}"`;
    const authorization = btoa(authorizationOrigin);
    
    // 返回完整的 WebSocket URL
    return `${url}?authorization=${authorization}&date=${encodeURIComponent(date)}&host=${host}`;
}
```

**鉴权流程：**

1. 获取当前 UTC 时间
2. 构建签名原始串 `host: {host}\ndate: {date}\nGET /v2/iat HTTP/1.1`
3. 使用 `APISecret` 作为密钥进行 HMAC-SHA256 加密
4. Base64 编码得到签名
5. 构建 authorization 字符串并进行 Base64 编码
6. 将所有参数拼接成完整的 WebSocket URL

### 3.3 音频采集与处理

#### 3.3.1 Web Audio API 初始化

```javascript
recorderInit() {
    // 创建音频上下文
    const AudioContext = window.AudioContext || window.webkitAudioContext || window.mozAudioContext;
    this.audioContext = new AudioContext();
    
    // 创建脚本处理器节点（用于实时音频处理）
    this.scriptProcessor = this.audioContext.createScriptProcessor(0, 1, 1);
    
    // 获取麦克风权限
    navigator.mediaDevices.getUserMedia({ audio: true })
        .then(stream => {
            this.streamRef = stream;
            // 创建媒体源节点
            this.mediaSource = this.audioContext.createMediaStreamSource(stream);
            // 连接音频链路
            this.mediaSource.connect(this.scriptProcessor);
            this.scriptProcessor.connect(this.audioContext.destination);
            // 连接 WebSocket
            this.connectWebSocket();
        });
}
```

#### 3.3.2 多线程音频处理

```javascript
// 初始化时创建 Web Worker
init() {
    this.webWorker = new Worker('./js/transcode.worker.js');
    this.webWorker.onmessage = function (event) {
        // 接收转码后的音频数据
        this.audioData.push(...event.data);
    };
}

// 音频处理回调
this.scriptProcessor.onaudioprocess = e => {
    if (this.status === 'ing') {
        // 将音频数据发送到 Web Worker 进行转码
        this.webWorker.postMessage(e.inputBuffer.getChannelData(0));
    }
};
```

**音频处理流程：**

1. `ScriptProcessorNode` 捕获麦克风输入的 PCM 数据
2. 将原始音频数据发送到 `Web Worker`
3. Worker 将音频采样率转换为 16kHz，并进行格式转换
4. 转换后的数据存入 `audioData` 数组等待发送

### 3.4 WebSocket 数据传输

#### 3.4.1 连接建立

```javascript
connectWebSocket() {
    this.getWebSocketUrl().then(url => {
        this.webSocket = new WebSocket(url);
        
        this.webSocket.onopen = e => {
            this.setStatus('ing');
            // 连接成功后开始发送音频数据
            setTimeout(() => { this.webSocketSend(); }, 500);
        };
        
        this.webSocket.onmessage = e => {
            // 处理服务器返回的识别结果
            this.webSocketRes(e.data);
        };
        
        this.webSocket.onerror = e => { /* 错误处理 */ };
        this.webSocket.onclose = e => { /* 关闭处理 */ };
    });
}
```

#### 3.4.2 音频帧发送

```javascript
webSocketSend() {
    const frameSize = 1280;  // 每帧 1280 字节（16kHz 采样率，40ms）
    const audioData = this.audioData.splice(0, frameSize);
    const isFirstFrame = this.handlerInterval === null;
    
    const params = {
        common: isFirstFrame ? { app_id: this.APPID } : undefined,
        business: isFirstFrame ? {
            language: this.language,
            domain: 'iat',
            accent: this.accent,
            vad_eos: 5000,  // 静音检测超时时间
            dwa: 'wpgs'     // 动态修正
        } : undefined,
        data: {
            status: isFirstFrame ? 0 : (this.audioData.length === 0 ? 2 : 1),
            format: 'audio/L16;rate=16000',
            encoding: 'raw',
            audio: this.toBase64(audioData)
        }
    };
    
    this.webSocket.send(JSON.stringify(params));
    
    // 定时发送后续帧（默认 40ms 间隔）
    this.handlerInterval = setInterval(() => {
        // 继续发送音频数据...
    }, this.interval);
}
```

**帧状态说明：**

| status | 含义 |
|--------|------|
| 0 | 第一帧（开始） |
| 1 | 中间帧（持续） |
| 2 | 最后帧（结束） |

### 3.5 识别结果处理

```javascript
webSocketRes(resultData) {
    const jsonData = JSON.parse(resultData);
    
    if (jsonData.code !== 0) {
        this.onError({ code: jsonData.code, message: jsonData.message });
        return;
    }
    
    if (jsonData.data && jsonData.data.result) {
        const data = jsonData.data.result;
        let str = '';
        
        // 解析识别结果
        const ws = data.ws;
        for (let i = 0; i < ws.length; i++) {
            str += ws[i].cw[0].w;
        }
        
        // 动态修正处理（wpgs）
        if (data.pgs) {
            if (data.pgs === 'apd') {
                // 修正模式：使用临时结果覆盖最终结果
                this.setResultText({ resultText: this.resultTextTemp });
            }
            this.setResultText({ resultTextTemp: this.resultText + str });
        } else {
            this.setResultText({ resultText: this.resultText + str });
        }
        
        // 重置自动关闭计时器
        if (this.autoClose && str) {
            clearTimeout(this.autoCloseTimer);
            this.autoCloseTimer = setTimeout(() => {
                this.stop();
            }, this.autoCloseTime);
        }
    }
    
    // 识别完成
    if (jsonData.data && jsonData.data.status === 2) {
        this.setStatus('end');
        this.webSocket.close();
    }
}
```

**动态修正（WPGS）机制：**

- `pgs: 'apd'`：动态修正标记，表示当前结果需要修正之前的内容
- `resultTextTemp`：临时存储正在识别的内容
- `resultText`：最终确认的识别结果

---

## 四、状态流转

```
null ──start()──→ init ──WebSocket open──→ ing ──stop()/自动关闭──→ end
  │                                           │
  │                                           └──→ start()──→ init...
  └─────────────────────────────────────────────┘
```

| 状态 | 含义 | 触发条件 |
|------|------|----------|
| `null` | 初始状态 | 实例创建后 |
| `init` | 初始化中 | WebSocket 连接建立中 |
| `ing` | 识别中 | WebSocket 连接成功，开始发送数据 |
| `end` | 结束状态 | 调用 stop() 或自动关闭 |

---

## 五、自动关闭机制

```javascript
// 发送音频帧时重置计时器
if (this.autoClose && this.autoCloseTimer) {
    clearTimeout(this.autoCloseTimer);
    this.autoCloseTimer = setTimeout(() => {
        this.stop();
    }, this.autoCloseTime);
}

// 收到识别结果时重置计时器
if (this.autoClose && str) {
    clearTimeout(this.autoCloseTimer);
    this.autoCloseTimer = setTimeout(() => {
        this.stop();
    }, this.autoCloseTime);
}
```

**工作原理：**

1. 每次发送音频帧或收到识别结果时，重置自动关闭计时器
2. 如果超过 `autoCloseTime`（默认 3000ms）没有任何活动，自动调用 `stop()`
3. 可通过 `autoClose: false` 禁用此功能

---

## 六、资源管理

### 6.1 停止录音

```javascript
recorderStop(e) {
    // 断开音频节点连接
    this.scriptProcessor && this.scriptProcessor.disconnect();
    this.mediaSource && this.mediaSource.disconnect();
    
    // 停止音频流
    this.streamRef && this.streamRef.getTracks().forEach(track => track.stop());
    
    // 关闭 WebSocket
    this.webSocket && this.webSocket.close();
    
    // 清除定时器
    clearInterval(this.handlerInterval);
    clearTimeout(this.autoCloseTimer);
    
    // 清空数据
    this.audioData = [];
    
    this.setStatus('end');
}
```

### 6.2 完全销毁

```javascript
reset() {
    this.recorderStop();
    
    // 关闭音频上下文
    this.audioContext && this.audioContext.close();
    
    // 终止 Web Worker
    this.webWorker && this.webWorker.terminate();
    
    // 重置状态
    this.hasInited = false;
    this.resultText = '';
    this.resultTextTemp = '';
}
```

---

## 七、与 xf-voicedictation-aigc 的对比

| 特性 | @muguilin/xf-voice-dictation | xf-voicedictation-aigc |
|------|-------------------------------|------------------------|
| **录音实现** | 内置 Web Audio API | 依赖外部 RecorderManager |
| **音频处理** | Web Worker 内置 | 分离的 processor.worker.js |
| **代码结构** | 单文件封装 | 多模块拆分 |
| **易用性** | 开箱即用 | 需要额外引入依赖 |
| **定制性** | 配置化 | 高度可定制 |
| **适用场景** | 快速开发、生产环境 | 学习参考、深度定制 |

---

## 八、总结

`@muguilin/xf-voice-dictation` 的核心实现逻辑可归纳为：

1. **鉴权机制**：基于 HMAC-SHA256 的签名认证，确保请求合法性
2. **音频采集**：使用 Web Audio API 捕获麦克风输入
3. **多线程处理**：通过 Web Worker 进行音频转码，避免阻塞主线程
4. **流式传输**：通过 WebSocket 协议实时上传音频帧
5. **动态修正**：支持 WPGS 动态修正，提升识别准确性
6. **自动管理**：内置自动关闭机制和资源清理，保证稳定性

该库封装了复杂的语音识别流程，提供简洁的 API 接口，适用于需要快速集成语音识别功能的 Web 应用。