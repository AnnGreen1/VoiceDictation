# Web Audio API 技术文档

## 概述

本项目使用 Web Audio API 实现浏览器端音频采集功能。Web Audio API 是一组用于在 Web 应用中处理和合成音频的强大 API，提供了低延迟的音频处理能力。

---

## 核心 API 介绍

### 1. AudioContext

**作用**：音频处理的核心对象，管理音频节点的创建和连接，控制音频的播放、暂停等状态。

**创建方式**：
```javascript
const AudioContext = window.AudioContext || window.webkitAudioContext || window.mozAudioContext;
const audioContext = new AudioContext();
```

**常用方法**：

| 方法 | 说明 |
|------|------|
| `createScriptProcessor(bufferSize, inputChannels, outputChannels)` | 创建脚本处理器节点 |
| `createMediaStreamSource(stream)` | 从媒体流创建音频源节点 |
| `resume()` | 恢复音频上下文（浏览器自动暂停后） |
| `suspend()` | 暂停音频上下文 |
| `close()` | 关闭音频上下文，释放资源 |

**状态管理**：
```javascript
// 检查状态
if (audioContext.state === 'running') {
    audioContext.suspend();  // 暂停
} else if (audioContext.state === 'suspended') {
    audioContext.resume();   // 恢复
}
```

---

### 2. ScriptProcessorNode

**作用**：允许 JavaScript 直接处理音频数据，用于实时音频分析和处理。

**创建方式**：
```javascript
// bufferSize: 缓冲区大小（0 表示浏览器自动选择）
// inputChannels: 输入通道数（1 表示单声道）
// outputChannels: 输出通道数（1 表示单声道）
const scriptProcessor = audioContext.createScriptProcessor(0, 1, 1);
```

**核心事件**：

```javascript
scriptProcessor.onaudioprocess = function(e) {
    // 获取输入音频数据（Float32Array，取值范围 [-1, 1]）
    const inputData = e.inputBuffer.getChannelData(0);
    
    // 处理音频数据（如：发送到 Web Worker 进行转码）
    webWorker.postMessage(inputData);
    
    // 获取输出缓冲区（如需修改输出）
    const outputData = e.outputBuffer.getChannelData(0);
};
```

**注意事项**：
- `onaudioprocess` 回调在音频缓冲区充满时触发
- 默认缓冲区大小通常为 2048 样本（约 46ms @ 44.1kHz）
- 避免在回调中执行耗时操作，建议使用 Web Worker

---

### 3. MediaStreamAudioSourceNode

**作用**：将媒体流（如麦克风输入）连接到音频上下文。

**创建方式**：
```javascript
// stream 来自 getUserMedia
const mediaSource = audioContext.createMediaStreamSource(stream);
```

**连接方式**：
```javascript
// 连接到脚本处理器
mediaSource.connect(scriptProcessor);

// 连接到音频输出（扬声器）
scriptProcessor.connect(audioContext.destination);
```

---

### 4. MediaDevices.getUserMedia

**作用**：获取用户媒体设备（麦克风、摄像头）的权限并返回媒体流。

**使用方式**：
```javascript
navigator.mediaDevices.getUserMedia({
    audio: true,        // 请求音频权限
    video: false        // 不请求视频权限
})
.then(stream => {
    // 成功获取麦克风流
    const mediaSource = audioContext.createMediaStreamSource(stream);
})
.catch(error => {
    // 权限获取失败
    console.error('麦克风权限获取失败:', error);
});
```

**旧版浏览器兼容**：
```javascript
const getUserMedia = navigator.getUserMedia ||
    navigator.webkitGetUserMedia ||
    navigator.mozGetUserMedia ||
    navigator.msGetUserMedia;

if (getUserMedia) {
    getUserMedia.call(navigator, { audio: true }, successCallback, errorCallback);
}
```

---

## 完整音频采集流程

```mermaid
flowchart TD
    A[创建 AudioContext] --> B[getUserMedia 获取麦克风权限]
    B --> C{权限获取成功?}
    C -->|否| D[触发错误回调]
    C -->|是| E[createMediaStreamSource]
    E --> F[createScriptProcessor]
    F --> G[连接节点: source → processor → destination]
    G --> H[onaudioprocess 回调处理音频]
    H --> I[发送数据到 Web Worker]
    I --> J[Web Worker 转码]
    J --> K[返回转码后数据]
```

---

## 音频数据格式

### 原始格式（浏览器采集）
- **类型**：Float32Array
- **采样率**：44100Hz（浏览器默认）
- **取值范围**：[-1.0, 1.0]
- **通道数**：1（单声道）

### 目标格式（讯飞 API 要求）
- **类型**：Int16 Array（PCM 格式）
- **采样率**：16000Hz
- **取值范围**：[-32768, 32767]
- **通道数**：1（单声道）

### 转换流程
```javascript
// 1. 采样率转换：44100Hz → 16000Hz
// 2. 位深度转换：Float32 → Int16
// 3. 数据类型转换：TypedArray → Array
```

---

## 项目中的实际应用

### 初始化流程
```javascript
recorderInit() {
    // 创建音频上下文
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    this.audioContext = new AudioContext();
    
    // 获取麦克风权限
    navigator.mediaDevices.getUserMedia({ audio: true })
        .then(stream => {
            this.streamRef = stream;
            
            // 创建音频节点
            this.mediaSource = this.audioContext.createMediaStreamSource(stream);
            this.scriptProcessor = this.audioContext.createScriptProcessor(0, 1, 1);
            
            // 设置音频处理回调
            this.scriptProcessor.onaudioprocess = (e) => {
                if (this.status === 'ing') {
                    this.webWorker.postMessage(e.inputBuffer.getChannelData(0));
                }
            };
            
            // 连接节点
            this.mediaSource.connect(this.scriptProcessor);
            this.scriptProcessor.connect(this.audioContext.destination);
            
            // 连接 WebSocket
            this.connectWebSocket();
        })
        .catch(error => {
            this.onError({ code: -6, message: '麦克风权限获取失败' });
        });
}
```

### 资源释放
```javascript
recorderStop() {
    // 断开节点连接
    if (this.scriptProcessor) {
        this.scriptProcessor.disconnect();
        this.scriptProcessor = null;
    }
    
    if (this.mediaSource) {
        this.mediaSource.disconnect();
        this.mediaSource = null;
    }
    
    // 停止音频流
    if (this.streamRef) {
        this.streamRef.getTracks().forEach(track => track.stop());
        this.streamRef = null;
    }
    
    // 暂停音频上下文（Safari 特殊处理）
    const isSafari = /Safari/.test(navigator.userAgent) && !/Chrome/.test(navigator.userAgent);
    if (!isSafari && this.audioContext && this.audioContext.state !== 'suspended') {
        this.audioContext.suspend();
    }
}
```

---

## 浏览器兼容性

| API | Chrome | Firefox | Safari | Edge |
|-----|--------|---------|--------|------|
| AudioContext | ✅ | ✅ | ✅ | ✅ |
| ScriptProcessorNode | ✅ | ✅ | ✅ | ✅ |
| MediaStreamAudioSourceNode | ✅ | ✅ | ✅ | ✅ |
| getUserMedia | ✅ | ✅ | ✅ | ✅ |

### 注意事项
1. **HTTPS 要求**：浏览器要求在 HTTPS、localhost 或 127.0.0.1 环境下才能获取麦克风权限
2. **Safari 特殊处理**：Safari 的 AudioContext 在 suspend 后 resume 可能导致音频空白，需要特殊处理
3. **移动端兼容**：部分移动浏览器可能对音频处理有额外限制

---

## 常见问题

### Q1: 为什么创建了 AudioContext 但没有声音？
> A: 浏览器会自动暂停非用户交互创建的 AudioContext，需要在用户事件（如 click）中调用 `audioContext.resume()`

### Q2: ScriptProcessorNode 已废弃？
> A: 是的，推荐使用 `AudioWorklet`，但为了兼容性，本项目仍使用 `ScriptProcessorNode`

### Q3: 如何降低音频延迟？
> A: 可以尝试减小缓冲区大小，但过小的缓冲区可能导致音频卡顿

---

## 参考资料

- [MDN Web Audio API](https://developer.mozilla.org/zh-CN/docs/Web/API/Web_Audio_API)
- [Web Audio API 规范](https://webaudio.github.io/web-audio-api/)
- [getUserMedia 规范](https://w3c.github.io/mediacapture-main/)
