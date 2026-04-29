## 🎵 Web Worker 音频转码原理详解

### 一、整体功能定位

`transcode.worker.js` 是一个**后台线程音频处理器**，负责将浏览器原生采集的音频数据转换为讯飞 API 要求的格式：

| 转换项 | 源格式 | 目标格式 |
|--------|--------|----------|
| **采样率** | 44100Hz（浏览器默认） | 16000Hz（讯飞要求） |
| **位深度** | 32位浮点（Float32） | 16位整数（Int16） |
| **数据类型** | Float32Array | Uint8Array（字节数组） |

---

### 二、核心算法解析

#### 1. 采样率转换：`to16kHz()`

```javascript
to16kHz(audioData) {
    var data = new Float32Array(audioData);
    var fitCount = Math.round(data.length * (16000 / 44100));
    var newData = new Float32Array(fitCount);
    var springFactor = (data.length - 1) / (fitCount - 1);
    newData[0] = data[0];
    
    for (let i = 1; i < fitCount - 1; i++) {
        var tmp = i * springFactor;
        var before = Math.floor(tmp).toFixed();
        var after = Math.ceil(tmp).toFixed();
        var atPoint = tmp - before;
        newData[i] = data[before] + (data[after] - data[before]) * atPoint;
    }
    
    newData[fitCount - 1] = data[data.length - 1];
    return newData;
}
```

**算法原理：线性插值（Linear Interpolation）**

这是一种**音频重采样**技术，用于将高采样率转换为低采样率：

```
原始数据点:  D0 D1 D2 D3 D4 D5 D6 D7 D8 D9 ...
目标数据点:  T0    T1    T2    T3    ...

T0 = D0
T1 = D2 + (D3 - D2) * 0.5   // 插值计算
T2 = D5 + (D6 - D5) * 0.3
...
```

**关键步骤解析：**

| 步骤 | 代码 | 说明 |
|------|------|------|
| 1 | `fitCount = data.length * (16000/44100)` | 计算目标数组长度（约为原长的 36%） |
| 2 | `springFactor = (原长-1)/(目标长-1)` | 计算比例因子，用于映射索引 |
| 3 | `tmp = i * springFactor` | 计算目标点在原始数据中的位置 |
| 4 | `before/after = Math.floor/ceil(tmp)` | 获取相邻的两个原始数据点 |
| 5 | `atPoint = tmp - before` | 计算插值比例（0~1） |
| 6 | `data[before] + (data[after]-data[before]) * atPoint` | 线性插值公式 |

**为什么使用线性插值？**
- ✅ 计算效率高（O(n) 复杂度）
- ✅ 实现简单
- ✅ 对于语音识别场景，精度足够

---

#### 2. 位深度转换：`to16BitPCM()`

```javascript
to16BitPCM(input) {
    var dataLength = input.length * (16 / 8);  // 每样本2字节
    var dataBuffer = new ArrayBuffer(dataLength);
    var dataView = new DataView(dataBuffer);
    var offset = 0;
    
    for (var i = 0; i < input.length; i++, offset += 2) {
        var s = Math.max(-1, Math.min(1, input[i]));  // 限制范围 [-1, 1]
        dataView.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7FFF, true);
    }
    
    return dataView;
}
```

**格式转换原理：**

| 特性 | Float32 格式 | Int16 格式 |
|------|--------------|------------|
| 取值范围 | [-1.0, 1.0] | [-32768, 32767] |
| 字节数/样本 | 4 | 2 |
| 精度 | 32位浮点 | 16位整数 |

**关键技术点：**

1. **范围限制**：`Math.max(-1, Math.min(1, input[i]))`
   - 确保输入值在 [-1, 1] 范围内，防止溢出

2. **正负值处理**：
   - **负数**：`s * 0x8000`（0x8000 = -32768，Int16 最小值）
   - **正数**：`s * 0x7FFF`（0x7FFF = 32767，Int16 最大值）

3. **小端序存储**：`setInt16(..., true)`
   - `true` 表示使用 **Little-Endian** 字节序
   - 这是音频处理的标准格式

---

#### 3. 数据类型转换

```javascript
output = Array.from(new Uint8Array(output.buffer));
```

**转换链：**
```
Float32Array → DataView → Uint8Array → Array
     ↓              ↓            ↓          ↓
  原始音频      16位PCM       字节数组    普通数组
```

**为什么要转成普通数组？**
- `postMessage` 传递 `ArrayBuffer` 时会进行结构化克隆
- 普通数组更容易在主线程中处理和发送

---

### 三、完整转码流程

```mermaid
flowchart TD
    A[主线程发送音频数据] --> B[Worker.onmessage]
    B --> C[transcode\(audioData\)]
    C --> D[to16kHz\(\)]
    D --> E[采样率 44100Hz → 16000Hz]
    E --> F[to16BitPCM\(\)]
    F --> G[Float32 → Int16]
    G --> H[Uint8Array → Array]
    H --> I[postMessage 返回主线程]
    I --> J[主线程 audioData.push\(...\)]
```

---

### 四、为什么需要 Web Worker？

| 问题 | 在主线程处理 | 使用 Web Worker |
|------|-------------|-----------------|
| **性能** | 阻塞 UI，导致卡顿 | 后台处理，不影响界面 |
| **计算密集** | 占用主线程资源 | 利用多核 CPU |
| **实时性** | 可能丢帧 | 保证音频连续性 |

**音频处理是 CPU 密集型操作**：
- 44100Hz 采样率意味着每秒处理 44100 个样本
- 重采样和格式转换需要大量浮点运算
- 如果在主线程处理，会导致 UI 响应延迟

---

### 五、与主线程的通信

```mermaid
sequenceDiagram
    participant Main as 主线程
    participant Worker as Web Worker

    Main->>Worker: postMessage(float32Array)
    Note over Worker: 接收音频数据
    
    Worker->>Worker: to16kHz() - 采样率转换
    Worker->>Worker: to16BitPCM() - 位深度转换
    Worker->>Worker: Uint8Array → Array
    
    Worker-->>Main: postMessage(array)
    Note over Main: 接收转码后数据
```

---

### 六、技术细节补充

#### 1. 采样率比例计算

```javascript
16000 / 44100 ≈ 0.3628
```

这意味着每 100 个原始样本，最终只保留约 36 个样本。

#### 2. 精度损失

| 转换步骤 | 精度变化 |
|----------|----------|
| 44100Hz → 16000Hz | 丢失高频信息 |
| Float32 → Int16 | 动态范围从 127dB 降至 96dB |

#### 3. 为什么是 16000Hz？

讯飞语音识别 API 要求的采样率：
- **语音识别最佳采样率**：16000Hz
- 人耳语音频段：300Hz ~ 3400Hz
- 16000Hz 采样率可以完整覆盖语音频段

---

### 七、总结

`transcode.worker.js` 实现了两个核心音频处理算法：

1. **线性插值重采样**：将 44100Hz 转换为 16000Hz
2. **浮点转整数**：将 Float32 转换为 16-bit PCM

通过 Web Worker 后台处理，确保了音频采集的实时性和 UI 的流畅性。这是浏览器端语音识别的标准架构模式。