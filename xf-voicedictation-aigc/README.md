# 讯飞语音听写封装项目

基于讯飞开放平台语音听写API封装的工具类，提供浏览器端语音识别功能，支持在Vue、React等项目中快速集成。

## 项目结构

```
xf-voicedictation-aigc/
├── iat-js-demo/              # 讯飞官方示例代码
│   ├── dist/                  # SDK编译产物
│   ├── example/               # 官方示例
│   └── README.md
├── util/                      # 通用工具封装
│   ├── speech-recognition.js  # 语音识别工具类
│   └── README.md              # 工具使用说明
├── vue-demo/                  # Vue + Vite 示例项目
│   ├── public/dist/           # 讯飞SDK文件
│   ├── src/
│   │   ├── utils/
│   │   │   └── speech-recognition.js
│   │   ├── components/
│   │   │   └── SpeechRecognition.vue
│   │   ├── App.vue
│   │   └── main.js
│   └── package.json
├── index.html                 # 基础HTML示例
└── README.md                  # 项目文档
```

## 功能特性

- ✅ 基于WebSocket的实时语音识别
- ✅ 支持动态修正（WPGS）功能
- ✅ 完整的状态管理机制
- ✅ 错误处理和异常捕获
- ✅ 支持Vue、React等主流框架
- ✅ 提供完整的使用示例

## 快速开始

### 前置准备

1. **注册讯飞开放平台账号**
   - 访问 [讯飞开放平台](https://www.xfyun.cn/)
   - 创建应用并获取 APPID、API_KEY、API_SECRET
   - 开通语音听写服务

2. **浏览器环境要求**
   - 需要在 localhost、127.0.0.1 或 HTTPS 环境下运行
   - 需要用户授权麦克风权限

### 方式一：使用基础HTML示例

```bash
# 启动HTTP服务器
npm install -g http-server
http-server .

# 打开浏览器访问
http://127.0.0.1:8080/index.html
```

### 方式二：使用Vue项目

```bash
cd vue-demo
npm install
npm run dev
```

## 核心模块说明

### 1. util/speech-recognition.js

通用语音识别工具类，可直接在浏览器环境中使用：

```js
const speechRecognition = new SpeechRecognition({
  appId: 'your_app_id',
  apiKey: 'your_api_key',
  apiSecret: 'your_api_secret',
  processorPath: '/dist',
  onResult: (result) => {
    console.log('识别结果:', result.text);
  },
  onError: (error) => {
    console.error('错误:', error);
  },
  onStatusChange: (status) => {
    console.log('状态:', status);
  }
});

speechRecognition.start();
```

### 2. vue-demo/src/utils/speech-recognition.js

Vue项目专用的语音识别工具类，使用ES Module方式导出：

```js
import SpeechRecognition from './utils/speech-recognition';

const recognizer = new SpeechRecognition({
  appId: 'xxx',
  apiKey: 'xxx',
  apiSecret: 'xxx'
});
```

### 3. vue-demo/src/components/SpeechRecognition.vue

Vue语音识别组件，提供完整的UI界面和交互逻辑。

## API 文档

### 构造函数参数

| 参数 | 类型 | 必填 | 默认值 | 说明 |
|------|------|------|--------|------|
| appId | string | 是 | - | 讯飞开放平台应用ID |
| apiKey | string | 是 | - | API Key |
| apiSecret | string | 是 | - | API Secret |
| processorPath | string | 否 | /dist | RecorderManager处理器路径 |
| language | string | 否 | zh_cn | 语言类型 |
| domain | string | 否 | iat | 应用领域 |
| accent | string | 否 | mandarin | 方言 |
| vadEos | number | 否 | 5000 | 语音端点检测超时(ms) |
| dwa | string | 否 | wpgs | 动态修正功能 |
| onResult | function | 否 | - | 识别结果回调 |
| onError | function | 否 | - | 错误回调 |
| onStatusChange | function | 否 | - | 状态变化回调 |

### 方法

| 方法 | 说明 |
|------|------|
| start() | 开始录音识别 |
| stop() | 停止录音 |
| close() | 关闭连接 |
| getStatus() | 获取当前状态 |
| getResult() | 获取当前识别结果 |
| setConfig(options) | 动态修改配置 |

### 状态值

| 状态 | 说明 |
|------|------|
| UNDEFINED | 未定义状态 |
| CONNECTING | 正在建立连接 |
| OPEN | 连接已打开，正在录音 |
| CLOSING | 正在关闭连接 |
| CLOSED | 连接已关闭 |

### onResult 回调参数

| 参数 | 类型 | 说明 |
|------|------|------|
| text | string | 识别出的文本 |
| isFinal | boolean | 是否为最终结果 |
| raw | object | 原始返回数据 |

## 在不同框架中使用

### Vue 项目

```vue
<template>
  <div>
    <button @click="start">开始录音</button>
    <button @click="stop">停止录音</button>
    <div>{{ result }}</div>
  </div>
</template>

<script setup>
import { ref, onUnmounted } from 'vue';
import SpeechRecognition from './utils/speech-recognition';

const result = ref('');
let recognizer = null;

const initRecognizer = () => {
  recognizer = new SpeechRecognition({
    appId: 'xxx',
    apiKey: 'xxx',
    apiSecret: 'xxx',
    onResult: (res) => {
      result.value = res.text;
    }
  });
};

const start = () => {
  initRecognizer();
  recognizer.start();
};

const stop = () => {
  recognizer.stop();
};

onUnmounted(() => {
  if (recognizer) {
    recognizer.close();
  }
});
</script>
```

### React 项目

```jsx
import { useState, useEffect, useRef } from 'react';
import SpeechRecognition from './utils/speech-recognition';

function App() {
  const [result, setResult] = useState('');
  const recognizerRef = useRef(null);

  useEffect(() => {
    recognizerRef.current = new SpeechRecognition({
      appId: 'xxx',
      apiKey: 'xxx',
      apiSecret: 'xxx',
      onResult: (res) => setResult(res.text)
    });

    return () => {
      if (recognizerRef.current) {
        recognizerRef.current.close();
      }
    };
  }, []);

  const start = () => {
    recognizerRef.current.start();
  };

  const stop = () => {
    recognizerRef.current.stop();
  };

  return (
    <div>
      <button onClick={start}>开始录音</button>
      <button onClick={stop}>停止录音</button>
      <div>{result}</div>
    </div>
  );
}
```

### 原生JavaScript

```html
<!DOCTYPE html>
<html>
<body>
  <button id="startBtn">开始录音</button>
  <button id="stopBtn">停止录音</button>
  <div id="result"></div>

  <script src="path/to/crypto-js.js"></script>
  <script src="path/to/index.umd.js"></script>
  <script src="path/to/speech-recognition.js"></script>

  <script>
    const recognizer = new SpeechRecognition({
      appId: 'xxx',
      apiKey: 'xxx',
      apiSecret: 'xxx',
      onResult: (res) => {
        document.getElementById('result').textContent = res.text;
      }
    });

    document.getElementById('startBtn').addEventListener('click', () => {
      recognizer.start();
    });

    document.getElementById('stopBtn').addEventListener('click', () => {
      recognizer.stop();
    });
  </script>
</body>
</html>
```

## 技术栈

- **前端框架**: Vue 3 + Vite
- **语音SDK**: 讯飞语音听写 Web API
- **加密库**: CryptoJS (HMAC-SHA256)
- **WebSocket**: 实时语音数据传输

## 文件说明

| 文件/目录 | 说明 |
|-----------|------|
| iat-js-demo/ | 讯飞官方提供的语音听写示例代码 |
| util/ | 通用工具封装，适用于各种前端项目 |
| vue-demo/ | Vue + Vite 示例项目 |
| index.html | 基础HTML示例页面 |

## 注意事项

1. **麦克风权限**: 浏览器需要在 localhost、127.0.0.1 或 HTTPS 环境下才能获取麦克风权限
2. **跨域问题**: WebSocket连接由讯飞SDK处理，无需额外配置CORS
3. **音频格式**: 使用 16kHz、16位、单声道 PCM 格式
4. **签名有效期**: 每次连接都会生成新的签名，签名有效期为请求时刻起一段时间
5. **连接时长**: 单次连接最长支持60秒录音

## 常见问题

### Q: 为什么麦克风权限无法获取？

A: 请确保在 localhost、127.0.0.1 或 HTTPS 环境下运行，HTTP环境下浏览器会阻止麦克风访问。

### Q: 识别结果为空？

A: 请检查：
- APPID、API_KEY、API_SECRET 是否正确
- 是否开通了语音听写服务
- 网络连接是否正常

### Q: 如何自定义识别参数？

A: 在构造函数中传入相关参数：

```js
const recognizer = new SpeechRecognition({
  language: 'en_us',      // 英文识别
  accent: 'cantonese',    // 粤语
  vadEos: 3000,          // 静音检测超时
  dwa: 'wpgs'            // 动态修正
});
```

## 许可证

MIT License

## 参考文档

- [讯飞语音听写API文档](https://www.xfyun.cn/doc/asr/voicedictation/API.html)