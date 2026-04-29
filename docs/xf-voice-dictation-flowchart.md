# @muguilin/xf-voice-dictation 实现逻辑流程图

---

## 一、整体架构图

```mermaid
flowchart TD
    subgraph 应用层
        A[用户调用 start/stop]
    end
    
    subgraph 核心层
        B[XfVoiceDictation 类]
        C[状态管理]
        D[配置管理]
    end
    
    subgraph 数据层
        E[音频采集]
        F[音频处理]
        G[数据传输]
        H[结果解析]
    end
    
    subgraph 外部服务
        I[讯飞服务器]
    end
    
    A --> B
    B --> C
    B --> D
    B --> E
    E --> F
    F --> G
    G --> I
    I --> H
    H --> A
```

---

## 二、初始化流程

```mermaid
flowchart TD
    A[new XfVoiceDictation\(opts\)] --> B[constructor]
    B --> C{验证APPID/APIKey/APISecret}
    C -->|缺失| D[onError\(-1\)]
    C -->|完整| E[创建 Web Worker]
    E --> F[Worker.onmessage = 接收转码数据]
    F --> G[status = null]
    G --> H[初始化完成]
```

---

## 三、开始录音流程

```mermaid
flowchart TD
    A[start\(\)] --> B[recorderStart\(\)]
    B --> C{已有资源?}
    C -->|是| D[stopRecordingOnly\(\)]
    C -->|否| E[recorderInit\(\)]
    D --> E
    E --> F[创建 AudioContext]
    F --> G{浏览器支持?}
    G -->|否| H[onError\(-5\)]
    G -->|是| I[getUserMedia\(\{audio: true\}\)]
    I --> J{权限成功?}
    J -->|否| K[onError\(-6\)]
    J -->|是| L[创建 ScriptProcessorNode]
    L --> M[创建 MediaStreamSource]
    M --> N[连接音频节点]
    N --> O[connectWebSocket\(\)]
```

---

## 四、WebSocket 鉴权与连接

```mermaid
flowchart TD
    A[connectWebSocket\(\)] --> B[getWebSocketUrl\(\)]
    B --> C[generateAuthParams\(\)]
    C --> D[获取 UTC 时间]
    D --> E[构建签名原始串]
    E --> F[HMAC-SHA256 加密]
    F --> G[Base64 编码]
    G --> H[构建 authorization]
    H --> I[btoa 编码]
    I --> J[拼接 WebSocket URL]
    J --> K[new WebSocket\(url\)]
    K --> L[onopen]
    L --> M[setStatus\('ing'\)]
    M --> N[setTimeout\(webSocketSend\), 500ms]
```

---

## 五、音频采集与处理

```mermaid
flowchart TD
    A[ScriptProcessorNode] --> B[onaudioprocess]
    B --> C{status === 'ing'?}
    C -->|否| D[忽略]
    C -->|是| E[inputBuffer.getChannelData\(0\)]
    E --> F[postMessage 到 Worker]
    F --> G[Worker: 采样率转换 16kHz]
    G --> H[Worker: 格式转换 PCM]
    H --> I[postMessage 返回主线程]
    I --> J[audioData.push\(...\)]
```

---

## 六、音频帧发送流程

```mermaid
flowchart TD
    A[webSocketSend\(\)] --> B{readyState === 1?}
    B -->|否| C[返回 false]
    B -->|是| D[audioData.splice\(0, frameSize\)]
    D --> E{首帧?}
    E -->|是| F[构建 common + business]
    E -->|否| G[common/business = undefined]
    F --> H[构建 data: status=0]
    G --> I[构建 data: status=1/2]
    H --> J[JSON.stringify]
    I --> J
    J --> K[webSocket.send\(\)]
    K --> L[设置 interval 定时发送]
    L --> M{audioData 为空?}
    M -->|否| N[发送 status=1 帧]
    M -->|是| O{status === 'end'?}
    O -->|是| P[发送 status=2 帧]
    O -->|否| Q[等待]
```

---

## 七、识别结果处理

```mermaid
flowchart TD
    A[onmessage] --> B[webSocketRes\(data\)]
    B --> C[JSON.parse]
    C --> D{code === 0?}
    D -->|否| E[onError\(code, message\)]
    D -->|是| F{data.result 存在?}
    F -->|否| G[继续等待]
    F -->|是| H[遍历 ws 数组]
    H --> I[拼接识别文本 str]
    I --> J{pgs 存在?}
    J -->|否| K[resultText += str]
    J -->|是| L{pgs === 'apd'?}
    L -->|是| M[resultText = resultTextTemp]
    L -->|否| N[跳过修正]
    M --> O[resultTextTemp = resultText + str]
    N --> O
    K --> P[onTextChange\(text\)]
    O --> P
    P --> Q{status === 2?}
    Q -->|是| R[setStatus\('end'\)]
    Q -->|否| S[继续接收]
    R --> T[webSocket.close\(\)]
```

---

## 八、停止录音流程

```mermaid
flowchart TD
    A[stop\(\)] --> B[recorderStop\(\)]
    B --> C[断开音频节点连接]
    C --> D[stream.getTracks\(\).stop\(\)]
    D --> E[suspend AudioContext]
    E --> F[关闭 WebSocket]
    F --> G[clearInterval\(handlerInterval\)]
    G --> H[clearTimeout\(autoCloseTimer\)]
    H --> I[清空 audioData]
    I --> J[setStatus\('end'\)]
```

---

## 九、完全销毁流程

```mermaid
flowchart TD
    A[destroy\(\)] --> B[reset\(\)]
    B --> C[recorderStop\(\)]
    C --> D[close AudioContext]
    D --> E[terminate Web Worker]
    E --> F[重置所有状态]
    F --> G[status = null]
```

---

## 十、自动关闭机制

```mermaid
flowchart TD
    A[发送音频帧] --> B[clearTimeout\(autoCloseTimer\)]
    B --> C[setTimeout\(stop\(\), autoCloseTime\)]
    D[收到识别结果] --> B
    C --> E{超时触发?}
    E -->|是| F[自动调用 stop\(\)]
    E -->|否| G[继续录音]
```

---

## 十一、核心数据流

```mermaid
sequenceDiagram
    participant User as 用户
    participant App as XfVoiceDictation
    participant Audio as Web Audio API
    participant Worker as Web Worker
    participant WS as WebSocket
    participant Server as 讯飞服务器

    User->>App: start()
    App->>Audio: getUserMedia({audio: true})
    Audio-->>App: MediaStream
    App->>Audio: createScriptProcessor()
    App->>Audio: createMediaStreamSource(stream)
    
    loop 音频采集
        Audio->>Audio: onaudioprocess(event)
        Audio->>App: inputBuffer
        App->>Worker: postMessage(audioData)
        Worker->>Worker: 采样率转换(16kHz)
        Worker->>Worker: 格式转换(PCM)
        Worker-->>App: postMessage(processedData)
        App->>App: audioData.push(...)
    end
    
    App->>WS: connect(authUrl)
    WS-->>App: onopen
    App->>WS: send({common, business, data})
    
    loop 帧发送
        App->>WS: send({data: {status:1, audio}})
    end
    
    Server-->>WS: {code:0, data:{result:{...}}}
    WS-->>App: onmessage
    App->>User: onTextChange(text)
    
    User->>App: stop()
    App->>Audio: tracks.stop()
    App->>WS: close()
```

---

## 十二、状态流转

```mermaid
stateDiagram-v2
    [*] --> null: 初始化
    null --> init: start() → WebSocket 连接中
    init --> ing: WebSocket onopen
    ing --> end: stop() / 自动关闭 / 识别完成
    end --> null: destroy()
    end --> init: start() (重新开始)
```

---

## 状态说明表

| 状态 | 含义 | 触发条件 |
|------|------|----------|
| `null` | 初始状态 | 实例创建后 / destroy() |
| `init` | 初始化中 | WebSocket 连接建立中 |
| `ing` | 识别中 | WebSocket 连接成功 |
| `end` | 结束状态 | stop() / 自动关闭 / 识别完成 |

---

## 帧状态说明

| status | 含义 | 说明 |
|--------|------|------|
| 0 | 首帧 | 携带 common 和 business 参数 |
| 1 | 中间帧 | 持续传输音频数据 |
| 2 | 结束帧 | 标识录音结束 |